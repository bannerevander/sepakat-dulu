import "server-only";
import type postgres from "postgres";
import { z } from "zod";
import { LajuDb } from "@/server/cari/batas-laju";
import { Galat } from "@/server/konfirmasi/workspace";
import { ikatPesanan } from "@/server/pembeli/akun-pembeli";
import { dariToken } from "@/server/pembeli/layanan";

// D-28: chat ala marketplace antara akun pembeli dan bengkel (workspace akun UMKM). Semua pemeriksaan
// kepemilikan di server (H-05); isi yang dikirim ke pembeli hanya data percakapan dan kartu penawaran
// miliknya, tanpa kapasitas (H-06).
const laju = new LajuDb();
const MAKS_PESAN = 2000;
const kontrol = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export const kirimPesanSkema = z.strictObject({ isi: z.string().trim().min(1).max(1000).refine((s) => !kontrol.test(s)) });
export const kirimPenawaranSkema = z.strictObject({ idPenawaran: z.uuid() });
export const mulaiSkema = z.union([
  z.strictObject({ slug: z.string().regex(/^[a-z0-9-]{3,80}$/) }),
  z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }),
  z.strictObject({ idPesanan: z.uuid() }),
]);

export type Sisi = "pembeli" | "pemasok";
type S = postgres.Sql | postgres.TransactionSql;
export type Pihak = { sisi: "pembeli"; akun: string } | { sisi: "pemasok"; akun: string; ws: string };
export interface KartuPenawaran { idPesanan: string; idPenawaran: string; produk: string; jumlah: number; label: string; status: string }
export interface Pesan { id: string; dari: Sisi; jenis: "teks" | "penawaran"; isi: string | null; pada: string; penawaran: KartuPenawaran | null }
export interface RingkasPercakapan {
  id: string;
  lawan: string;
  slug: string | null;
  foto: number | null;
  pratinjau: string | null;
  jenisTerakhir: "teks" | "penawaran" | null;
  dariSaya: boolean;
  pada: string | null;
  belumDibaca: number;
  terakhirAktif: string | null;
}
export interface IsiPercakapan extends Omit<RingkasPercakapan, "pratinjau" | "jenisTerakhir" | "dariSaya" | "pada" | "belumDibaca"> {
  sisi: Sisi;
  dibacaLawan: string | null;
  pesan: Pesan[];
}

/** Sisi pemanggil dari akunnya: pembeli, atau UMKM beserta workspace-nya. */
export async function pihakDari(sql: postgres.Sql, akun: string): Promise<Pihak> {
  const [a] = await sql<{ jenis: string; ws: string | null }[]>`
    select a.jenis, w.id as ws from public.akun a left join public.workspaces w on w.akun_id = a.id where a.id = ${akun}`;
  if (!a) throw new Galat("MASUK_DIPERLUKAN", 401);
  if (a.jenis === "pembeli") return { sisi: "pembeli", akun };
  if (!a.ws) throw new Galat("MASUK_DIPERLUKAN", 401);
  return { sisi: "pemasok", akun, ws: a.ws };
}

// "Terakhir online": paling sering satu tulis per 30 detik per akun.
async function tandaiAktif(sql: postgres.Sql, akun: string) {
  await sql`update public.akun set terakhir_aktif = clock_timestamp()
    where id = ${akun} and (terakhir_aktif is null or terakhir_aktif < clock_timestamp() - interval '30 seconds')`;
}

const milik = (sql: S, p: Pihak) => (p.sisi === "pembeli" ? sql`c.akun_pembeli_id = ${p.akun}` : sql`c.workspace_id = ${p.ws}`);
// Nama lawan: pembeli melihat nama bengkel; UMKM melihat nama depan email pembeli (bukan email utuh).
const lawanNama = (sql: S, p: Pihak) =>
  p.sisi === "pembeli" ? sql`coalesce(pp.nama_tampil, w.nama)` : sql`coalesce(ap.nama, split_part(ap.email, '@', 1))`;
