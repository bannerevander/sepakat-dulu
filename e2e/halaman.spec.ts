import { expect, test } from "@playwright/test";

const RUTE = ["/cari", "/bengkel/konveksi-medan-a", "/pengaturan/profil", "/beranda", "/pesanan/baru", "/kapasitas", "/pengaturan/produksi", "/lapor", "/dasbor", "/mitra", "/lainnya", "/mulai", "/setuju/demo", "/b/kedaluwarsa", "/tidak-ada"];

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

test("Catat pesanan disimpan ke DB lalu diuji server: AT-09 ditolak, 400+100 rawan dengan 3 cara aman", async ({ page }) => {
  await page.goto("/pesanan/baru");
  await page.getByRole("button", { name: "Simpan dan uji" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Isi label pembeli" })).toBeVisible();
  await page.getByLabel("Label pembeli").fill("Panitia Uji");
  await page.getByLabel("Tenggat 1 · Jumlah di tenggat ini").fill("390");
  await page.getByRole("button", { name: "Simpan dan uji" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "kelipatan 20 tas" })).toBeVisible();

  await page.getByLabel("Tenggat 1 · Jumlah di tenggat ini").fill("400");
  await page.getByRole("button", { name: "Simpan dan uji" }).click();
  await expect(page).toHaveURL(/\/pesanan\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Uji Hari Apes" }).click();
  await expect(page.getByText("Tepat kalau lancar, meleset kalau ada 1 hari apes.")).toBeVisible();
  await expect(page.getByText("Geser 40 tas ke tenggat 2")).toBeVisible();
  await expect(page.getByText("Lembur tercatat 2 jam")).toBeVisible();
});

test("angka kapasitas yang diubah jadi Perkiraan; hanya kepala produksi yang bisa mengesahkan", async ({ page }) => {
  await page.goto("/kapasitas");
  await expect(page.getByText("Semua angka tahap ini sudah disahkan")).toBeVisible();
  const sel = page.getByRole("spinbutton", { name: /Kapasitas Jahit, Senin, 7 Des/ });
  await sel.fill("150");
  await sel.blur();
  await expect(page.getByText("Angka ini perlu disahkan ulang")).toBeVisible();
  const sahkan = page.getByRole("button", { name: /Sahkan 1 angka/ });
  await expect(sahkan).toBeDisabled();
  await page.getByRole("combobox").first().selectOption("kepala");
  await sahkan.click();
  await page.getByRole("button", { name: "Sahkan 1 angka" }).click();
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

test("Cari bengkel → minta penawaran → Kotak Masuk → Catat pesanan terisi (FR-CARI)", async ({ page }) => {
  await page.goto("/cari");
  await page.getByRole("button", { name: "Cari bengkel" }).click();
  await expect(page.getByRole("heading", { name: /^Sanggup · / })).toBeVisible();
  // 400 tas Kamis: Medan-A rawan → hanya di "dengan penyesuaian"; tanpa angka kapasitas di halaman.
  await expect(page.getByRole("region", { name: /^Sanggup dengan penyesuaian/ }).getByText("Konveksi Medan-A")).toBeVisible();
  await expect(page.getByText(/kapasitas \d|siap \d/i)).toHaveCount(0);

  await page.getByRole("region", { name: /^Sanggup dengan penyesuaian/ }).getByRole("link", { name: "Minta penawaran" }).first().click();
  await expect(page.getByLabel(/^Jumlah/)).toHaveValue("400");
  await page.getByRole("button", { name: "Kirim permintaan" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "nomor WhatsApp" })).toBeVisible();
  await page.getByLabel("Nama Anda atau acara").fill("Panitia Lomba");
  await page.getByLabel("Nomor WhatsApp").fill("0812 3456 7890");
  await page.getByRole("button", { name: "Kirim permintaan" }).click();
  await expect(page.getByText("Permintaan terkirim")).toBeVisible();

  await page.getByRole("link", { name: "Lihat di Kotak Masuk pemasok" }).click();
  await expect(page.getByText("Permintaan baru")).toBeVisible();
  await page.getByRole("link", { name: /Panitia Lomba/ }).click();
  await expect(page.getByLabel("Label pembeli")).toHaveValue("Panitia Lomba");
  await page.getByRole("button", { name: "Simpan dan uji" }).click();
  await page.getByRole("button", { name: "Uji Hari Apes" }).click();
  await expect(page.getByText("Tepat kalau lancar, meleset kalau ada 1 hari apes.")).toBeVisible();
});
