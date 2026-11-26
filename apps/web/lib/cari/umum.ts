import id from "@/i18n/id.json";

// Konstanta publik pencarian (aman dipakai di browser: tanpa kapasitas).
export const PRODUK = ["tas", "kaos", "seragam", "buku", "kemasan"] as const;
export type Produk = (typeof PRODUK)[number];
export const KOTA = ["Medan", "Binjai", "Deli Serdang"] as const;
export type Kota = (typeof KOTA)[number];

// 10 hari kerja mulai Senin 30 Nov 2026 [Data simulasi]. Pencari memilih indeks 2..9 (Rabu 2 Des s.d. Jumat 11 Des).
export const HARI_CARI = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"];
export const HARI_PILIHAN = HARI_CARI.map((_, i) => i).slice(2);

/** [ditepati, jatuh tempo] → "92% dari 12 tenggat"; null bila data < 5 tenggat (FR-CARI-01). */
export const teksDitepati = (d: [number, number] | null) =>
  d ? id.app.cari.ditepatiIsi.replace("{p}", String(Math.round((d[0] / d[1]) * 100))).replace("{n}", String(d[1])) : id.app.cari.belumData;