const lawanAktif = (sql: S, p: Pihak) => (p.sisi === "pembeli" ? sql`au.terakhir_aktif` : sql`ap.terakhir_aktif`);
const dibacaSaya = (sql: S, p: Pihak) => (p.sisi === "pembeli" ? sql`c.dibaca_pembeli_pada` : sql`c.dibaca_pemasok_pada`);
const dibacaLawan = (sql: S, p: Pihak) => (p.sisi === "pembeli" ? sql`c.dibaca_pemasok_pada` : sql`c.dibaca_pembeli_pada`);
// R06-07: slug/foto bengkel hanya untuk pembeli dan hanya bila profil tampil; UMKM tidak memakai foto usahanya sendiri.
const profilLawan = (sql: S, p: Pihak) =>
  p.sisi === "pembeli"
    ? sql`case when pp.tampil then pp.slug end as slug,
        (select f.versi from public.foto_usaha f where f.workspace_id = c.workspace_id and pp.tampil) as foto`
    : sql`null::text as slug, null::integer as foto`;
const sumber = (sql: S) => sql`
  public.percakapan c
  join public.workspaces w on w.id = c.workspace_id
  join public.akun ap on ap.id = c.akun_pembeli_id
  left join public.akun au on au.id = w.akun_id
  left join public.profil_publik pp on pp.workspace_id = w.id`;

export async function daftarPercakapan(sql: postgres.Sql, p: Pihak): Promise<{ percakapan: RingkasPercakapan[]; belumDibaca: number }> {
  await tandaiAktif(sql, p.akun);
  const percakapan = await sql<RingkasPercakapan[]>`
    select c.id, ${lawanNama(sql, p)} as lawan, ${profilLawan(sql, p)},
      m.isi as pratinjau, m.jenis as "jenisTerakhir", coalesce(m.pengirim = ${p.sisi}, false) as "dariSaya",
      c.pesan_terakhir_pada as pada, ${lawanAktif(sql, p)} as "terakhirAktif",
      (select count(*) from public.pesan x where x.percakapan_id = c.id and x.pengirim <> ${p.sisi}
        and x.dibuat_pada > coalesce(${dibacaSaya(sql, p)}, '-infinity'))::integer as "belumDibaca"
    from ${sumber(sql)}
    left join lateral (
      select jenis, isi, pengirim from public.pesan where percakapan_id = c.id order by dibuat_pada desc, id desc limit 1
    ) m on true
    where ${milik(sql, p)}
    order by c.pesan_terakhir_pada desc nulls last, c.dibuat_pada desc
    limit 100`;
  return { percakapan: [...percakapan], belumDibaca: percakapan.reduce((n, c) => n + c.belumDibaca, 0) };
}

