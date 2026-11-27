import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import { COOKIE_AKUN, nilaiCookieAkun } from "@/server/akun/sesi";

// D-26: aksi pembeli (jawab penawaran, chat, minta penawaran, papan) wajib akun pembeli. Panggil setelah RATE_LIMIT_SECRET di-stub.
export async function idAkunPembeli(sql: postgres.Sql) {
  const [a] = await sql<{ id: string }[]>`insert into public.akun (email, sandi_hash, jenis)
    values (${randomUUID() + "@pembeli.test"}, 'uji', 'pembeli') returning id`;
  return a.id;
}

export async function akunPembeli(sql: postgres.Sql) {
  const id = await idAkunPembeli(sql);
  const { nilai } = nilaiCookieAkun(id);
  return { id, nilai, cookie: `${COOKIE_AKUN}=${nilai}` };
}
