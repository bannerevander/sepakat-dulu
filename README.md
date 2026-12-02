<div align="center">

# Sepakat Dulu

**Uji dulu, baru sepakat.**

Janji produksi yang teruji untuk UMKM berbasis pesanan, dengan lembur yang terlihat, dibatasi, dan disetujui.

[**Buka aplikasi → sepakat-dulu.vercel.app**](https://sepakat-dulu.vercel.app)

![Sepakat Dulu](apps/web/app/opengraph-image.png)

</div>

---

## Masalah

UMKM produksi berbasis pesanan (konveksi, percetakan, mebel, fabrikasi kecil, bakery pesanan) sering menjanjikan tenggat dengan hitungan kira-kira. Ketika satu hari produksi terganggu, karena mesin rusak, listrik padam, atau pekerja sakit, jalan keluarnya hampir selalu sama: **lembur mendadak** dan janji ke pembeli lain ikut tergeser. Pembeli pun tidak punya cara untuk mengetahui apakah janji yang ia terima masuk akal.

## Solusi

Sepakat Dulu menjalankan siklus **Uji → Cari → Kunci → Belajar** sebelum dan sesudah janji diberikan.

| Langkah | Fitur | Yang dilakukan |
| --- | --- | --- |
| **Uji** | Uji Hari Apes | Menguji apakah janji tetap terpenuhi walau satu tahap produksi kehilangan kapasitas selama satu hari. |
| **Cari** | Jalan Aman | Bila janji rapuh, mencari perubahan terkecil yang aman: geser jumlah, majukan syarat, mundurkan tenggat, bagi ke bengkel mitra, atau lembur terbatas. Setiap perubahan punya pihak yang jelas bertindak. |
| **Kunci** | Kunci Janji + Bukti Sepakat | Mengunci kapasitas secara atomik tanpa menggeser pesanan lain, lalu menerbitkan kuitansi bertanda tangan digital yang ketahuan bila diubah. Siapa pun bisa memeriksanya lewat halaman cek atau kode QR. |
| **Belajar** | Lapor Harian + Peringatan Dini | Hasil produksi harian menyarankan besar "hari apes" yang lebih tepat, dan janji aktif yang terancam langsung muncul sebagai peringatan. |

Semua keputusan janji dihitung oleh mesin yang **deterministik dan dapat diperiksa**, tanpa AI atau tebakan.

## Kerja layak (SDG 8)

Lembur tidak dilarang, tetapi:

- **terlihat**: setiap jam lembur tercatat per tahap dan per hari, dan tampil di Dasbor Kerja Layak;
- **dibatasi**: maksimal 4 jam per hari dan 18 jam per minggu (PP 35/2021), dikunci di aplikasi dan di basis data, serta tidak pernah di hari istirahat;
- **disetujui**: lembur hanya bisa dijanjikan setelah disetujui UMKM dan pekerja. Pekerja memberi persetujuan lewat tautan tanpa perlu akun.

## Fitur

**Untuk UMKM**
- Kotak Masuk: pesanan, permintaan, dan peringatan yang perlu ditindaklanjuti.
- Catat pesanan dengan satu atau dua tenggat, lalu Uji Hari Apes dan Jalan Aman.
- Kapasitas per tahap per hari, hari libur, dan pengesahan angka.
- Bagikan penawaran ke pembeli lewat tautan atau kode QR, lalu kunci janji.
- Catat serah terima, revisi janji, Lapor Harian, dan Dasbor Kerja Layak.
- Mitra (bagi sebagian pesanan ke bengkel lain), Papan permintaan, dan Chat.
- Profil publik dengan foto usaha (metadata lokasi foto dibuang otomatis).

**Untuk pembeli**
- Cari bengkel berdasarkan nama, produk, kategori, dan kota (80 kota di 38 provinsi).
- Cek bengkel mana yang sanggup memenuhi jumlah dan tenggat tertentu.
- Minta penawaran, pilih jadwal yang aman, chat dengan bengkel, dan lihat Bukti Sepakat.

**Akun dan data**
- Masuk dengan email dan kata sandi, ganti kata sandi, serta atur ulang kata sandi lewat email.
- Unduh semua data pribadi dan hapus akun sendiri (UU 27/2022 tentang Pelindungan Data Pribadi).

## Keamanan dan privasi

- Otorisasi diperiksa di server pada setiap aksi. Browser pembeli hanya menerima tabel kelayakan, bukan kapasitas bebas, nama pesanan lain, atau kalender internal bengkel.
- Semua tabel basis data memakai Row Level Security tanpa akses langsung dari browser.
- Kata sandi disimpan sebagai hash scrypt. Token tautan disimpan sebagai hash, sekali pakai bila perlu, dan bisa dicabut.
- Bukti Sepakat memakai JSON kanonik (JCS), SHA-256, rantai hash, dan tanda tangan ECDSA.
- Ada batas laju untuk login, pencarian, chat, dan email, serta perlindungan CSRF dan clickjacking.
- Data pribadi pekerja tidak disimpan. Lembur dicatat secara agregat per tahap per hari.

## Arsitektur

```
Browser (Next.js App Router, PWA)
   │  hanya proyeksi publik / milik sendiri
   ▼
Server Next.js (rute API, validasi zod, otorisasi, batas laju)
   │  mengimpor ──► packages/engine  (mesin hitung murni: hitungSiap, ujiJanji,
   │                                  cariJalanAman, sarankanDelta, Bukti Sepakat)
   ▼
PostgreSQL 17 / Supabase (RLS, transaksi kunci janji dengan FOR UPDATE)
```

| Bagian | Teknologi |
| --- | --- |
| Antarmuka | Next.js 16 (App Router), React 19, Tailwind CSS 4, Three.js (animasi halaman depan) |
| Server | Rute API Next.js, zod, driver `postgres`, nodemailer (email atur ulang kata sandi) |
| Mesin hitung | TypeScript murni, tanpa I/O dan tanpa dependensi runtime |
| Basis data | PostgreSQL 17 di Supabase |
| Pengujian | Vitest + fast-check (unit dan property test), uji integrasi basis data, Playwright (dua konteks browser) |
| Hosting | Vercel, dengan CI GitHub Actions |

## Struktur repositori

```
apps/web/          Aplikasi Next.js: halaman, komponen, server (rute API), kamus teks (i18n/id.json)
packages/engine/   Mesin hitung murni dan deterministik, beserta uji penerimaan dan property test
db/migrations/     Skema PostgreSQL bernomor (RLS aktif di semua tabel)
db/seed/           Data contoh bengkel [Data simulasi]
db/tes/            Uji integrasi basis data
e2e/               Uji end-to-end Playwright (UMKM + pembeli)
.github/workflows/ CI (typecheck, lint, test, build) dan keep-alive basis data
```

## Menjalankan secara lokal

Cara tercepat untuk mencoba adalah membuka [sepakat-dulu.vercel.app](https://sepakat-dulu.vercel.app). Untuk menjalankannya di komputer sendiri:

**Kebutuhan:** Node.js 24, pnpm 12 (`corepack enable` lalu `corepack prepare pnpm@12.9.1 --activate`), dan PostgreSQL 17 kosong. Database bisa berupa PostgreSQL lokal atau proyek Supabase gratis.

1. **Unduh kode dan pasang dependensi**

   ```bash
   git clone https://github.com/bannerevander/sepakat-dulu.git
   cd sepakat-dulu
   pnpm install
   ```

2. **Isi variabel lingkungan.** Salin `apps/web/.env.example` menjadi `apps/web/.env.local`, lalu isi minimal dua nilai berikut:

   ```bash
   DATABASE_URL=postgres://postgres:<kata-sandi-postgres-anda>@localhost:5432/sepakat
   RATE_LIMIT_SECRET=<hasil perintah: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
   ```

3. **Siapkan database.** Perintah ini membuat seluruh tabel (migrasi `db/migrations` berurutan) dan mengisi bengkel contoh:

   ```bash
   pnpm db:siapkan
   ```

4. **Jalankan website**

   ```bash
   pnpm dev          # mode pengembangan: http://localhost:3000
   # atau mode produksi:
   pnpm build && pnpm --filter web start
   ```

5. Buka `http://localhost:3000`, klik **Daftar**, lalu buat akun **UMKM** atau **Pembeli**. Bengkel contoh langsung bisa dicari di halaman **Cari bengkel**.

**Variabel lingkungan** (lihat [`apps/web/.env.example`](apps/web/.env.example)):

| Variabel | Wajib | Fungsi |
| --- | --- | --- |
| `DATABASE_URL` | Ya | Koneksi PostgreSQL. Di Supabase pakai *transaction pooler* (port 6543). |
| `RATE_LIMIT_SECRET` | Ya | Rahasia acak ≥ 32 byte untuk tanda sesi dan batas laju. |
| `BUKTI_SECRET` | Tidak | Kunci pembungkus Bukti Sepakat. Bila kosong, diturunkan dari `RATE_LIMIT_SECRET`. |
| `EMAIL_PENGIRIM`, `EMAIL_SANDI_APLIKASI` | Tidak | Gmail dan sandi aplikasinya untuk email atur ulang kata sandi. Bila kosong, email tidak dikirim. |
| `NEXT_PUBLIC_SITE_URL` | Tidak | Alamat publik untuk tautan di email. |

Rahasia hanya disimpan di variabel lingkungan dan tidak pernah di repositori.

## Pengujian

```bash
pnpm typecheck && pnpm lint && pnpm test   # tipe, lint, unit + property test
pnpm build                                 # build produksi
pnpm test:db                               # integrasi DB; TEST_DATABASE_URL ke PostgreSQL lokal kosong
pnpm test:e2e                              # Playwright; butuh server dev berjalan
```

## Catatan data

Bengkel contoh, alamat, foto, dan riwayatnya adalah **data simulasi** yang diberi label di aplikasi. Foto bengkel contoh adalah ilustrasi.

---

<div align="center">

Dibuat untuk **SEVENT X 2026** · Kategori Website

</div>
