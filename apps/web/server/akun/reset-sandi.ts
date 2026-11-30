import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type postgres from "postgres";
import { z } from "zod";
import { sandiBaruSkema } from "./data-pribadi";
import { hashSandi } from "./sandi";
import { Galat } from "@/server/konfirmasi/workspace";

// D-32: lupa kata sandi lewat email. Token 32 byte acak (base64url, 43 karakter), berlaku 30 menit, sekali pakai.
// Yang tersimpan hanya SHA-256-nya, jadi isi tabel tidak bisa dipakai untuk mengatur ulang sandi.
export const UMUR_TOKEN_MENIT = 30;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

// R09-01: format email sama dengan daftar, jadi input kosong/salah ketik ditolak (bukan dijawab "terkirim").
export const mintaResetSkema = z.strictObject({ email: z.string().trim().toLowerCase().pipe(z.email().max(254)) });
export const aturUlangSkema = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/), sandiBaru: sandiBaruSkema });

/** Token mentah untuk dikirim lewat email bila email terdaftar, null bila tidak. Token lama akun itu dibatalkan. */
export async function buatTokenReset(sql: postgres.Sql, email: string): Promise<string | null> {
  // R09-05: satu kueri atomik; token lama akun itu tertimpa (unique akun_id), jadi paling banyak satu yang aktif.
  const token = randomBytes(32).toString("base64url");
  const r = await sql`
    insert into public.reset_sandi (token_hash, akun_id, kedaluwarsa)
    select ${hashToken(token)}, id, now() + make_interval(mins => ${UMUR_TOKEN_MENIT}) from public.akun where email = ${email}
    on conflict (akun_id) do update set token_hash = excluded.token_hash, kedaluwarsa = excluded.kedaluwarsa, dibuat_pada = now()
    returning akun_id`;
  return r.length ? token : null;
}

/**
 * Ganti sandi dengan token. Token dicek dulu (murah) sebelum scrypt, lalu dihapus secara atomik saat dipakai,
 * jadi dua permintaan serentak dengan token yang sama hanya satu yang berhasil.
 * shortcut: sesi yang sudah masuk di perangkat lain tetap berlaku sampai cookie kedaluwarsa (sesi.ts).
 */
export async function aturUlangSandi(sql: postgres.Sql, token: string, sandiBaru: string) {
  const h = hashToken(token);
  const [ada] = await sql`select 1 from public.reset_sandi where token_hash = ${h} and kedaluwarsa > now()`;
  if (!ada) throw new Galat("TAUTAN_TIDAK_BERLAKU", 410);
  const hashBaru = await hashSandi(sandiBaru);
  return sql.begin(async (tx) => {
    const [r] = await tx<{ akun_id: string }[]>`
      delete from public.reset_sandi where token_hash = ${h} and kedaluwarsa > now() returning akun_id`;
    if (!r) throw new Galat("TAUTAN_TIDAK_BERLAKU", 410);
    await tx`update public.akun set sandi_hash = ${hashBaru} where id = ${r.akun_id}`;
    return { diganti: true as const };
  });
}
