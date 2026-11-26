// HANYA untuk kode server (server action / server component). Berisi kapasitas bengkel:
// jangan diimpor dari komponen "use client" (H-06, requirement §7.5a FR-CARI-02).
import { cariJalanAman, validasiInputMesin, type InputMesin, type KebijakanLembur, type Tahap } from "@sepakat/engine";
import { HARI_CARI, KOTA, PRODUK, type Kota, type Produk } from "./umum";

export interface ProfilPublik {
  slug: string;
  nama: string;
  kota: Kota;
  sektor: "konveksi" | "percetakan";
  produk: Produk[];
  minimum: number;
  deskripsi: string;
  /** [tenggat ditepati, tenggat jatuh tempo]; null = belum cukup data (< 5). */
  ditepati: [number, number] | null;
}

interface Bengkel extends ProfilPublik {
  tahap: Tahap[];
  bebas: number[][];
  batch: number;
  delta: Record<string, number>;
  lembur: KebijakanLembur | null;
  aturan: InputMesin["aturanSerah"];
}

const sama = (n: number) => HARI_CARI.map(() => n);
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
// shortcut: daftar tetap di kode; dibaca dari profil_publik + kapasitas_harian (sah) setelah DB siap.
const BENGKEL: Bengkel[] = [
  {
    slug: "konveksi-medan-a", nama: "Konveksi Medan-A", kota: "Medan", sektor: "konveksi", produk: ["tas", "kaos"], minimum: 100,
    deskripsi: "Tas kanvas dan kaos untuk acara, 12 penjahit.", ditepati: [11, 12],
    tahap: KONVEKSI, bebas: [sama(300), [120, 140, 140, 120, 160, 140, 140, 140, 140, 140], sama(300)],
    batch: 20, delta: { jahit: 40 }, lembur: lembur("jahit", 20), aturan: "bertahap",
  },
  {
    slug: "konveksi-binjai-b", nama: "Konveksi Binjai-B", kota: "Binjai", sektor: "konveksi", produk: ["tas", "seragam"], minimum: 200,
    deskripsi: "Seragam sekolah dan kantor, tas seminar.", ditepati: [18, 19],
    tahap: KONVEKSI, bebas: [sama(400), sama(200), sama(400)],
    batch: 20, delta: { jahit: 50 }, lembur: null, aturan: "bertahap",
  },
  {
    slug: "sablon-deli-jaya", nama: "Sablon Deli Jaya", kota: "Deli Serdang", sektor: "konveksi", produk: ["kaos"], minimum: 50,
    deskripsi: "Kaos sablon untuk komunitas dan acara.", ditepati: null,
    tahap: KONVEKSI, bebas: [sama(500), sama(250), sama(500)],
    batch: 50, delta: { jahit: 60 }, lembur: lembur("jahit", 30), aturan: "bertahap",
  },
  {
    slug: "seragam-tembung", nama: "Seragam Tembung", kota: "Medan", sektor: "konveksi", produk: ["seragam", "kaos"], minimum: 20,
    deskripsi: "Usaha kecil, 4 penjahit, rapi untuk pesanan sedikit.", ditepati: [7, 8],
    tahap: KONVEKSI, bebas: [sama(120), sama(80), sama(120)],
    batch: 10, delta: { jahit: 20 }, lembur: lembur("jahit", 10), aturan: "bertahap",
  },
  {
    slug: "percetakan-medan-c", nama: "Percetakan Medan-C", kota: "Medan", sektor: "percetakan", produk: ["buku", "kemasan"], minimum: 500,
    deskripsi: "Buku acara, katalog, dan kotak kemasan.", ditepati: [23, 24],
    tahap: CETAK, bebas: [sama(3000), sama(3000), sama(2000)],
    batch: 100, delta: { cetak: 500 }, lembur: null, aturan: "wajib_lengkap",
  },
  {
    slug: "kemasan-amplas", nama: "Kemasan Amplas", kota: "Medan", sektor: "percetakan", produk: ["kemasan"], minimum: 300,
    deskripsi: "Kotak kemasan makanan dan oleh-oleh.", ditepati: null,
    tahap: CETAK, bebas: [sama(1200), sama(1200), sama(1000)],
    batch: 100, delta: { cetak: 300 }, lembur: lembur("cetak", 150), aturan: "wajib_lengkap",
  },
];

