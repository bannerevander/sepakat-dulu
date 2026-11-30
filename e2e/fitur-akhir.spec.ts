import { expect, test } from "@playwright/test";
import { daftar, daftarPembeli, tokenReset } from "./akun";

// Tahap akhir: Mitra-lite (L6, AT-15) sampai janji dikunci, kuota mitra terpakai, catat serah terima (FR-REAL-01),
// tombol revisi janji (FR-CONF-03), dan QR di dialog bagikan (FR-DEMO-04).
test("Bagi ke mitra (L6) → kunci janji → kuota terpakai → catat serah terima tepat janji", async ({ page, browser }, info) => {
  test.setTimeout(150_000);
  await daftar(page, { contoh: true });

  await page.goto("/mitra");
  await page.getByRole("button", { name: "Catat tawaran" }).click();
  await page.getByLabel("Nama bengkel mitra").fill("Mitra B");
  await page.getByLabel("Jumlah sanggup").fill("160");
  await page.getByLabel("Harga per tas").first().fill("8000");
  await page.getByLabel("Siap diserahkan").selectOption({ label: "Kamis, 3 Des sore" });
  await page.getByLabel("Berlaku sampai").selectOption({ label: "Jumat, 11 Des" });
  await page.getByRole("button", { name: "Simpan tawaran" }).click();
  await expect(page.getByText("Tawaran dicatat.")).toBeVisible();

  // AT-15: 500 tas wajib lengkap Kamis sore; tanpa mitra ditahan, dengan Mitra B 140 tas dikerjakan mitra.
  await page.goto("/pesanan/baru");
  await page.getByLabel("Label pembeli").fill("Panitia Mitra E2E");
  await page.getByLabel("Harus lengkap sekaligus").check();
  await page.getByRole("button", { name: "Simpan dan uji" }).click();
  await expect(page).toHaveURL(/\/pesanan\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  await page.getByRole("button", { name: "Uji Hari Apes" }).click();
  await expect(page.getByText(/Dikerjakan Mitra B: 140 tas/)).toBeVisible({ timeout: 15_000 });
  const detail = page.url();

  await page.getByRole("button", { name: "Bagikan ke pembeli" }).click();
  await expect(page.getByRole("img", { name: "Kode QR tautan penawaran" })).toBeVisible({ timeout: 15_000 });
  const tautan = await page.getByRole("dialog").getByRole("link", { name: /Buka sebagai pembeli/ }).getAttribute("href");
  await page.keyboard.press("Escape");

  const ctx = await browser.newContext({ baseURL: info.project.use.baseURL });
  const pb = await ctx.newPage();
  await daftarPembeli(pb, tautan!);
  await pb.getByRole("button", { name: "Lihat pilihan jadwal" }).click();
  const pilihanMitra = pb.getByRole("radio", { name: /Bengkel mitra/ });
  await expect(pilihanMitra.first()).toBeVisible({ timeout: 15_000 });
  await pilihanMitra.first().check();
  await pb.getByRole("button", { name: /^Kirim pilihan . ke bengkel$/ }).click();
  await pb.getByRole("button", { name: "Kirim pilihan ke bengkel" }).click();
  await expect(pb.getByRole("heading", { name: "Pilihan diterima" })).toBeVisible();
  await ctx.close();

  await page.goto(detail);
  await page.getByRole("button", { name: "Kunci janji" }).click();
  await expect(page.getByText("Janji terkunci", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("img", { name: "Kode QR halaman Cek Bukti Sepakat" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ubah jadwal (revisi janji)" })).toBeVisible();

  // FR-REAL-01: serah terima sesuai janji → tepat janji; setelah semua tenggat dicatat, revisi tidak ditawarkan lagi.
  await page.getByRole("button", { name: "Simpan serah terima" }).click();
  await expect(page.getByText(/tepat janji/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Ubah jadwal (revisi janji)" })).toHaveCount(0);

  // Kuota mitra berkurang sebanyak unit yang dikerjakan mitra.
  await page.goto("/mitra");
  await expect(page.getByText("terpakai 140 dari 160")).toBeVisible();
});

test("Kapasitas: hari bisa diliburkan lalu dijadikan hari kerja lagi; pindah 2 minggu berikutnya", async ({ page }) => {
  test.setTimeout(90_000);
  await daftar(page, { contoh: true });
  await page.goto("/kapasitas");
  await expect(page.getByText("Semua angka tahap ini sudah disahkan")).toBeVisible();
  const minggu = page.getByRole("heading", { level: 2 }).first();
  const awal = await minggu.textContent();
  await page.getByRole("button", { name: "2 minggu berikutnya" }).click();
  await expect(page.getByRole("button", { name: "2 minggu sebelumnya" })).toBeEnabled();
  await expect(minggu).not.toHaveText(awal!);
  // Hari terakhir di layar: jauh dari janji contoh, jadi boleh diliburkan.
  const hari = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Tandai libur" }) }).last();
  await hari.getByRole("button", { name: "Tandai libur" }).click();
  await expect(page.getByRole("button", { name: "Jadikan hari kerja" }).first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Jadikan hari kerja" }).first().click();
  // Hari kerja baru berstatus perkiraan sampai disahkan lagi.
  await expect(page.getByRole("button", { name: /^Sahkan \d+ angka yang tampil$/ })).toBeVisible({ timeout: 15_000 });
});

test("Ganti kata sandi: sandi lama salah ditolak; sesudah diganti, masuk lagi dengan sandi baru", async ({ page }) => {
  test.setTimeout(90_000);
  const email = await daftar(page, { contoh: true });
  await page.goto("/pengaturan/akun");
  await page.getByLabel("Kata sandi lama").fill("salah123");
  await page.getByLabel("Kata sandi baru", { exact: true }).fill("baru12345");
  await page.getByLabel("Ulangi kata sandi baru").fill("baru12345");
  await page.getByRole("button", { name: "Simpan kata sandi baru" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Kata sandi lama tidak cocok." })).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Kata sandi lama").fill("rahasia123");
  await page.getByRole("button", { name: "Simpan kata sandi baru" }).click();
  await expect(page.getByText("Kata sandi sudah diganti.", { exact: false })).toBeVisible({ timeout: 15_000 });

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/masuk/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi", { exact: true }).fill("baru12345");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/beranda$/, { timeout: 30_000 });
});

// D-32: lupa kata sandi. Email tidak dikirim di lokal; token dibuat langsung di DB uji lokal seperti akun contoh.
test("Lupa kata sandi: minta tautan → atur sandi baru lewat tautan → masuk; tautan bekas ditolak", async ({ page }) => {
  test.setTimeout(90_000);
  const email = await daftar(page);
  await page.context().clearCookies();
  await page.goto("/masuk");
  await page.getByRole("link", { name: "Lupa kata sandi?" }).click();
  await expect(page).toHaveURL(/\/lupa-sandi$/);
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("button", { name: "Kirim tautan" }).click();
  await expect(page.getByText("Kalau email itu terdaftar, tautan sudah kami kirim.")).toBeVisible({ timeout: 15_000 });

  const token = await tokenReset(email);
  await page.goto(`/atur-ulang-sandi#${token}`);
  await expect(page).toHaveURL(/\/atur-ulang-sandi$/); // token dihapus dari alamat
  await page.getByLabel("Kata sandi baru", { exact: true }).fill("baru12345");
  await page.getByLabel("Ulangi kata sandi baru").fill("baru12345");
  await page.getByRole("button", { name: "Simpan kata sandi baru" }).click();
  await expect(page.getByText("Kata sandi sudah diganti.", { exact: false })).toBeVisible({ timeout: 15_000 });

  // Tautan yang sama dibuka lagi (muat penuh, seperti dari email) → ditolak.
  await page.goto("/masuk");
  await page.goto(`/atur-ulang-sandi#${token}`);
  await page.getByLabel("Kata sandi baru", { exact: true }).fill("lagi12345");
  await page.getByLabel("Ulangi kata sandi baru").fill("lagi12345");
  await page.getByRole("button", { name: "Simpan kata sandi baru" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "sudah tidak berlaku" })).toBeVisible({ timeout: 15_000 });

  await page.goto("/masuk");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi", { exact: true }).fill("baru12345");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/(mulai|beranda)$/, { timeout: 30_000 });
});
