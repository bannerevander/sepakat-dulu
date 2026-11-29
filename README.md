# Sepakat Dulu

**Uji dulu, baru sepakat.** Web app untuk UMKM produksi berbasis pesanan (konveksi, percetakan, mebel, fabrikasi kecil, bakery pesanan) dan pembeli yang memesan ke mereka.

Situs: https://sepakat-dulu.vercel.app

Sepakat Dulu menjalankan siklus **Uji → Cari → Kunci → Belajar** sebelum dan sesudah sebuah janji produksi diberikan:

| Langkah | Fitur | Isi |
|---|---|---|
| Uji | Uji Hari Apes | Menguji apakah janji tetap terpenuhi walau satu tahap kehilangan kapasitas selama satu hari. |
| Cari | Jalan Aman | Mencari perubahan terkecil yang aman (geser jumlah, majukan syarat, mundurkan tenggat, bagi ke mitra, lembur terbatas); setiap perubahan punya pihak yang bertindak. |
| Kunci | Kunci Janji + Bukti Sepakat | Mengunci kapasitas tanpa menggeser pesanan lain dan menerbitkan kuitansi bertanda tangan yang ketahuan kalau diubah (cek publik + QR). |
| Belajar | Lapor Harian + Peringatan Dini | Hasil harian menyarankan besar hari apes yang lebih tepat, dan janji aktif yang terancam langsung muncul di Kotak Masuk. |

Sub-tema: **SDG 8 — pekerjaan layak**. Lembur tidak dilarang, tetapi dibuat terlihat, dibatasi (PP 35/2021: maks. 4 jam/hari, 18 jam/minggu), dan disetujui UMKM serta pekerja sebelum dijanjikan.

## Peran

- **UMKM**: Kotak Masuk, Catat pesanan, Kapasitas, Lapor harian, Dasbor kerja layak, Papan permintaan, Mitra, Chat, Pengaturan (produksi, profil publik, akun & data).
- **Pembeli**: cari bengkel (nama, produk, kategori, 80 kota di 38 provinsi), cek siapa yang sanggup sebuah tenggat, minta penawaran, chat dengan penjual, jawab penawaran, lihat Bukti Sepakat.

## Struktur

```
apps/web/          Next.js (App Router) — halaman, komponen, server (rute API), kamus teks (i18n/id.json)
packages/engine/   Mesin hitung murni dan deterministik (tanpa I/O, tanpa AI)
db/migrations/     Skema PostgreSQL (Supabase), RLS aktif di semua tabel
db/seed/           Data contoh bengkel [Data simulasi]
e2e/               Uji Playwright (dua konteks browser: UMKM + pembeli)
.github/workflows/ CI (typecheck, lint, test, build) + keep-alive basis data
```

## Menjalankan lokal

Butuh Node 24 dan pnpm 12, serta PostgreSQL 17 untuk `DATABASE_URL` (lihat `.env.example`).

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm test:db    # butuh TEST_DATABASE_URL ke database uji kosong
pnpm test:e2e   # butuh server dev berjalan
```

## Catatan

- Bengkel contoh, foto, dan alamatnya adalah **data simulasi**; foto bengkel contoh adalah ilustrasi.
- Keputusan janji tidak memakai AI: mesin menguji skenario hari apes yang disahkan UMKM.
- Data pribadi pekerja tidak disimpan (lembur dicatat agregat per tahap per hari). Pengguna bisa mengunduh dan menghapus datanya sendiri (UU 27/2022).

Dibuat untuk SEVENT X 2026 · Kategori Website.
