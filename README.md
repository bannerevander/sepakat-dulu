# Sepakat Dulu

**Uji dulu, baru sepakat.** Web app untuk UMKM produksi berbasis pesanan (konveksi, percetakan, mebel, fabrikasi kecil, bakery pesanan).

Sepakat Dulu menjalankan siklus **Uji → Cari → Kunci → Belajar** sebelum dan sesudah sebuah janji produksi diberikan:

| Langkah | Fitur | Isi |
|---|---|---|
| Uji | Uji Hari Apes | Menguji apakah janji tetap terpenuhi walau satu tahap kehilangan kapasitas selama satu hari. |
| Cari | Jalan Aman | Mencari perubahan terkecil yang aman; setiap perubahan punya pemilik yang jelas. |
| Kunci | Kunci Janji + Bukti Sepakat | Mengunci kapasitas tanpa menggeser pesanan lain dan menerbitkan kuitansi yang ketahuan kalau diubah. |
| Belajar | Lapor Harian | Hasil nyata harian dipakai untuk menyarankan besar hari apes yang lebih tepat. |

Sub-tema: **SDG 8 — pekerjaan layak**. Lembur tidak dilarang, tetapi dibuat terlihat, dibatasi (PP 35/2021), dan disetujui sebelum dijanjikan.

## Struktur

```
apps/web/          Next.js (App Router) — halaman, komponen, kamus teks (i18n/id.json)
packages/engine/   Mesin hitung murni dan deterministik (tanpa I/O)
.github/workflows/ CI: typecheck, lint, test, build
```

## Menjalankan lokal

Butuh Node 24 dan pnpm 12.

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

## Catatan

- Angka contoh di situs adalah **data simulasi**, kecuali disebut lain.
- Keputusan janji tidak memakai AI; mesin menguji skenario hari apes yang disahkan kepala produksi.

Dibuat untuk SEVENT X 2026 · Kategori Website.
