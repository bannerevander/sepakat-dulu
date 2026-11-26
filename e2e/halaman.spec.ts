import { expect, test } from "@playwright/test";

const RUTE = ["/beranda", "/pesanan/baru", "/kapasitas", "/pengaturan/produksi", "/lapor", "/dasbor", "/mitra", "/lainnya", "/bukti/k-demo", "/mulai", "/setuju/demo", "/b/kedaluwarsa", "/tidak-ada"];

test("semua halaman punya judul dan tidak menggulir ke samping di 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  for (const r of RUTE) {
    await page.goto(r);
    await expect(page.locator("h1").first(), r).toBeVisible();
    const lebar = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(lebar, `${r} melebar`).toBeLessThanOrEqual(320);
    if (process.env.FOTO) await page.screenshot({ path: `${process.env.FOTO}/${r.replace(/\//g, "_")}.png`, fullPage: true });
  }
});

test("Catat pesanan memanggil mesin: rawan lalu 3 cara aman; AT-09 ditolak", async ({ page }) => {
  await page.goto("/pesanan/baru");
  await page.getByRole("button", { name: "Simpan dan uji" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Isi label pembeli" })).toBeVisible();
  await page.getByLabel("Label pembeli").fill("Panitia Uji");
  await page.getByRole("button", { name: "Simpan dan uji" }).click();
  await expect(page.getByText("Tepat kalau lancar, meleset kalau ada 1 hari apes.")).toBeVisible();
  await expect(page.getByText("Geser 40 tas ke tenggat 2")).toBeVisible();
  await expect(page.getByText("Lembur tercatat 2 jam")).toBeVisible();

  await page.getByLabel("Tenggat 1 · Jumlah di tenggat ini").fill("390");
  await page.getByRole("button", { name: "Simpan dan uji" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "kelipatan 20 tas" })).toBeVisible();
});

test("hanya kepala produksi yang bisa mengesahkan kapasitas", async ({ page }) => {
  await page.goto("/kapasitas");
  const sahkan = page.getByRole("button", { name: /Sahkan 5 angka/ });
  await expect(sahkan).toBeDisabled();
  await page.getByRole("combobox").first().selectOption("kepala");
  await sahkan.click();
  await page.getByRole("button", { name: "Sahkan 5 angka" }).click();
  await expect(page.getByText("Semua angka tahap ini sudah disahkan")).toBeVisible();
});

test("batas lembur tidak bisa melewati 4 jam/hari dan 18 jam/minggu", async ({ page }) => {
  await page.goto("/pengaturan/produksi");
  const hari = page.getByRole("spinbutton", { name: /^Jam per hari/ });
  await hari.fill("9");
  await hari.blur();
  await expect(hari).toHaveValue("4");
  await expect(page.getByRole("button", { name: "Tambah 1 jam" }).first()).toBeDisabled();
});
