import { expect, test } from "@playwright/test";
import { daftar, daftarPembeli } from "./akun";

test("akun percobaan juri: uji → bagikan tautan bertoken → pembeli memilih → kunci → Bukti Sepakat", async ({ page, browser }, info) => {
  // Dua konteks browser + polling chat: lebih lama dari batas bawaan saat server dev sibuk.
  test.setTimeout(90_000);
  await daftar(page, { contoh: true });
  await page.goto("/beranda");
  // Akun percobaan tampil seperti akun biasa: tanpa label atau panduan khusus.
  await expect(page.getByRole("button", { name: /Panduan/ })).toHaveCount(0);
  await expect(page.getByText("Akun percobaan")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Kotak Masuk" })).toBeVisible();
  await page.getByRole("link", { name: /Panitia Pameran UMKM/ }).first().click();
  await page.getByRole("button", { name: "Uji Hari Apes" }).click();
  await expect(page.getByText("Tepat kalau lancar, meleset kalau ada 1 hari apes.")).toBeVisible();
  await expect(page.getByText("Geser 40 tas ke tenggat 2")).toBeVisible();
  const detail = page.url();

  await page.getByRole("button", { name: "Bagikan ke pembeli" }).click();
  // Server dev bisa lambat saat dua worker berjalan: menerbitkan tautan + kompilasi pertama.
  await expect(page.getByRole("dialog")).toContainText("500 tas", { timeout: 15_000 });
  const tautan = await page.getByRole("dialog").getByRole("link", { name: /Buka sebagai pembeli/ }).getAttribute("href");
  expect(tautan).toMatch(/^\/b\/[A-Za-z0-9_-]{43}$/);
  await page.keyboard.press("Escape");

  // D-26: pembeli di perangkat lain melihat penawaran tanpa akun, tetapi menjawab wajib akun pembeli.
  const ctx = await browser.newContext({ baseURL: info.project.use.baseURL });
  const pb = await ctx.newPage();
  await pb.goto(tautan!);
  await expect(pb.getByText("Masuk sebagai pembeli dulu")).toBeVisible();
  // Tautan ajakan membawa pembeli kembali ke penawaran ini (diperiksa tanpa klik agar tidak bertabrakan dengan goto).
  await expect(pb.getByRole("link", { name: "Daftar sebagai pembeli" })).toHaveAttribute("href", `/daftar?sebagai=pembeli&ke=${encodeURIComponent(tautan!)}`);
  await daftarPembeli(pb, tautan!);
  await expect(pb.getByText("Masuk sebagai pembeli dulu")).toHaveCount(0);
  await expect(pb.getByRole("heading", { name: /berapa yang wajib ada/ })).toBeVisible();
  await pb.getByRole("button", { name: "Lihat pilihan jadwal" }).click();
  await expect(pb.getByRole("radio", { name: /Pilihan A/ })).toBeVisible();
  await pb.getByRole("button", { name: /Kirim pilihan A ke bengkel/ }).click();
  await pb.getByRole("button", { name: "Kirim pilihan ke bengkel" }).click();
  await expect(pb.getByRole("heading", { name: "Pilihan diterima" })).toBeVisible();

  // Pesanan tersimpan di akun pembeli dan bisa dibuka lagi dari Pesanan saya.
  await pb.goto("/pembeli/pesanan");
  await expect(pb.getByRole("button", { name: /Konveksi Medan-A · 500 tas/ })).toBeVisible();
  await pb.getByRole("button", { name: /Konveksi Medan-A · 500 tas/ }).click();
  await expect(pb).toHaveURL(/\/b\/[A-Za-z0-9_-]{43}$/);
  await expect(pb.getByRole("heading", { name: "Pilihan diterima" })).toBeVisible();

  // D-28: chat ala marketplace. Pembeli mulai dari penawaran; bengkel membalas dan mengirim kartu penawaran di chat.
  await pb.getByRole("button", { name: "Chat dengan bengkel" }).click();
  await expect(pb).toHaveURL(/\/pembeli\/chat\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  const tulisPb = pb.getByRole("textbox", { name: "Tulis pesan…" });
  await tulisPb.fill("Bisa kirim contoh bahan dulu?");
  await tulisPb.press("Enter");
  await expect(pb.getByRole("log").getByText("Bisa kirim contoh bahan dulu?")).toBeVisible();
  await expect(pb.getByRole("log").getByLabel("Terkirim")).toBeVisible();

  await page.goto("/chat");
  await page.getByRole("link", { name: /Bisa kirim contoh bahan dulu\?/ }).click();
  await expect(page.getByRole("log").getByText("Bisa kirim contoh bahan dulu?")).toBeVisible();
  await page.getByRole("textbox", { name: "Tulis pesan…" }).fill("Bisa, besok kami kirim.");
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await page.getByRole("button", { name: "Kirim penawaran" }).click();
  await page.getByRole("button", { name: /500 tas/ }).click();
  await expect(page.getByRole("log").getByRole("link", { name: "Lihat pesanan" })).toBeVisible();

  // Pembeli melihat balasan + kartu penawaran (polling), lalu bengkel melihat tanda dibaca.
  await expect(pb.getByRole("log").getByText("Bisa, besok kami kirim.")).toBeVisible({ timeout: 15_000 });
  await expect(pb.getByRole("log").getByRole("button", { name: "Buka penawaran" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("log").getByLabel("Dibaca").first()).toBeVisible({ timeout: 15_000 });
  await expect(pb.getByText("Online")).toBeVisible();
  await ctx.close();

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
  // Keluar meminta konfirmasi (UX-15).
  page.once("dialog", (d) => d.accept());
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

test("chat terpisah dari Kotak Masuk: lencana Chat, dashboard pembeli, chat dari detail pesanan (D-28)", async ({ page, browser }, info) => {
  // Dua konteks browser + polling chat: lebih lama dari batas bawaan saat server dev sibuk.
  test.setTimeout(90_000);
  await daftar(page, { contoh: true });
  await page.goto("/beranda");
  await page.getByRole("link", { name: /Panitia Pameran UMKM/ }).first().click();
  await page.getByRole("button", { name: "Uji Hari Apes" }).click();
  await page.getByRole("button", { name: "Bagikan ke pembeli" }).click();
  const tautan = await page.getByRole("dialog").getByRole("link", { name: /Buka sebagai pembeli/ }).getAttribute("href");
  await page.keyboard.press("Escape");
  const detail = page.url();

  // Pembeli (akun sendiri, D-26) mulai chat dari penawaran.
  const ctx = await browser.newContext({ baseURL: info.project.use.baseURL });
  const pb = await ctx.newPage();
  await daftarPembeli(pb, tautan!);
  await pb.getByRole("button", { name: "Chat dengan bengkel" }).click();
  await expect(pb).toHaveURL(/\/pembeli\/chat\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  await pb.getByRole("textbox", { name: "Tulis pesan…" }).fill("Apakah bisa warna biru?");
  await pb.getByRole("button", { name: "Kirim", exact: true }).click();
  await expect(pb.getByRole("log").getByText("Apakah bisa warna biru?")).toBeVisible();

  // UMKM: chat masuk ke menu Chat (lencana), bukan ke "Perlu tindakan" di Kotak Masuk.
  await page.goto("/beranda");
  await expect(page.getByRole("link", { name: /^Chat/ }).getByText("1 pesan belum dibaca")).toBeAttached({ timeout: 20_000 });
  await expect(page.getByText(/pesan baru/)).toHaveCount(0);
  await page.goto(detail);
  await page.getByRole("button", { name: "Chat dengan pembeli" }).click();
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  await expect(page.getByRole("log").getByText("Apakah bisa warna biru?")).toBeVisible();
  await page.getByRole("textbox", { name: "Tulis pesan…" }).fill("Bisa, tanpa biaya tambahan.");
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await expect(page.getByRole("log").getByText("Bisa, tanpa biaya tambahan.")).toBeVisible();

  // Pembeli: dashboard menampilkan chat belum dibaca, lalu membukanya dari daftar chat.
  await pb.goto("/pembeli");
  await expect(pb.getByRole("heading", { name: /^Halo, e2e-pb-/ })).toBeVisible();
  await expect(pb.getByRole("link", { name: /Bisa, tanpa biaya tambahan\./ })).toBeVisible({ timeout: 15_000 });
  await pb.getByRole("navigation").getByRole("link", { name: /^Chat/ }).click();
  await expect(pb).toHaveURL(/\/pembeli\/chat$/);
  await pb.getByRole("link", { name: /Bisa, tanpa biaya tambahan\./ }).click();
  await expect(pb.getByRole("log").getByText("Bisa, tanpa biaya tambahan.")).toBeVisible();

  // Sudah masuk: halaman depan langsung ke dashboard. Keluar → halaman masuk → Kembali → halaman depan.
  await pb.goto("/");
  await expect(pb).toHaveURL(/\/pembeli$/, { timeout: 15_000 });
  pb.once("dialog", (d) => d.accept());
  await pb.getByRole("button", { name: "Keluar" }).click();
  await expect(pb).toHaveURL(/\/masuk$/, { timeout: 15_000 });
  // Klik bisa jatuh sebelum hidrasi saat server dev sibuk: ulangi sampai pindah.
  await expect(async () => {
    if (new URL(pb.url()).pathname === "/masuk") await pb.getByRole("button", { name: "Kembali" }).click({ timeout: 2_000 });
    await expect(pb).toHaveURL(/\/$/, { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await expect(pb.getByRole("heading", { level: 1 })).toContainText("Uji dulu,");
  await expect(pb.getByRole("button", { name: /Jeda animasi/ })).toHaveCount(0);
  await ctx.close();
});
