# Basis data

PostgreSQL 17 (Supabase). Skema dibangun hanya lewat migrasi bernomor di [`migrations/`](migrations/), diterapkan berurutan dari `0001` sampai yang terbaru.

## Keamanan

- Semua tabel di skema `public` memakai **Row Level Security tanpa policy**, dan hak tabel untuk `PUBLIC`, `anon`, serta `authenticated` dicabut. Browser tidak bisa membaca atau menulis tabel apa pun secara langsung.
- Semua akses data lewat server aplikasi, yang memeriksa otorisasi di setiap aksi dan hanya mengembalikan proyeksi yang boleh dilihat.
- Kata sandi disimpan sebagai hash scrypt bergaram. Token tautan pembeli dan token atur ulang kata sandi disimpan sebagai hash.
- Batas lembur dikunci oleh CHECK di profil yurisdiksi `ID`: maksimal 4 jam per hari dan 18 jam per minggu.

## Area tabel

| Area | Tabel |
| --- | --- |
| Akun | `akun`, `akun_contoh`, `akun_bengkel`, `reset_sandi` |
| Workspace | `workspaces`, `kunci_workspace`, `pengguna`, `keanggotaan` |
| Data acuan | `profil_yurisdiksi`, `template_sektor` |
| Produksi | `tahap`, `kapasitas_harian`, `kebijakan_lembur`, `pengaturan_gangguan`, `lapor_harian` |
| Pesanan dan janji | `pesanan`, `penawaran`, `opsi_penawaran`, `tautan_pembeli`, `respons_pembeli`, `kesepakatan`, `alokasi`, `pengecualian_lembur`, `realisasi_tenggat` |
| Persetujuan lembur pekerja | `undangan_lembur`, `jawaban_lembur` |
| Mitra | `kemitraan`, `kuota_limpahan`, `tawaran_mitra` |
| Pencarian dan papan | `profil_publik`, `foto_usaha`, `permintaan_masuk`, `permintaan_terbuka`, `tanggapan_terbuka` |
| Chat | `percakapan`, `pesan`, `chat_dibaca`, `pesan_chat` |
| Operasional | `batas_laju`, `kunci_idempoten`, `log_audit` |

## Data contoh

Berkas di [`seed/`](seed/) berisi bengkel contoh berlabel **[Data simulasi]**: konveksi, percetakan, dan kemasan di Sumatra Utara dan Jawa, lengkap dengan kapasitas, riwayat, dan foto ilustrasi. Seed bisa dijalankan ulang tanpa menimpa data yang sudah ada. `verifikasi.sql` memeriksa hasil seed.

## Pengujian

`pnpm test:db` menjalankan seluruh migrasi ke database uji kosong (`TEST_DATABASE_URL`, harus PostgreSQL lokal), lalu menguji skema, otorisasi, transaksi kunci janji (termasuk konfirmasi paralel), Bukti Sepakat, chat, dan fitur akun.
