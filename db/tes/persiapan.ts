import { readdir, readFile } from "node:fs/promises";
import postgres from "postgres";

export default async function persiapan() {
  const masukan = process.env.TEST_DATABASE_URL ?? "";
  const alamat = URL.canParse(masukan) ? new URL(masukan) : null;
  if (!alamat || !["postgres:", "postgresql:"].includes(alamat.protocol)
      || !["localhost", "127.0.0.1", "[::1]"].includes(alamat.hostname)
      || alamat.search || !alamat.pathname.slice(1)) {
    throw new Error("TEST_DATABASE_URL harus menunjuk ke database uji PostgreSQL lokal yang kosong");
  }

  const sql = postgres(alamat.href, { max: 1, prepare: false, connect_timeout: 5 });
  try {
    const [{ versi, terisi }] = await sql<{ versi: number; terisi: boolean }[]>`
      select current_setting('server_version_num')::integer as versi, exists (
        select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname in ('public', 'auth')
      ) as terisi
    `;
    if (versi < 170000 || versi >= 180000 || terisi) {
      throw new Error("Gunakan database uji kosong di PostgreSQL 17");
    }
    await sql.unsafe(`
      create schema auth;
      create table auth.users (id uuid primary key);
      do $$
      begin
        if not exists (select 1 from pg_roles where rolname = 'anon') then
          create role anon nologin;
        end if;
        if not exists (select 1 from pg_roles where rolname = 'authenticated') then
          create role authenticated nologin;
        end if;
        if not exists (select 1 from pg_roles where rolname = 'service_role') then
          create role service_role nologin bypassrls;
        end if;
      end;
      $$;
    `);

    const folder = new URL("../migrations/", import.meta.url);
    const migrasi = (await readdir(folder)).filter((nama) => /^\d+_.+\.sql$/.test(nama)).sort();
    for (const nama of migrasi) await sql.unsafe(await readFile(new URL(nama, folder), "utf8"));
    await sql.unsafe(await readFile(new URL("../seed/demo.sql", import.meta.url), "utf8"));
  } finally {
    await sql.end();
  }
}
