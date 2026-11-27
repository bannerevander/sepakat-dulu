import { expect, test } from "@playwright/test";
import { daftar } from "./akun";

test("akun percobaan juri: uji → bagikan tautan bertoken → pembeli memilih → kunci → Bukti Sepakat", async ({ page }) => {
  await daftar(page, { contoh: true });
  await page.goto("/beranda");
  await expect(page.getByRole("button", { name: /Panduan/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kotak Masuk" })).toBeVisible();
  await page.getByRole("link", { name: "Buka pesanan 500 tas" }).click();
  await page.getByRole("button", { name: "Uji Hari Apes" }).click();
  await expect(page.getByText("Tepat kalau lancar, meleset kalau ada 1 hari apes.")).toBeVisible();
  await expect(page.getByText("Geser 40 tas ke tenggat 2")).toBeVisible();
  const detail = page.url();

  await page.getByRole("button", { name: "Bagikan ke pembeli" }).click();
  await expect(page.getByRole("dialog")).toContainText("500 tas");
  const tautan = await page.getByRole("dialog").getByRole("link", { name: /Buka sebagai pembeli/ }).getAttribute("href");
  expect(tautan).toMatch(/^\/b\/[A-Za-z0-9_-]{43}$/);
  await page.keyboard.press("Escape");

  await page.goto(tautan!);
  await expect(page.getByRole("heading", { name: /berapa yang wajib ada/ })).toBeVisible();
  await page.getByRole("button", { name: "Lihat pilihan jadwal" }).click();
  await expect(page.getByRole("radio", { name: /Pilihan A/ })).toBeVisible();
  await page.getByRole("button", { name: /Kirim pilihan A ke bengkel/ }).click();
  await page.getByRole("button", { name: "Kirim pilihan ke bengkel" }).click();
  await expect(page.getByRole("heading", { name: "Pilihan diterima" })).toBeVisible();

  await page.goto(detail);
  await expect(page.getByText("Pilihan pembeli masuk")).toBeVisible();
  await page.getByRole("button", { name: "Kunci janji" }).click();
  await expect(page.getByText("Janji terkunci", { exact: true }).first()).toBeVisible({ timeout: 10000 });

  // Bukti Sepakat (FR-PROOF): diperiksa publik, ketahuan bila isi DB diubah diam-diam, utuh lagi setelah dipulihkan.
  await page.getByRole("link", { name: "Lihat Bukti Sepakat" }).click();
  await expect(page).toHaveURL(/\/cek\/[0-9a-f]{64}$/);
  await expect(page.getByText("Isi Bukti Sepakat utuh")).toBeVisible();
  await expect(page.getByText("Tanda tangan pemasok sah")).toBeVisible();
  await expect(page.getByText("Rantai utuh")).toBeVisible();
  // D-18: tombol ubah diam-diam demo sudah dihapus; perubahan DB diuji di db/tes (FR-PROOF-04).
  await expect(page.getByRole("button", { name: /diam-diam/ })).toHaveCount(0);

  // Tautan pembeli ikut menampilkan janji terkunci.
  await page.goto(tautan!);
  await expect(page.getByRole("heading", { name: "Janji terkunci" })).toBeVisible();

  // Keluar: halaman pemasok kembali meminta Masuk.
  await page.goto("/beranda");
  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/masuk/);
  await page.goto("/kapasitas");
  await expect(page).toHaveURL(/\/masuk\?ke=%2Fkapasitas/);
});

test("halaman depan: judul, CTA daftar tanpa demo, dan simulasi", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Uji dulu,");
  await expect(page.getByRole("link", { name: /Daftar gratis/ }).first()).toHaveAttribute("href", "/daftar");
  await expect(page.getByText(/Coba demo|Mode demo/)).toHaveCount(0);
  await page.getByRole("button", { name: "Tambah 20 tas" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Waktunya tidak cukup" })).toBeVisible();
  await page.getByRole("button", { name: "Kurangi 20 tas" }).click();
  await page.getByRole("button", { name: "Kurangi 20 tas" }).click();
  await page.getByRole("button", { name: "Kurangi 20 tas" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Aman" })).toBeVisible();
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollW).toBeLessThanOrEqual(390);
});
