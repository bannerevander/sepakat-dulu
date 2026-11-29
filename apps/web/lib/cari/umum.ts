import id from "@/i18n/id.json";

// Konstanta publik pencarian (aman dipakai di browser: tanpa kapasitas).
export const PRODUK = ["tas", "kaos", "seragam", "buku", "kemasan"] as const;
export type Produk = (typeof PRODUK)[number];
/** Produk yang bisa dicatat per sektor workspace (QA-03): percetakan tidak memakai produk konveksi dan sebaliknya. */
export const PRODUK_SEKTOR: Record<"konveksi" | "percetakan" | "lain", readonly Produk[]> = {
  konveksi: ["tas", "kaos", "seragam"],
  percetakan: ["buku", "kemasan"],
  lain: PRODUK,
};
// Kota/kabupaten pusat UMKM produksi di seluruh Indonesia, dikelompokkan per provinsi (barat ke timur).
export const KOTA_PER_PROVINSI = {
  Aceh: ["Banda Aceh", "Lhokseumawe"],
  "Sumatera Utara": ["Medan", "Binjai", "Deli Serdang", "Pematangsiantar", "Tebing Tinggi"],
  "Sumatera Barat": ["Padang", "Bukittinggi"],
  Riau: ["Pekanbaru", "Dumai"],
  "Kepulauan Riau": ["Batam", "Tanjungpinang"],
  Jambi: ["Jambi"],
  "Sumatera Selatan": ["Palembang"],
  Bengkulu: ["Bengkulu"],
  Lampung: ["Bandar Lampung", "Metro"],
  "Bangka Belitung": ["Pangkalpinang"],
  "DKI Jakarta": ["Jakarta Pusat", "Jakarta Utara", "Jakarta Barat", "Jakarta Selatan", "Jakarta Timur"],
  Banten: ["Tangerang", "Tangerang Selatan", "Serang", "Cilegon"],
  "Jawa Barat": ["Bandung", "Bekasi", "Bogor", "Depok", "Cimahi", "Cirebon", "Tasikmalaya", "Sukabumi"],
  "Jawa Tengah": ["Semarang", "Purwokerto", "Solo", "Pekalongan", "Jepara", "Kudus", "Tegal", "Magelang", "Klaten"],
  "DI Yogyakarta": ["Yogyakarta", "Sleman", "Bantul"],
  "Jawa Timur": ["Surabaya", "Sidoarjo", "Malang", "Gresik", "Kediri", "Mojokerto", "Pasuruan", "Jember"],
  Bali: ["Denpasar", "Gianyar", "Badung"],
  "Nusa Tenggara Barat": ["Mataram"],
  "Nusa Tenggara Timur": ["Kupang"],
  "Kalimantan Barat": ["Pontianak"],
  "Kalimantan Tengah": ["Palangka Raya"],
  "Kalimantan Selatan": ["Banjarmasin", "Banjarbaru"],
  "Kalimantan Timur": ["Samarinda", "Balikpapan"],
  "Kalimantan Utara": ["Tarakan"],
  "Sulawesi Utara": ["Manado"],
  Gorontalo: ["Gorontalo"],
  "Sulawesi Tengah": ["Palu"],
  "Sulawesi Barat": ["Mamuju"],
  "Sulawesi Selatan": ["Makassar", "Parepare"],
  "Sulawesi Tenggara": ["Kendari"],
  Maluku: ["Ambon"],
  "Maluku Utara": ["Ternate"],
  Papua: ["Jayapura"],
  "Papua Barat": ["Manokwari"],
  "Papua Barat Daya": ["Sorong"],
  "Papua Selatan": ["Merauke"],
  "Papua Tengah": ["Nabire"],
  "Papua Pegunungan": ["Wamena"],
} as const;
export type Kota = (typeof KOTA_PER_PROVINSI)[keyof typeof KOTA_PER_PROVINSI][number];
export const KOTA = Object.values(KOTA_PER_PROVINSI).flat() as readonly Kota[] as readonly [Kota, ...Kota[]];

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
