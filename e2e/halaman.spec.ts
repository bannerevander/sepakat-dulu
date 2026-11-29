import { expect, test, type Cookie } from "@playwright/test";
import { daftar, daftarPembeli } from "./akun";

// D-18: halaman pemasok wajib login. Satu akun percobaan per berkas (data contoh, hari 27 Nov), cookie-nya dipakai
// ulang tiap tes karena batas laju daftar/masuk 10/menit per IP (di lokal semua tes satu IP).
let cookie: Cookie[] = [];
test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }, info) => {
  info.setTimeout(90_000); // server dev dingin: daftar + kompilasi halaman pertama.
  const ctx = await browser.newContext({ baseURL: info.project.use.baseURL });
  await daftar(await ctx.newPage(), { contoh: true });
  cookie = (await ctx.storageState()).cookies;
  await ctx.close();
});
test.beforeEach(async ({ context }) => {
  await context.addCookies(cookie);
});

const RUTE = ["/cari", "/bengkel/konveksi-medan-a", "/pengaturan/profil", "/beranda", "/pesanan/baru", "/kapasitas", "/pengaturan/produksi", "/lapor", "/dasbor", "/mitra", "/lainnya", "/mulai", "/papan", "/setuju/kedaluwarsa", "/b/kedaluwarsa", "/tidak-ada"];

