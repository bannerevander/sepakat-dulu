// Menyiapkan database kosong untuk menjalankan Sepakat Dulu: skema auth + peran (bila bukan Supabase),
// semua migrasi berurutan, lalu data contoh. Jalankan lewat: pnpm db:siapkan
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const postgres = createRequire(new URL("../apps/web/package.json", import.meta.url))("postgres");
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL belum diisi. Salin apps/web/.env.example ke apps/web/.env.local lalu isi.");
  process.exit(1);
}
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
const baca = (berkas) => readFile(new URL(berkas, import.meta.url), "utf8");

try {
  const [{ ada }] = await sql`select to_regclass('public.workspaces') is not null as ada`;
  if (ada) throw new Error("Database sudah berisi skema Sepakat Dulu. Gunakan database kosong.");
  // Supabase sudah menyediakan skema auth dan peran ini; PostgreSQL biasa belum.
  await sql.unsafe(`
    create schema if not exists auth;
    create table if not exists auth.users (id uuid primary key);
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
    end $$;`);
  const migrasi = (await readdir(new URL("migrations/", import.meta.url))).filter((n) => /^\d+_.+\.sql$/.test(n)).sort();
  for (const nama of migrasi) await sql.unsafe(await baca(`migrations/${nama}`));
  for (const seed of ["demo.sql", "bengkel-jawa.sql"]) await sql.unsafe(await baca(`seed/${seed}`));
  console.log(`Database siap: ${migrasi.length} migrasi dan data contoh bengkel diterapkan.`);
} catch (e) {
  console.error("Gagal menyiapkan database:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await sql.end();
}