export async function bacaPercakapan(sql: postgres.Sql, id: string, p: Pihak, tandai: boolean): Promise<IsiPercakapan> {
  await tandaiAktif(sql, p.akun);
  return sql.begin(async (tx) => {
    const [c] = await tx<(Omit<IsiPercakapan, "pesan" | "sisi">)[]>`
      select c.id, ${lawanNama(tx, p)} as lawan, ${profilLawan(tx, p)},
        ${lawanAktif(tx, p)} as "terakhirAktif", ${dibacaLawan(tx, p)} as "dibacaLawan"
      from ${sumber(tx)} where c.id = ${id} and ${milik(tx, p)}`;
    if (!c) throw new Galat("PERCAKAPAN_TIDAK_ADA", 404);
    const pesan = await tx<Pesan[]>`
      select * from (
        select m.id, m.pengirim as dari, m.jenis, m.isi, m.dibuat_pada as pada,
          case when o.id is not null then json_build_object(
            'idPesanan', o.id, 'idPenawaran', n.id, 'produk', o.keluarga_produk, 'jumlah', o.jumlah_total,
            'label', ${p.sisi === "pemasok" ? tx`o.label_pembeli` : tx`coalesce(pp.nama_tampil, w.nama)`},
            'status', case when n.berlaku_sampai <= clock_timestamp() and n.status in ('dibagikan', 'diusulkan_pembeli')
              then 'kedaluwarsa' else n.status end
          ) end as penawaran
        from public.pesan m
        join public.percakapan c on c.id = m.percakapan_id
        join public.workspaces w on w.id = c.workspace_id
        left join public.profil_publik pp on pp.workspace_id = w.id
        left join public.penawaran n on n.id = m.penawaran_id and n.workspace_id = c.workspace_id
        left join public.pesanan o on o.id = n.pesanan_id and o.workspace_id = n.workspace_id
        where m.percakapan_id = ${id}
        -- shortcut: hanya 200 pesan terakhir yang dimuat (tanpa paginasi), tambah paginasi bila percakapan memanjang.
        order by m.dibuat_pada desc, m.id desc limit 200
      ) t order by pada, id`;
    // Tandai dibaca sampai pesan lawan terakhir yang dikirim ke klien; maju saja.
    const akhir = pesan.at(-1);
    if (tandai && akhir) {
      const kolom = p.sisi === "pembeli" ? tx`dibaca_pembeli_pada` : tx`dibaca_pemasok_pada`;
      await tx`update public.percakapan set ${kolom} = t.maks
        from (select max(dibuat_pada) as maks from public.pesan
          where percakapan_id = ${id} and pengirim <> ${p.sisi} and dibuat_pada <= (select dibuat_pada from public.pesan where id = ${akhir.id})) t
        where id = ${id} and t.maks is not null and (${kolom} is null or ${kolom} < t.maks)`;
    }
    return { ...c, sisi: p.sisi, pesan: [...pesan] };
  });
}

async function simpan(
  sql: postgres.Sql,
  id: string,
  p: Pihak,
  isi: { jenis: "teks"; isi: string } | { jenis: "penawaran"; penawaran: string },
  sebelum?: (tx: postgres.TransactionSql, pembeli: string) => Promise<void>,
) {
  await sql.begin(async (tx) => {
    const [c] = await tx<{ id: string; n: number; pembeli: string }[]>`
      select c.id, c.akun_pembeli_id as pembeli, (select count(*) from public.pesan x where x.percakapan_id = c.id)::integer as n
      from public.percakapan c where c.id = ${id} and ${milik(tx, p)} for update`;
    if (!c) throw new Galat("PERCAKAPAN_TIDAK_ADA", 404);
    if (c.n >= MAKS_PESAN) throw new Galat("CHAT_PENUH", 409);
    await sebelum?.(tx, c.pembeli);
    if (isi.jenis === "teks") {
      await tx`insert into public.pesan (percakapan_id, pengirim, jenis, isi) values (${id}, ${p.sisi}, 'teks', ${isi.isi})`;
    } else {
      await tx`insert into public.pesan (percakapan_id, pengirim, jenis, penawaran_id) values (${id}, ${p.sisi}, 'penawaran', ${isi.penawaran})`;
    }
    await tx`update public.percakapan set pesan_terakhir_pada = clock_timestamp() where id = ${id}`;
  });
}

export async function kirimPesan(sql: postgres.Sql, id: string, p: Pihak, isi: string) {
  // Batas laju di luar transaksi (LajuDb memakai koneksi sendiri, R04-01).
  if (!(await laju.ambil("pesan/" + p.akun, 60, 10 * 60_000))) throw new Galat("TERLALU_SERING", 429);
  await simpan(sql, id, p, { jenis: "teks", isi });
  return bacaPercakapan(sql, id, p, false);
}

/**
 * UMKM mengirim kartu penawaran ke dalam chat (pengganti kirim tautan lewat WhatsApp). Hanya penawaran versi terbaru yang
 * sudah dibagikan dan tautannya masih berlaku (gerbang pengesahan + Uji Hari Apes sudah dilewati saat dibagikan, R06-03).
 * Pengikatan pesanan ke pembeli percakapan ini dan penyimpanan kartu terjadi dalam satu transaksi (R06-02).
 */
