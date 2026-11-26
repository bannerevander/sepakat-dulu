import "server-only";
import postgres from "postgres";

// AGENTS.md §8: koneksi Postgres langsung lewat Supavisor mode transaksi (port 6543),
// jadi prepared statement dimatikan. Dibuat malas agar build/CI tanpa DATABASE_URL tetap jalan.
let klien: postgres.Sql | undefined;

export function db(): postgres.Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum diatur");
  return (klien ??= postgres(url, { prepare: false, max: 5, idle_timeout: 20, connect_timeout: 10 }));
}
