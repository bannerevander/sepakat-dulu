# AGENTS.md — sepakat-dulu

Perintah standar (jalankan dari root): `pnpm install`, `pnpm dev`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.

Aturan singkat:
- Teks antarmuka hanya dari `apps/web/i18n/id.json`; warna/ukuran hanya dari token di `apps/web/app/globals.css`.
- `packages/engine` murni: tanpa I/O, tanpa `Date.now()`/`Math.random()`, tanpa dependensi runtime.
- Rahasia hanya di variabel lingkungan; jangan commit `.env*`.
- Commit atas nama pemilik repo saja; hook `.githooks/commit-msg` menolak trailer atribusi otomatis.
