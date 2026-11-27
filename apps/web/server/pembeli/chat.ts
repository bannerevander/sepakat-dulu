import "server-only";
import { createHash } from "node:crypto";
import type postgres from "postgres";
import { z } from "zod";
import { LajuDb } from "@/server/cari/batas-laju";
import { Galat, tautanTidakBerlaku, type Tx } from "@/server/konfirmasi/workspace";
import { tokenPembeli } from "@/server/kontrak";

// D-22: chat teks pembeli ↔ UMKM per penawaran. Pembeli diautentikasi tautan bertoken (diperiksa ulang tiap
// permintaan, H-05); UMKM lewat akun pemilik workspace. Pemeriksaan tanpa kunci baris workspace agar polling
// tidak bertabrakan dengan transaksi Kunci janji.
const laju = new LajuDb();
const sha256 = (isi: string) => createHash("sha256").update(isi).digest("hex");
const MAKS_PESAN_DIMUAT = 200;

export const kirimChat = z.strictObject({ isi: z.string().trim().min(1).max(1000) });
export type Sisi = "pembeli" | "pemasok";
export interface PesanChat { id: string; dari: Sisi; isi: string; pada: string }
export interface HasilChat { pesan: PesanChat[]; belumDibaca: number }

async function dariTokenChat(tx: Tx, token: string) {
  if (!tokenPembeli.safeParse(token).success) tautanTidakBerlaku();
  const [p] = await tx<{ id: string; workspace_id: string }[]>`
    select p.id, p.workspace_id from tautan_pembeli l
    join penawaran p on p.id = l.penawaran_id join workspaces w on w.id = p.workspace_id
    where l.hash_token = ${sha256(token)} and l.dicabut_pada is null and l.kedaluwarsa_pada > clock_timestamp()
      and w.akun_id is not null and p.status in ('dibagikan', 'diusulkan_pembeli', 'disepakati', 'ditolak')
      and not exists (select 1 from penawaran n where n.pesanan_id = p.pesanan_id and n.versi > p.versi)`;
  if (!p) tautanTidakBerlaku();
  return p;
}

async function milikAkun(tx: Tx, id: string, akun: string) {
  const [p] = await tx<{ id: string; workspace_id: string }[]>`
    select p.id, p.workspace_id from penawaran p join workspaces w on w.id = p.workspace_id
    where p.id = ${id} and w.akun_id = ${akun}`;
  if (!p) throw new Galat("AKSES_DITOLAK", 403);
  return p;
}

async function baca(tx: Tx, penawaran: string, sisi: Sisi, tandai: boolean): Promise<HasilChat> {
  if (tandai) await tandaiDibaca(tx, penawaran, sisi);
  const pesan = await tx<PesanChat[]>`
    select * from (
      select id, pengirim as dari, isi, dibuat_pada as pada from pesan_chat
      where penawaran_id = ${penawaran} order by dibuat_pada desc, id desc limit ${MAKS_PESAN_DIMUAT}
    ) t order by pada, id`;
  const [{ n }] = await tx<{ n: number }[]>`
    select count(*)::integer as n from pesan_chat c left join chat_dibaca d on d.penawaran_id = c.penawaran_id
    where c.penawaran_id = ${penawaran} and c.pengirim <> ${sisi}
      and c.dibuat_pada > coalesce(${sisi === "pembeli" ? tx`d.pembeli_pada` : tx`d.pemasok_pada`}, '-infinity')`;
  return { pesan: [...pesan], belumDibaca: n };
}

async function tandaiDibaca(tx: Tx, penawaran: string, sisi: Sisi) {
  const kolom = sisi === "pembeli" ? tx`pembeli_pada` : tx`pemasok_pada`;
  await tx`insert into chat_dibaca (penawaran_id, ${kolom}) values (${penawaran}, clock_timestamp())
    on conflict (penawaran_id) do update set ${kolom} = excluded.${kolom}`;
}

async function kirim(tx: Tx, p: { id: string; workspace_id: string }, sisi: Sisi, isi: string) {
  await tx`insert into pesan_chat (workspace_id, penawaran_id, pengirim, isi) values (${p.workspace_id}, ${p.id}, ${sisi}, ${isi})`;
  // Pesan sendiri tidak dihitung sebagai "pesan baru" untuk pengirimnya.
  await tandaiDibaca(tx, p.id, sisi);
  return baca(tx, p.id, sisi, false);
}

export function bacaChatPembeli(sql: postgres.Sql, token: string, tandai: boolean) {
  return sql.begin(async (tx) => baca(tx, (await dariTokenChat(tx, token)).id, "pembeli", tandai));
}

export async function kirimChatPembeli(sql: postgres.Sql, token: string, isi: string) {
  if (!(await laju.ambil("chat-pembeli/" + sha256(token), 20, 10 * 60_000))) throw new Galat("TERLALU_SERING", 429);
  return sql.begin(async (tx) => kirim(tx, await dariTokenChat(tx, token), "pembeli", isi));
}

export function bacaChatPemasok(sql: postgres.Sql, id: string, akun: string, tandai: boolean) {
  return sql.begin(async (tx) => baca(tx, (await milikAkun(tx, id, akun)).id, "pemasok", tandai));
}

export async function kirimChatPemasok(sql: postgres.Sql, id: string, akun: string, isi: string) {
  return sql.begin(async (tx) => {
    const p = await milikAkun(tx, id, akun);
    if (!(await laju.ambil("chat-pemasok/" + p.workspace_id, 60, 10 * 60_000))) throw new Galat("TERLALU_SERING", 429);
    return kirim(tx, p, "pemasok", isi);
  });
}