export async function kirimPenawaran(sql: postgres.Sql, id: string, p: Pihak, idPenawaran: string) {
  if (p.sisi !== "pemasok") throw new Galat("KHUSUS_UMKM", 403);
  if (!(await laju.ambil("pesan/" + p.akun, 60, 10 * 60_000))) throw new Galat("TERLALU_SERING", 429);
  await simpan(sql, id, p, { jenis: "penawaran", penawaran: idPenawaran }, async (tx, pembeli) => {
    const [n] = await tx<{ pemilik: string | null; aktif: boolean }[]>`
      select o.akun_pembeli_id as pemilik,
        n.status in ('dibagikan', 'diusulkan_pembeli') and n.berlaku_sampai > clock_timestamp()
          and exists (select 1 from public.tautan_pembeli l where l.penawaran_id = n.id and l.dicabut_pada is null
            and l.kedaluwarsa_pada > clock_timestamp()) as aktif
      from public.penawaran n join public.pesanan o on o.id = n.pesanan_id and o.workspace_id = n.workspace_id
      where n.id = ${idPenawaran} and n.workspace_id = ${p.ws}
        and not exists (select 1 from public.penawaran x where x.pesanan_id = n.pesanan_id and x.versi > n.versi)
      for update of o`;
    if (!n) throw new Galat("AKSES_DITOLAK", 403);
    if (n.pemilik && n.pemilik !== pembeli) throw new Galat("TAUTAN_MILIK_AKUN_LAIN", 409);
    if (!n.aktif) throw new Galat("PENAWARAN_TIDAK_AKTIF", 409);
    await ikatPesanan(tx, idPenawaran, pembeli);
  });
  return bacaPercakapan(sql, id, p, false);
}

/** Buka (atau buat) percakapan: pembeli dari profil bengkel / tautan penawaran, UMKM dari pesanan berpembeli. */
export async function mulaiPercakapan(sql: postgres.Sql, p: Pihak, r: z.infer<typeof mulaiSkema>): Promise<{ id: string }> {
  // R06-09: peran yang salah ditolak dengan kode yang jelas.
  if ("idPesanan" in r && p.sisi !== "pemasok") throw new Galat("KHUSUS_UMKM", 403);
  if (!("idPesanan" in r) && p.sisi !== "pembeli") throw new Galat("KHUSUS_PEMBELI", 403);
  // R06-04: batas laju sebelum kueri apa pun, juga untuk percobaan yang gagal.
  if (!(await laju.ambil("mulai-chat/" + p.akun, 30, 10 * 60_000))) throw new Galat("TERLALU_SERING", 429);
  return sql.begin(async (tx) => {
    let ws: string | undefined, pembeli: string | undefined;
    if ("slug" in r) {
      [{ ws } = { ws: undefined }] = await tx<{ ws: string }[]>`
        select p.workspace_id as ws from public.profil_publik p join public.workspaces w on w.id = p.workspace_id
        where p.slug = ${r.slug} and p.tampil and w.akun_id is not null and not w.demo`;
      pembeli = p.akun;
    } else if ("token" in r) {
      // R06-01: syarat tautan sama persis dengan menjawab penawaran (dicabut, kedaluwarsa, versi lama, demo, pemilik),
      // diperiksa dan dikunci di transaksi yang sama dengan pengikatan pesanan.
      const l = await dariToken(tx, r.token, true, p.akun);
      await ikatPesanan(tx, l.penawaran_id, p.akun);
      ws = l.workspace_id as string;
      pembeli = p.akun;
    } else if (p.sisi === "pemasok") {
      [{ pembeli } = { pembeli: undefined }] = await tx<{ pembeli: string }[]>`
        select akun_pembeli_id as pembeli from public.pesanan where id = ${r.idPesanan} and workspace_id = ${p.ws} and akun_pembeli_id is not null`;
      ws = p.ws;
    }
    if (!ws || !pembeli) throw new Galat("PERCAKAPAN_TIDAK_ADA", 404);
    const [c] = await tx<{ id: string }[]>`
      insert into public.percakapan (workspace_id, akun_pembeli_id) values (${ws}, ${pembeli})
      on conflict (workspace_id, akun_pembeli_id) do update set workspace_id = excluded.workspace_id
      returning id`;
    return { id: c.id };
  });
}
