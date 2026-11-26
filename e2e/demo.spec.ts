import { expect, test } from "@playwright/test";

test("tur demo: uji → bagikan → pembeli memilih → kunci → cek bukti", async ({ page }) => {
  await page.goto("/beranda");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole("heading", { name: "Kotak Masuk" })).toBeVisible();

  await page.getByRole("link", { name: "Buka pesanan 500 tas" }).click();
  await page.getByRole("button", { name: "Uji Hari Apes" }).click();
  await expect(page.getByText("Tepat kalau lancar, meleset kalau ada 1 hari apes.")).toBeVisible();
  await expect(page.getByText("Geser 40 tas ke Jumat")).toBeVisible();

  await page.getByRole("button", { name: "Bagikan ke pembeli" }).click();
  await expect(page.getByRole("dialog")).toContainText("500 tas");
  await page.getByRole("dialog").getByRole("link", { name: /Buka sebagai pembeli/ }).click();

  await expect(page.getByRole("heading", { name: /berapa yang wajib ada/ })).toBeVisible();
  await page.getByRole("button", { name: "Lihat pilihan jadwal" }).click();
  await expect(page.getByRole("radio", { name: /Pilihan A/ })).toBeVisible();
  await page.getByRole("button", { name: /Kirim pilihan A ke bengkel/ }).click();
  await page.getByRole("button", { name: "Kirim pilihan ke bengkel" }).click();
  await expect(page.getByRole("heading", { name: "Pilihan diterima" })).toBeVisible();

  await page.getByRole("link", { name: "Lanjut sebagai pemasok" }).click();
  await expect(page.getByText("Pilihan pembeli masuk")).toBeVisible();
  await page.getByRole("button", { name: "Kunci janji" }).click();
  await expect(page.getByText("Janji terkunci", { exact: true }).first()).toBeVisible({ timeout: 5000 });

  await page.getByRole("link", { name: "Lihat Bukti Sepakat" }).click();
  await expect(page.getByText("Isi Bukti Sepakat utuh")).toBeVisible();
  await page.getByRole("button", { name: "Ubah data diam-diam (demo)" }).click();
  await expect(page.getByText("Isi Bukti Sepakat berubah")).toBeVisible();
  await expect(page.getByText("Sidik jari isi tidak cocok")).toBeVisible();
});

test("halaman depan: judul, CTA demo, dan coba sendiri", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Uji dulu,");
  await page.getByRole("button", { name: "Tambah 20 tas" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Waktunya tidak cukup" })).toBeVisible();
  await page.getByRole("button", { name: "Kurangi 20 tas" }).click();
  await page.getByRole("button", { name: "Kurangi 20 tas" }).click();
  await page.getByRole("button", { name: "Kurangi 20 tas" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Aman" })).toBeVisible();
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollW).toBeLessThanOrEqual(390);
});
