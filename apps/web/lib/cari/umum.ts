import id from "@/i18n/id.json";

// Konstanta publik pencarian (aman dipakai di browser: tanpa kapasitas).
export const PRODUK = ["tas", "kaos", "seragam", "buku", "kemasan"] as const;
export type Produk = (typeof PRODUK)[number];
export const KOTA = ["Medan", "Binjai", "Deli Serdang"] as const;
export type Kota = (typeof KOTA)[number];

/** Tanggal hari ini di WIB (YYYY-MM-DD). Pencarian dan halaman pemasok memakai jam sungguhan (D-18). */
export const hariIniWib = (sekarang = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(sekarang);

/** 10 hari kerja (Senin–Jumat) mulai hari kerja setelah `hariIni`. Pencari memilih indeks 2..9. */
export function hariCari(hariIni = hariIniWib()): string[] {
  const hasil: string[] = [];
  const d = new Date(hariIni + "T00:00:00Z");
  while (hasil.length < 10) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) hasil.push(d.toISOString().slice(0, 10));
  }
  return hasil;
}
export const HARI_PILIHAN = [2, 3, 4, 5, 6, 7, 8, 9];

/** [ditepati, jatuh tempo] → "92% dari 12 tenggat"; null bila data < 5 tenggat (FR-CARI-01). */
export const teksDitepati = (d: [number, number] | null) =>
  d ? id.app.cari.ditepatiIsi.replace("{p}", String(Math.round((d[0] / d[1]) * 100))).replace("{n}", String(d[1])) : id.app.cari.belumData;
