import "server-only";
import { z } from "zod";
import { hariCari } from "@/lib/cari/umum";
import type { periksaPermintaan } from "@/server/cari/validasi";
import { db } from "@/server/db";
import { LajuDb } from "@/server/cari/batas-laju";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";

const laju = new LajuDb();
// Batas panen kontak (temuan Neon R03-03): penanggap per permintaan dan tanggapan per bengkel per hari.
const MAKS_PENANGGAP = 5;
const MAKS_TANGGAPAN_HARIAN = 20;

type PermintaanSah = Extract<ReturnType<typeof periksaPermintaan>, { jenis: "sah" }>["nilai"];

// D-20: papan permintaan terbuka. Pembeli tanpa akun; nomor WA tidak pernah dikirim ke daftar papan.
export async function simpanPermintaanTerbuka(r: PermintaanSah, akunPembeli: string | null = null) {
  await db()`
    insert into public.permintaan_terbuka (keluarga_produk, jumlah, kota, tanggal_wajib, label_pembeli, kontak_whatsapp, catatan, akun_pembeli_id)
    values (${r.produk}, ${r.jumlah}, ${r.kota}, ${hariCari()[r.hari]}::date, ${r.label}, ${r.kontak}, ${r.catatan}, ${akunPembeli})`;
}

export interface BarisPapan {
  id: string;
  produk: string;
  jumlah: number;
  kota: string;
  tanggalWajib: string;
  label: string;
  catatan: string;
  dibuatPada: string;
  ditanggapi: boolean;
  idPermintaanMasuk: string | null;
}

// Papan bersifat global dan nyata: tenggat dibandingkan dengan tanggal sungguhan di zona workspace,
// bukan hari_tetap akun percobaan (temuan review Neon T-TES-01). Terbaru dulu, maks. 50.
export async function bacaPapan(tx: Tx, workspace: string): Promise<{ permintaan: BarisPapan[] }> {
  const permintaan = await tx<BarisPapan[]>`
    select r.id, r.keluarga_produk as produk, r.jumlah, r.kota, to_char(r.tanggal_wajib, 'YYYY-MM-DD') as "tanggalWajib",
      r.label_pembeli as label, r.catatan, r.dibuat_pada as "dibuatPada",
      exists (select 1 from public.tanggapan_terbuka t where t.permintaan_id = r.id and t.workspace_id = w.id) as ditanggapi,
      (select t.permintaan_masuk_id from public.tanggapan_terbuka t where t.permintaan_id = r.id and t.workspace_id = w.id) as "idPermintaanMasuk"
    from public.permintaan_terbuka r
    cross join public.workspaces w
    where w.id = ${workspace}
      and r.tanggal_wajib >= (clock_timestamp() at time zone w.zona_waktu)::date
      and ((select count(*) from public.tanggapan_terbuka t where t.permintaan_id = r.id) < ${MAKS_PENANGGAP}
        or exists (select 1 from public.tanggapan_terbuka t where t.permintaan_id = r.id and t.workspace_id = w.id))
    order by r.dibuat_pada desc, r.id limit 50`;
  return { permintaan: [...permintaan] };
}

export const tanggapiPapan = z.strictObject({ idPermintaan: z.uuid() });

// Menanggapi = menyalin permintaan (beserta kontak) ke Kotak Masuk UMKM ini; berulang aman (idempoten per UMKM).
export async function tanggapi(tx: Tx, workspace: string, { idPermintaan }: z.infer<typeof tanggapiPapan>) {
  const [lama] = await tx<{ id: string }[]>`select permintaan_masuk_id as id from public.tanggapan_terbuka
    where permintaan_id = ${idPermintaan} and workspace_id = ${workspace}`;
  if (lama) return { idPermintaanMasuk: lama.id };
  // Kunci baris permintaan agar hitungan penanggap tidak terlewati oleh tanggapan serentak.
  const [r] = await tx<{ n: number }[]>`select (select count(*)::integer from public.tanggapan_terbuka t where t.permintaan_id = p.id) as n
    from public.permintaan_terbuka p where p.id = ${idPermintaan} for update`;
  if (!r) throw new Galat("INPUT_TIDAK_VALID", 404);
  if (r.n >= MAKS_PENANGGAP) throw new Galat("PERMINTAAN_PENUH", 409);
  if (!(await laju.ambil("tanggapi/" + workspace, MAKS_TANGGAPAN_HARIAN, 24 * 3600_000))) throw new Galat("TERLALU_SERING", 429);
  const [baru] = await tx<{ id: string }[]>`
    insert into public.permintaan_masuk (workspace_id, keluarga_produk, jumlah, tanggal_wajib, label_pembeli, kontak_whatsapp, catatan, akun_pembeli_id)
    select w.id, r.keluarga_produk, r.jumlah, r.tanggal_wajib, r.label_pembeli, r.kontak_whatsapp, nullif(r.catatan, ''), r.akun_pembeli_id
    from public.permintaan_terbuka r cross join public.workspaces w
    where r.id = ${idPermintaan} and w.id = ${workspace}
      and r.tanggal_wajib >= (clock_timestamp() at time zone w.zona_waktu)::date
    returning id`;
  if (!baru) throw new Galat("INPUT_TIDAK_VALID", 404);
  await tx`insert into public.tanggapan_terbuka (permintaan_id, workspace_id, permintaan_masuk_id)
    values (${idPermintaan}, ${workspace}, ${baru.id})`;
  return { idPermintaanMasuk: baru.id };
}

// Retensi kontak pembeli (temuan Neon R03-09, requirement §12.2): 30 hari setelah tanggal wajib ada lewat,
// permintaan papan dihapus dan nomor WA di permintaan masuk dikosongkan (yang belum ditangani ditandai ditolak).
// Dijalankan oportunistik setiap ada permintaan baru, jadi tidak butuh penjadwal.
export async function bersihkanKontakLama() {
  const sql = db();
  await sql`delete from public.permintaan_terbuka
    where tanggal_wajib < (clock_timestamp() at time zone 'Asia/Jakarta')::date - 30`;
  await sql`update public.permintaan_masuk set kontak_whatsapp = null, kontak_dihapus_pada = clock_timestamp(),
      status = case when status = 'baru' then 'ditolak' else status end
    where kontak_whatsapp is not null and tanggal_wajib < (clock_timestamp() at time zone 'Asia/Jakarta')::date - 30`;
}
