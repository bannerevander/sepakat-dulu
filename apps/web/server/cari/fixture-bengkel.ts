import type { KebijakanLembur, Tahap } from "@sepakat/engine";
import type { Bengkel } from "@/lib/cari/bengkel";

const sama = (n: number) => Array.from({ length: 10 }, () => n);
const KONVEKSI: Tahap[] = [
  { kunci: "potong", nama: "Potong", lagHari: 0 },
  { kunci: "jahit", nama: "Jahit", lagHari: 0 },
  { kunci: "qc", nama: "QC", lagHari: 0 },
];
const CETAK: Tahap[] = [
  { kunci: "cetak", nama: "Cetak", lagHari: 0 },
  { kunci: "kering", nama: "Kering", lagHari: 1 },
  { kunci: "potong", nama: "Potong lipat", lagHari: 0 },
];
const lembur = (kunciTahap: string, unitPerJam: number): KebijakanLembur => ({
  kunciTahap,
  unitPerJam,
  jamPerHari: 2,
  jamPerMinggu: 10,
  sisaJamHari: sama(2),
  sisaJamMinggu: sama(10),
  tarifJamPertama: 75_000,
  tarifJamBerikutnya: 75_000,
});

// [Data simulasi] — nama samaran. Kapasitas = kapasitas bebas yang sudah disahkan kepala produksi.
export const BENGKEL_UJI: Bengkel[] = [
  {
    slug: "konveksi-medan-a", nama: "Konveksi Medan-A", kota: "Medan", sektor: "konveksi", produk: ["tas", "kaos"], minimum: 100,
    deskripsi: "Tas kanvas dan kaos untuk acara, 12 penjahit.", contoh: false, foto: null, ditepati: [11, 12],
    tahap: KONVEKSI, bebas: [sama(300), [120, 140, 140, 120, 160, 140, 140, 140, 140, 140], sama(300)],
    batch: 20, delta: { jahit: 40 }, lembur: [lembur("jahit", 20)], aturan: "bertahap",
  },
  {
    slug: "konveksi-binjai-b", nama: "Konveksi Binjai-B", kota: "Binjai", sektor: "konveksi", produk: ["tas", "seragam"], minimum: 200,
    deskripsi: "Seragam sekolah dan kantor, tas seminar.", contoh: false, foto: null, ditepati: [18, 19],
    tahap: KONVEKSI, bebas: [sama(400), sama(200), sama(400)],
    batch: 20, delta: { jahit: 50 }, lembur: [], aturan: "bertahap",
  },
  {
    slug: "sablon-deli-jaya", nama: "Sablon Deli Jaya", kota: "Deli Serdang", sektor: "konveksi", produk: ["kaos"], minimum: 50,
    deskripsi: "Kaos sablon untuk komunitas dan acara.", contoh: false, foto: null, ditepati: null,
    tahap: KONVEKSI, bebas: [sama(500), sama(250), sama(500)],
    batch: 50, delta: { jahit: 60 }, lembur: [lembur("jahit", 30)], aturan: "bertahap",
  },
  {
    slug: "seragam-tembung", nama: "Seragam Tembung", kota: "Medan", sektor: "konveksi", produk: ["seragam", "kaos"], minimum: 20,
    deskripsi: "Usaha kecil, 4 penjahit, rapi untuk pesanan sedikit.", contoh: false, foto: null, ditepati: [7, 8],
    tahap: KONVEKSI, bebas: [sama(120), sama(80), sama(120)],
    batch: 10, delta: { jahit: 20 }, lembur: [lembur("jahit", 10)], aturan: "bertahap",
  },
  {
    slug: "percetakan-medan-c", nama: "Percetakan Medan-C", kota: "Medan", sektor: "percetakan", produk: ["buku", "kemasan"], minimum: 500,
    deskripsi: "Buku acara, katalog, dan kotak kemasan.", contoh: false, foto: null, ditepati: [23, 24],
    tahap: CETAK, bebas: [sama(3000), sama(3000), sama(2000)],
    batch: 100, delta: { cetak: 500 }, lembur: [], aturan: "wajib_lengkap",
  },
  {
    slug: "kemasan-amplas", nama: "Kemasan Amplas", kota: "Medan", sektor: "percetakan", produk: ["kemasan"], minimum: 300,
    deskripsi: "Kotak kemasan makanan dan oleh-oleh.", contoh: false, foto: null, ditepati: null,
    tahap: CETAK, bebas: [sama(1200), sama(1200), sama(1000)],
    batch: 100, delta: { cetak: 300 }, lembur: [lembur("cetak", 150)], aturan: "wajib_lengkap",
  },
];

export const bengkelUntukUji = (slug: string) => BENGKEL_UJI.find((b) => b.slug === slug)!;
