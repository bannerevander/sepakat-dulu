# Database Sepakat Dulu

## Urutan penerapan

1. Terapkan [0001_workspace_dan_produksi.sql](migrations/0001_workspace_dan_produksi.sql) untuk identitas, workspace, dan kalender produksi.
2. Terapkan [0002_pesanan_dan_pencarian.sql](migrations/0002_pesanan_dan_pencarian.sql) untuk pesanan, reservasi, profil publik, dan permintaan masuk.
3. Terapkan [0003_data_acuan.sql](migrations/0003_data_acuan.sql) untuk profil `ID`, `konveksi-v1`, dan `percetakan-v1`.
4. Terapkan [0004_batas_laju.sql](migrations/0004_batas_laju.sql) untuk kuota pencarian dan permintaan masuk. Lanjutkan dengan migrasi bernomor berikutnya sesuai urutan.
5. Jalankan [demo.sql](seed/demo.sql) di instalasi yang membutuhkan data simulasi. Seed memakai enam ID workspace tetap dan mempertahankan baris yang sudah ada saat dijalankan ulang.

Gunakan PostgreSQL 17. Di Supabase, `auth.users` dan peran `anon`, `authenticated`, serta `service_role` sudah tersedia. Penerapan ke Supabase mengikuti review Claude, pencatatan migrasi, dan pemeriksaan advisor keamanan sesuai AGENTS.md §8.

## Tabel

| Area | Tabel |
| --- | --- |
| Workspace dan akses | `workspaces`, `kunci_workspace`, `pengguna`, `keanggotaan` |
| Data acuan | `profil_yurisdiksi`, `template_sektor` |
| Produksi | `tahap`, `kapasitas_harian`, `kebijakan_lembur`, `pengaturan_gangguan`, `lapor_harian` |
| Pesanan dan janji | `pesanan`, `penawaran`, `opsi_penawaran`, `tautan_pembeli`, `respons_pembeli`, `kesepakatan`, `alokasi`, `pengecualian_lembur`, `realisasi_tenggat` |
| Mitra | `kemitraan`, `kuota_limpahan` |
| Pencarian | `profil_publik`, `permintaan_masuk` |
| Batas laju | `batas_laju` |
| Transaksi | `kunci_idempoten`, `log_audit` |

Tabel di skema `public` memakai RLS tanpa policy. Hak tabel untuk `PUBLIC`, `anon`, dan `authenticated` dicabut. `service_role` memiliki akses server, dengan akses baca untuk data acuan dan akses baca-tambah untuk audit. Server memeriksa otorisasi dan membentuk proyeksi publik sebelum mengembalikan hasil ke browser. `pengguna.id` merujuk langsung ke `auth.users.id`.

Profil `ID` mengunci batas 4 jam per hari dan 18 jam per minggu. CHECK menolak kebijakan yang melampaui batas tersebut, termasuk ketika kebijakan dinonaktifkan. Transaksi konfirmasi tetap menghitung saldo harian dan mingguan dari kesepakatan aktif, memeriksa hari kerja dan persetujuan, serta mengambil kunci baris `workspaces` sesuai requirement §10.3. Pengujian ini memeriksa skema dan seed. Pengujian konfirmasi paralel dikerjakan bersama jalur transaksi server.

Seed menyimpan kapasitas normal Konveksi Medan-A dengan memperhitungkan dua alokasi lama. Kapasitas **bebas** untuk K-DEMO dan pencarian sama dengan fixture aplikasi. Pengesahan simulasi ditandai dengan `disahkan_pada` dan seed tidak membuat akun Auth. Riwayat sintetis mengisi statistik ketepatan tenggat dari realisasi. Templat dengan kode `*-demo-*` menyimpan variasi batch dan tahap khusus pencarian demo.

## Verifikasi lokal

Jalankan `pnpm test:db` dari root repo dengan `TEST_DATABASE_URL` disetel di lingkungan shell ke database uji **kosong** di PostgreSQL 17 lokal. Gunakan database baru untuk setiap putaran. Runner hanya menerima host loopback dan menyiapkan tiruan Auth beserta peran lokal, menerapkan seluruh migrasi bernomor secara berurutan, lalu memuat seed. Koneksi uji memerlukan hak membuat peran bila peran Supabase belum ada.

### Verifikasi historis seed 0001–0003

Untuk menjalankan skrip verifikasi T-DB-01 secara manual, gunakan database kosong terpisah. Siapkan tiruan minimal tabel Auth dan peran Supabase berikut.

```sql
create schema auth;
create table auth.users (id uuid primary key);
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
```

Jalankan dari root repo. `psql` memakai pengaturan koneksi standar PostgreSQL yang mengarah ke database uji.

```sh
psql -X -v ON_ERROR_STOP=1 \
  -f db/migrations/0001_workspace_dan_produksi.sql \
  -f db/migrations/0002_pesanan_dan_pencarian.sql \
  -f db/migrations/0003_data_acuan.sql \
  -f db/seed/demo.sql \
  -f db/seed/demo.sql \
  -f db/seed/verifikasi.sql
```

[Verifikasi SQL](seed/verifikasi.sql) memeriksa RLS, hak akses, kapasitas dan angka demo, serta penolakan data di luar constraint. Perubahan data dari pengujian dibatalkan dalam transaksi.

## Konfigurasi web

Setel `RATE_LIMIT_SECRET` ke nilai acak minimal 32 byte di lingkungan server. Semua instans memakai nilai yang sama. Tabel `batas_laju` menyimpan HMAC kunci kuota dan slot bergulir. Saat kuota diakses, server membersihkan hingga 100 baris kedaluwarsa per transaksi. Mengganti rahasia memutus akses cookie Kotak Masuk yang masih aktif dan memulai kuota baru.

`GET /api/kotak-masuk?workspace=demo` menampilkan empat pesanan simulasi dari workspace seed Konveksi Medan-A dan permintaan baru yang dapat diakses lewat cookie bertanda tangan. Cookie berlaku paling lama 24 jam dan memuat hingga 10 permintaan. Respons tidak memuat kontak WhatsApp.
