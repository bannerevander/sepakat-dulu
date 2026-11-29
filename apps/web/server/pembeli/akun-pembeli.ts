import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type postgres from "postgres";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";

// D-26: akun pembeli. Pesanan terikat ke satu akun pembeli; tautan bertoken tetap wajib (H-05) dan kini
// juga butuh akun pembeli untuk berinteraksi. Semua pemeriksaan di server.
const sha256 = (isi: string) => createHash("sha256").update(isi).digest("hex");

/**
 * Ikat pesanan ke akun pembeli pada interaksi pertama (R05-01): dipanggil di dalam transaksi aksi, setelah token
 * terbukti sah, sehingga tautan dicabut/kedaluwarsa tidak bisa dipakai mengklaim dan ikatan batal bila aksi gagal.
 */
export async function ikatPesanan(tx: Tx, penawaran: string, akun: string) {
  const [p] = await tx<{ pemilik: string }[]>`
    update public.pesanan o set akun_pembeli_id = coalesce(o.akun_pembeli_id, ${akun})
    from public.penawaran n where n.id = ${penawaran} and o.id = n.pesanan_id
    returning o.akun_pembeli_id as pemilik`;
  if (!p || p.pemilik !== akun) throw new Galat("TAUTAN_MILIK_AKUN_LAIN", 403);
}

// Syarat tautan masih bisa dibuka = syarat dariToken(…, terminal) di layanan.ts (R05-05).
const bisaDibuka = (sql: postgres.Sql) => sql`l.dicabut_pada is null and l.kedaluwarsa_pada > clock_timestamp()
  and n.berlaku_sampai > clock_timestamp() and n.status in ('dibagikan', 'diusulkan_pembeli', 'disepakati', 'ditolak')
  and w.akun_id is not null`;

/** "Buka" dari Pesanan saya: token khusus akun untuk penawaran terbaru yang sedang dibagikan. Token UMKM tetap berlaku. */
export async function bukaPesanan(sql: postgres.Sql, pesanan: string, akun: string): Promise<{ token: string }> {
  const token = randomBytes(32).toString("base64url");
  const [l] = await sql<{ id: string }[]>`
    update public.tautan_pembeli l set hash_token_akun = ${sha256(token)}
    from public.penawaran n join public.pesanan o on o.id = n.pesanan_id join public.workspaces w on w.id = n.workspace_id
    where l.penawaran_id = n.id and o.id = ${pesanan} and o.akun_pembeli_id = ${akun}
      and ${bisaDibuka(sql)}
      and not exists (select 1 from public.penawaran x where x.pesanan_id = n.pesanan_id and x.versi > n.versi)
    returning l.id`;
  if (!l) throw new Galat("TAUTAN_TIDAK_BERLAKU", 404);
  return { token };
}

export interface PesananSaya {
  id: string;
  bengkel: string;
  produk: string;
  jumlah: number;
  tanggalWajib: string | null;
  status: string;
  bisaDibuka: boolean;
  pesanBaru: number;
  /** Hash Bukti Sepakat untuk pesanan terkunci: halaman /cek tidak kedaluwarsa (UX-16). */
  buktiHash: string | null;
}
export interface PermintaanSaya { id: string; bengkel: string | null; produk: string; jumlah: number; tanggalWajib: string; ditanggapi: number }
export interface DataPesananSaya { pesanan: PesananSaya[]; permintaan: PermintaanSaya[] }

/**
 * Semua milik akun pembeli: pesanan (penawaran terbaru + pesan bengkel yang belum dibaca) dan permintaan yang belum
 * dijadikan pesanan (ke bengkel tertentu atau di papan). Tanpa angka kapasitas (H-06).
 */
export async function bacaPesananSaya(sql: postgres.Sql, akun: string): Promise<DataPesananSaya> {
  const pesanan = await sql<PesananSaya[]>`
    select o.id, coalesce(pp.nama_tampil, w.nama) as bengkel, o.keluarga_produk as produk, o.jumlah_total as jumlah,
      n.permintaan -> 'tenggat' -> -1 ->> 'tanggal' as "tanggalWajib",
      case when n.berlaku_sampai <= clock_timestamp() and n.status in ('dibagikan', 'diusulkan_pembeli') then 'kedaluwarsa'
        else n.status end as status,
      coalesce(l.id is not null and ${bisaDibuka(sql)}, false) as "bisaDibuka",
      (select k.hash_kuitansi from public.kesepakatan k where k.pesanan_id = o.id and k.status in ('aktif', 'selesai')
        order by k.dibuat_pada desc limit 1) as "buktiHash",
      (select count(*) from public.pesan_chat c left join public.chat_dibaca d on d.penawaran_id = c.penawaran_id
        where c.penawaran_id = n.id and c.pengirim = 'pemasok' and c.dibuat_pada > coalesce(d.pembeli_pada, '-infinity'))::integer as "pesanBaru"
    from public.pesanan o
    join public.workspaces w on w.id = o.workspace_id
    left join public.profil_publik pp on pp.workspace_id = w.id
    join lateral (select * from public.penawaran x where x.pesanan_id = o.id order by x.versi desc limit 1) n on true
    left join public.tautan_pembeli l on l.penawaran_id = n.id
    where o.akun_pembeli_id = ${akun}
    order by o.diubah_pada desc, o.id
    limit 100`;
  const permintaan = await sql<PermintaanSaya[]>`
    select * from (
      select r.id, coalesce(pp.nama_tampil, w.nama) as bengkel, r.keluarga_produk as produk, r.jumlah,
        to_char(r.tanggal_wajib, 'YYYY-MM-DD') as "tanggalWajib", 0 as ditanggapi, r.dibuat_pada
      from public.permintaan_masuk r join public.workspaces w on w.id = r.workspace_id
      left join public.profil_publik pp on pp.workspace_id = w.id
      where r.akun_pembeli_id = ${akun} and r.status = 'baru'
        and not exists (select 1 from public.tanggapan_terbuka t where t.permintaan_masuk_id = r.id)
      union all
      select r.id, null, r.keluarga_produk, r.jumlah, to_char(r.tanggal_wajib, 'YYYY-MM-DD'),
        (select count(*) from public.tanggapan_terbuka t where t.permintaan_id = r.id)::integer, r.dibuat_pada
      from public.permintaan_terbuka r where r.akun_pembeli_id = ${akun}
    ) x order by dibuat_pada desc, id limit 100`;
  return {
    pesanan: [...pesanan],
    permintaan: permintaan.map(({ id, bengkel, produk, jumlah, tanggalWajib, ditanggapi }) => ({ id, bengkel, produk, jumlah, tanggalWajib, ditanggapi })),
  };
}