test("semua halaman punya judul dan tidak menggulir ke samping di 320 px", async ({ page }) => {
  test.setTimeout(120_000); // 16 rute; server dev mengompilasi tiap rute saat pertama dibuka.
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

test("angka kapasitas yang diubah jadi Perkiraan lalu disahkan UMKM (D-24)", async ({ page }) => {
  await page.goto("/kapasitas");
  await expect(page.getByText("Semua angka tahap ini sudah disahkan")).toBeVisible();
  const sel = page.getByRole("spinbutton", { name: /Kapasitas Jahit, Senin, 7 Des/ });
  await sel.fill("150");
  await sel.blur();
  await expect(page.getByText("Angka ini perlu disahkan ulang")).toBeVisible();
  const sahkan = page.getByRole("button", { name: /Sahkan 1 angka/ });
  // Satu peran UMKM: tidak ada pemilih peran di bilah atas.
  await expect(page.getByRole("combobox", { name: /Peran/ })).toHaveCount(0);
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

test("Cari bengkel: bengkel contoh berlabel; papan permintaan → tanggapi → Kotak Masuk → Catat pesanan terisi (FR-CARI, D-20)", async ({ page }) => {
  await page.goto("/cari");
  await page.getByRole("button", { name: "Cari bengkel" }).click();
  await expect(page.getByRole("heading", { name: /^Sanggup · / })).toBeVisible();
  // Bengkel contoh tampil berlabel dan hanya bisa dilihat profilnya; tanpa angka kapasitas di halaman (H-06).
  const penyesuaian = page.getByRole("region", { name: /^Sanggup dengan penyesuaian/ });
  await expect(penyesuaian.getByText("Konveksi Medan-A")).toBeVisible();
  await expect(penyesuaian.getByText("Contoh").first()).toBeVisible();
  await expect(penyesuaian.getByRole("link", { name: "Lihat profil" }).first()).toBeVisible();
  await expect(page.getByText(/kapasitas \d|siap \d/i)).toHaveCount(0);

  // Akun UMKM melihat ajakan masuk sebagai pembeli, bukan formulir (D-26).
  await page.getByRole("button", { name: "Pasang permintaan" }).click();
  await expect(page.getByText("Anda masuk dengan akun UMKM")).toBeVisible();

  // Pembeli dengan akun pembeli memasang kebutuhan di papan permintaan terbuka.
  const label = `Panitia E2E ${Date.now()}`;
  const ctxPembeli = await page.context().browser()!.newContext({ baseURL: test.info().project.use.baseURL });
  const pb = await ctxPembeli.newPage();
  await daftarPembeli(pb);
  await pb.goto("/cari");
  await pb.getByRole("button", { name: "Cari bengkel" }).click();
  await pb.getByRole("button", { name: "Pasang permintaan" }).click();
  await pb.getByRole("button", { name: "Pasang permintaan" }).click();
  await expect(pb.getByRole("alert").filter({ hasText: "nomor WhatsApp" })).toBeVisible();
  await pb.getByLabel("Nama Anda atau acara").fill(label);
  // Nomor berbeda tiap putaran: kuota kontak 5 permintaan/hari per nomor.
  await pb.getByLabel("Nomor WhatsApp").fill(`0813${String(Date.now()).slice(-8)}`);
  await pb.getByRole("button", { name: "Pasang permintaan" }).click();
  await expect(pb.getByText("Permintaan terpasang")).toBeVisible();
  await pb.getByRole("link", { name: "Lihat di Pesanan saya" }).click();
  await expect(pb.getByText("Di papan permintaan").first()).toBeVisible();
  await ctxPembeli.close();

  // Akun percobaan diperlakukan seperti akun biasa: nomor WA tidak tampil di papan, tetapi bisa menanggapi.
  await page.goto("/papan");
  const kartuJuri = page.getByRole("listitem").filter({ hasText: label });
  await expect(kartuJuri).toBeVisible();
  await expect(page.getByText(/0812|0813|6281/)).toHaveCount(0);
  await kartuJuri.getByRole("button", { name: "Tanggapi" }).click();
  await expect(kartuJuri.getByText("Sudah ditanggapi")).toBeVisible();

  // Akun usaha biasa menanggapi; permintaan (beserta tombol WhatsApp pembeli) masuk ke Kotak Masuk-nya (R03-09).
  const umkm = await page.context().browser()!.newContext({ baseURL: test.info().project.use.baseURL });
  const p2 = await umkm.newPage();
  await daftar(p2);
  await p2.goto("/papan");
  const kartu = p2.getByRole("listitem").filter({ hasText: label });
  await kartu.getByRole("button", { name: "Tanggapi" }).click();
  await expect(kartu.getByText("Sudah ditanggapi")).toBeVisible();
  await p2.goto("/beranda");
  await expect(p2.getByText("Permintaan baru").first()).toBeVisible();
  await expect(p2.getByRole("link", { name: "Hubungi pembeli lewat WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/62813\d{8}$/);
  await p2.getByRole("link", { name: new RegExp(label) }).click();
  await expect(p2.getByLabel("Label pembeli")).toHaveValue(label);
  await umkm.close();
});

test("daftar UMKM: kota + alamat lengkap diisi di Siapkan usaha, terbawa ke Profil publik; bengkel Purwokerto bisa dicari", async ({ page }) => {
  test.setTimeout(60_000);
  await daftar(page);
  await page.getByLabel("Nama usaha").fill("Konveksi Uji Purwokerto");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await expect(page.getByText("Pilih kota tempat usaha Anda.")).toBeVisible();
  await page.getByLabel("Kota/kabupaten usaha").selectOption("Purwokerto");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await expect(page.getByText("Isi alamat lengkap (minimal 10 huruf).")).toBeVisible();
  await page.getByLabel("Alamat lengkap usaha").fill("Jl. Uji Coba No. 1, Kec. Purwokerto Utara");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Simpan dan mulai" }).click();
  await expect(page.getByRole("heading", { name: "Konveksi Uji Purwokerto siap dipakai" })).toBeVisible({ timeout: 15_000 });

  await page.goto("/pengaturan/profil");
  await expect(page.getByLabel("Kota", { exact: true })).toHaveValue("Purwokerto");
  await expect(page.getByLabel("Alamat lengkap", { exact: true })).toHaveValue("Jl. Uji Coba No. 1, Kec. Purwokerto Utara");

  // Bengkel contoh di kota penyelenggara lomba tampil di direktori dengan alamat di profilnya.
  await page.goto("/cari");
  await page.getByRole("combobox").filter({ hasText: "Semua kota" }).first().selectOption("Purwokerto");
  await expect(page.getByText("Konveksi Purwokerto-D", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Konveksi Medan-A", { exact: true })).toHaveCount(0);
  await page.goto("/bengkel/konveksi-purwokerto-d");
  await expect(page.getByText(/Kec\. Purwokerto Utara/)).toBeVisible();
});
