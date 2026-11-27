import "server-only";
import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import type postgres from "postgres";
import { z } from "zod";
import { LajuDb } from "@/server/cari/batas-laju";
import { Galat, tautanTidakBerlaku, type Tx } from "@/server/konfirmasi/workspace";
import { tokenPembeli } from "@/server/kontrak";
import { ikatPesanan } from "./akun-pembeli";

// D-22: chat teks pembeli ↔ UMKM per penawaran. Pembeli diautentikasi tautan bertoken (diperiksa ulang tiap
// permintaan, H-05); UMKM lewat akun pemilik workspace. Pemeriksaan tanpa kunci baris workspace agar polling
// tidak bertabrakan dengan transaksi Kunci janji.
const laju = new LajuDb();
const sha256 = (isi: string) => createHash("sha256").update(isi).digest("hex");
// Batas pesan per penawaran = jumlah yang dimuat, jadi riwayat tidak pernah terpotong diam-diam (R04-03).
export const MAKS_PESAN = 200;
const STATUS_CHAT = ["dibagikan", "diusulkan_pembeli", "disepakati", "ditolak"];
// NUL ditolak Postgres; karakter kontrol lain tidak berguna di chat teks (R04-09).
const kontrol = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export const kirimChat = z.strictObject({ isi: z.string().trim().min(1).max(1000).refine((s) => !kontrol.test(s)) });
export type Sisi = "pembeli" | "pemasok";
export interface PesanChat { id: string; dari: Sisi; isi: string; pada: string }
export interface HasilChat { pesan: PesanChat[]; belumDibaca: number }

/** ?tandai=1 hanya dari halaman sendiri: navigasi lintas situs tidak boleh mengubah penanda baca (R04-04). */
export const tandaiDiminta = (req: NextRequest) =>
  req.nextUrl.searchParams.get("tandai") === "1" && (req.headers.get("sec-fetch-site") ?? "same-origin") === "same-origin";

async function dariTokenChat(tx: Tx, token: string, akun: string) {
  if (!tokenPembeli.safeParse(token).success) tautanTidakBerlaku();
  const [p] = await tx<{ id: string; workspace_id: string; pemilik: string | null; lewat_akun: boolean }[]>`
    select p.id, p.workspace_id, o.akun_pembeli_id as pemilik, coalesce(l.hash_token_akun = ${sha256(token)}, false) as lewat_akun
    from tautan_pembeli l
    join penawaran p on p.id = l.penawaran_id join workspaces w on w.id = p.workspace_id join pesanan o on o.id = p.pesanan_id
    where (l.hash_token = ${sha256(token)} or l.hash_token_akun = ${sha256(token)}) and l.dicabut_pada is null and l.kedaluwarsa_pada > clock_timestamp()
      and p.berlaku_sampai > clock_timestamp()
      and w.akun_id is not null and p.status in ${tx(STATUS_CHAT)}
      and not exists (select 1 from penawaran n where n.pesanan_id = p.pesanan_id and n.versi > p.versi)`;
  if (!p || (p.lewat_akun && p.pemilik !== akun)) tautanTidakBerlaku();
  // D-26 (R05-02): percakapan pesanan milik pembeli lain tidak bisa dibaca atau dikirimi.
  if (p.pemilik && p.pemilik !== akun) throw new Galat("TAUTAN_MILIK_AKUN_LAIN", 403);
  return p;
}

async function milikAkun(tx: Tx, id: string, akun: string) {
  const [p] = await tx<{ id: string; workspace_id: string; status: string }[]>`
    select p.id, p.workspace_id, p.status from penawaran p join workspaces w on w.id = p.workspace_id
    where p.id = ${id} and w.akun_id = ${akun}`;
  if (!p) throw new Galat("AKSES_DITOLAK", 403);
  return p;
}

