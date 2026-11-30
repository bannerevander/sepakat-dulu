import { createRequire } from "node:module";
import { resolve } from "node:path";
import { expect, type Page } from "@playwright/test";

// Helper e2e tanpa mode demo (D-18): setiap tes mendaftarkan akun baru lewat /daftar.
// Akun percobaan (data contoh K-DEMO, hari dibekukan 27 Nov) dibuat dengan menandai email di akun_contoh
// lewat E2E_DATABASE_URL, yang hanya boleh menunjuk ke PostgreSQL lokal.
// Playwright memuat tes sebagai CommonJS dari akar repo; paket postgres milik apps/web.
const postgres = createRequire(resolve("apps/web/package.json"))("postgres") as typeof import("postgres");

async function tandaiContoh(email: string) {
  const url = new URL(process.env.E2E_DATABASE_URL ?? "postgres://tidak-diatur");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("E2E_DATABASE_URL harus menunjuk ke PostgreSQL lokal (akun percobaan tidak dibuat di produksi)");
  }
  const sql = postgres(url.href, { max: 1, onnotice: () => {} });
  try {
    await sql`insert into public.akun_contoh (email) values (${email}) on conflict do nothing`;
  } finally {
    await sql.end();
  }
}

// D-32: token atur ulang dibuat langsung (email tidak dikirim di lokal); yang tersimpan hanya hash-nya.
export async function tokenReset(email: string) {
  const url = new URL(process.env.E2E_DATABASE_URL ?? "postgres://tidak-diatur");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error("E2E_DATABASE_URL harus lokal");
  const { createHash, randomBytes } = await import("node:crypto");
  const token = randomBytes(32).toString("base64url");
  const sql = postgres(url.href, { max: 1, onnotice: () => {} });
  try {
    await sql`insert into public.reset_sandi (token_hash, akun_id, kedaluwarsa)
      select ${createHash("sha256").update(token).digest("hex")}, id, now() + interval '30 minutes' from public.akun where email = ${email}
      on conflict (akun_id) do update set token_hash = excluded.token_hash, kedaluwarsa = excluded.kedaluwarsa`;
  } finally {
    await sql.end();
  }
  return token;
}

export async function daftar(page: Page, { contoh = false } = {}) {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@contoh.test`;
  if (contoh) await tandaiContoh(email);
  await page.goto("/daftar");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi", { exact: true }).fill("rahasia123");
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  // Akun percobaan menyalin data contoh (langsung siap → Kotak Masuk); akun baru ke wizard. Server dev dingin: 30 dtk.
  await expect(page).toHaveURL(contoh ? /\/beranda$/ : /\/mulai$/, { timeout: 30_000 });
  return email;
}

// D-26: akun pembeli. Daftar dari tautan "Daftar sebagai pembeli" lalu kembali ke halaman asal (ke=).
export async function daftarPembeli(page: Page, ke = "") {
  const email = `e2e-pb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@contoh.test`;
  await page.goto(`/daftar?sebagai=pembeli${ke ? `&ke=${encodeURIComponent(ke)}` : ""}`);
  await expect(page.getByRole("radio", { name: /^Pembeli/ })).toBeChecked();
  await page.getByLabel("Email").fill(email);
  const sandi = page.getByLabel("Kata sandi", { exact: true });
  await sandi.fill("rahasia123");
  // Tombol lihat kata sandi.
  await page.getByRole("button", { name: "Tampilkan kata sandi" }).click();
  await expect(sandi).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await expect(page).toHaveURL(ke ? (u) => u.pathname + u.search === ke : /\/pembeli$/, { timeout: 30_000 });
  return email;
}