const publik = ({ slug, nama, kota, sektor, produk, minimum, deskripsi, ditepati }: Bengkel): ProfilPublik => ({ slug, nama, kota, sektor, produk, minimum, deskripsi, ditepati });

export const daftarSlug = () => BENGKEL.map((b) => b.slug);
export const profil = (slug: string) => {
  const b = BENGKEL.find((x) => x.slug === slug);
  return b ? publik(b) : null;
};

export interface Kebutuhan { produk: Produk; jumlah: number; kota: Kota | ""; hari: number }
export type Galat = "PRODUK" | "JUMLAH" | "KOTA" | "TANGGAL";

/** Validasi di batas kepercayaan: input datang dari browser pencari. */
export function periksaKebutuhan(x: unknown): { ok: true; nilai: Kebutuhan } | { ok: false; galat: Galat[] } {
  const r = (x ?? {}) as Record<string, unknown>;
  const galat: Galat[] = [];
  const produk = r.produk as Produk;
  const jumlah = Number(r.jumlah);
  const kota = (r.kota ?? "") as Kota | "";
  const hari = Number(r.hari);
  if (!PRODUK.includes(produk)) galat.push("PRODUK");
  if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 20_000) galat.push("JUMLAH");
  if (kota !== "" && !KOTA.includes(kota)) galat.push("KOTA");
  if (!Number.isInteger(hari) || hari < 2 || hari >= HARI_CARI.length) galat.push("TANGGAL");
  return galat.length ? { ok: false, galat } : { ok: true, nilai: { produk, jumlah, kota, hari } };
}

// Hari ini (demo) Jumat 27 Nov; desain dianggap disetujui Senin sehingga produksi mulai Selasa (indeks 1), sama dengan K-DEMO.
export function inputUntuk(b: Bengkel, k: Kebutuhan): InputMesin {
  return {
    hariIni: "2026-11-27",
    hari: HARI_CARI,
    tahap: b.tahap,
    bebas: b.bebas,
    sisaSerah: k.jumlah,
    stokJadi: 0,
    mulaiProduksi: 1,
    tenggat: [{ hari: k.hari, batas: "setelah_produksi", jumlah: k.jumlah }],
    aturanSerah: b.aturan,
    kelipatanBatch: b.batch,
    minimumWajib: k.jumlah,
    delta: b.delta,
    gamma: 1,
    // Tuas yang masuk akal tanpa mengubah jumlah atau tanggal pembeli: L2 (syarat mulai maju) dan L4 (lembur dalam pagar).
    tuasDiizinkan: [{ kode: "L2" }, ...(b.lembur ? [{ kode: "L4" as const, kebijakan: [b.lembur] }] : [])],
  };
}

export type Kelompok = "sanggup" | "penyesuaian";
export interface HasilCari { sanggup: ProfilPublik[]; penyesuaian: ProfilPublik[]; diuji: number }

/** FR-CARI-02: hanya kelompok + profil publik yang keluar dari server. */
export function cari(k: Kebutuhan): HasilCari {
  const hasil: HasilCari = { sanggup: [], penyesuaian: [], diuji: 0 };
  // shortcut: urut nama; ganti urutan acak harian yang sama untuk semua pencari saat data nyata masuk.
  const cocok = BENGKEL.filter((b) => b.produk.includes(k.produk) && (k.kota === "" || b.kota === k.kota)).sort((a, b) => a.nama.localeCompare(b.nama));
  for (const b of cocok) {
    const kelompok = kelompokUntuk(b, k);
    hasil.diuji++;
    if (kelompok) hasil[kelompok].push(publik(b));
  }
  return hasil;
}

export function kelompokUntuk(b: Bengkel, k: Kebutuhan): Kelompok | null {
  const input = inputUntuk(b, k);
  if (!validasiInputMesin(input).valid) return null;
  const r = cariJalanAman(input);
  if (r.statusAsli === "aman") return "sanggup";
  return r.status === "aman" && r.opsi.length > 0 ? "penyesuaian" : null;
}

export const bengkelUntukUji = (slug: string) => BENGKEL.find((b) => b.slug === slug)!;