async function baca(tx: Tx, penawaran: string, sisi: Sisi, tandai: boolean): Promise<HasilChat> {
  const pesan = await tx<PesanChat[]>`
    select * from (
      select id, pengirim as dari, isi, dibuat_pada as pada from pesan_chat
      where penawaran_id = ${penawaran} order by dibuat_pada desc, id desc limit ${MAKS_PESAN}
    ) t order by pada, id`;
  const kolom = sisi === "pembeli" ? tx`pembeli_pada` : tx`pemasok_pada`;
  const lawan = pesan.filter((p) => p.dari !== sisi).map((p) => p.id);
  // Tandai sampai pesan lawan terakhir yang benar-benar dikirim ke klien (bukan jam server), maju saja,
  // dan tanpa tulis bila tidak ada yang baru (R04-05, R04-04).
  if (tandai && lawan.length)
    await tx`insert into chat_dibaca (penawaran_id, ${kolom})
      select ${penawaran}, max(dibuat_pada) from pesan_chat where id in ${tx(lawan)}
      on conflict (penawaran_id) do update set ${kolom} = excluded.${kolom}
      where chat_dibaca.${kolom} is null or chat_dibaca.${kolom} < excluded.${kolom}`;
  const [{ n }] = await tx<{ n: number }[]>`
    select count(*)::integer as n from pesan_chat c left join chat_dibaca d on d.penawaran_id = c.penawaran_id
    where c.penawaran_id = ${penawaran} and c.pengirim <> ${sisi}
      and c.dibuat_pada > coalesce(${sisi === "pembeli" ? tx`d.pembeli_pada` : tx`d.pemasok_pada`}, '-infinity')`;
  return { pesan: [...pesan], belumDibaca: n };
}

async function kirim(tx: Tx, p: { id: string; workspace_id: string }, sisi: Sisi, isi: string) {
  const [{ n }] = await tx<{ n: number }[]>`select count(*)::integer as n from pesan_chat where penawaran_id = ${p.id}`;
  if (n >= MAKS_PESAN) throw new Galat("CHAT_PENUH", 409);
  await tx`insert into pesan_chat (workspace_id, penawaran_id, pengirim, isi) values (${p.workspace_id}, ${p.id}, ${sisi}, ${isi})`;
  return baca(tx, p.id, sisi, false);
}

export function bacaChatPembeli(sql: postgres.Sql, token: string, tandai: boolean, akun: string) {
  return sql.begin(async (tx) => {
    const p = await dariTokenChat(tx, token, akun);
    // Penanda baca hanya diubah oleh pembeli pemilik pesanan.
    return baca(tx, p.id, "pembeli", tandai && p.pemilik === akun);
  });
}

// Batas laju diambil di luar sql.begin: LajuDb meminjam koneksi sendiri, jadi di dalam transaksi bisa
// menghabiskan pool (R04-01). Token diperiksa dulu agar token palsu tetap 404 dan kuota per penawaran (R04-07).
export async function kirimChatPembeli(sql: postgres.Sql, token: string, isi: string, akun: string) {
  const { id } = await sql.begin((tx) => dariTokenChat(tx, token, akun));
  if (!(await laju.ambil("chat-pembeli/" + id, 20, 10 * 60_000))) throw new Galat("TERLALU_SERING", 429);
  return sql.begin(async (tx) => {
    const p = await dariTokenChat(tx, token, akun);
    await ikatPesanan(tx, p.id, akun);
    return kirim(tx, p, "pembeli", isi);
  });
}

export function bacaChatPemasok(sql: postgres.Sql, id: string, akun: string, tandai: boolean) {
  return sql.begin(async (tx) => baca(tx, (await milikAkun(tx, id, akun)).id, "pemasok", tandai));
}

export async function kirimChatPemasok(sql: postgres.Sql, id: string, akun: string, isi: string) {
  if (!(await laju.ambil("chat-pemasok/" + akun, 60, 10 * 60_000))) throw new Galat("TERLALU_SERING", 429);
  return sql.begin(async (tx) => {
    const p = await milikAkun(tx, id, akun);
    // Draf belum sampai ke pembeli, jadi belum ada lawan bicara (R04-09).
    if (!STATUS_CHAT.includes(p.status)) throw new Galat("PENAWARAN_TIDAK_AKTIF", 409);
    return kirim(tx, p, "pemasok", isi);
  });
}
