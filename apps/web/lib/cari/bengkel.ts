import "server-only";
import { createHash } from "node:crypto";
import type { Kebutuhan } from "@/server/cari/validasi";
import { cariJalanAman, validasiInputMesin, type InputMesin, type JenisHari, type KebijakanLembur, type Tahap } from "@sepakat/engine";
import { hariCari, hariIniWib, type Produk } from "./umum";

export interface ProfilPublik {
  slug: string;
  nama: string;
  kota: string;
  sektor: "konveksi" | "percetakan";
  produk: Produk[];
  minimum: number;
  deskripsi: string;
  /** Bengkel contoh (seed) [Data simulasi]: tampil berlabel, tidak menerima permintaan (D-18). */
  contoh: boolean;
  /** Versi foto usaha (D-20) untuk URL /api/foto/[slug]?v=…; null = pakai ilustrasi sektor. */
  foto: number | null;
  /** [tenggat ditepati, tenggat jatuh tempo]; null = belum cukup data (< 5). */
  ditepati: [number, number] | null;
}

export interface Bengkel extends ProfilPublik {
  tahap: Tahap[];
  bebas: InputMesin["bebas"];
  jenisHari?: JenisHari[];
  batch: number;
  delta: Record<string, number>;
  lembur: KebijakanLembur[];
  aturan: InputMesin["aturanSerah"];
}

const publik = ({ slug, nama, kota, sektor, produk, minimum, deskripsi, contoh, foto, ditepati }: Bengkel): ProfilPublik => ({
  slug, nama, kota, sektor, produk, minimum, deskripsi, contoh, foto,
  ditepati: ditepati && ditepati[1] >= 5 ? ditepati : null,
});

export { periksaKebutuhan, type Kebutuhan, type Galat } from "@/server/cari/validasi";

// Hari pertama (indeks 0) = hari kerja berikutnya untuk menyiapkan bahan; produksi mulai indeks 1.
export function inputUntuk(b: Bengkel, k: Kebutuhan, hariIni = hariIniWib()): InputMesin {
  return {
    hariIni,
    hari: hariCari(hariIni),
    tahap: b.tahap,
    bebas: b.bebas,
    jenisHari: b.jenisHari,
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
    tuasDiizinkan: [{ kode: "L2" }, ...(b.lembur.length ? [{ kode: "L4" as const, kebijakan: b.lembur }] : [])],
  };
}

export type Kelompok = "sanggup" | "penyesuaian";
export interface HasilCari { sanggup: ProfilPublik[]; penyesuaian: ProfilPublik[]; diuji: number }

/** FR-CARI-02: hanya kelompok + profil publik yang keluar dari server. */
export function cari(k: Kebutuhan, bengkel: Bengkel[], sekarang = new Date()): HasilCari {
  const hasil: HasilCari = { sanggup: [], penyesuaian: [], diuji: 0 };
  const tanggal = sekarang.toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
  const cocok = bengkel.filter((b) => b.produk.includes(k.produk) && (k.kota === "" || b.kota === k.kota))
    .map((b) => ({ b, urutan: createHash("sha256").update(tanggal + "/" + b.slug).digest("hex") }))
    .sort((a, b) => a.urutan.localeCompare(b.urutan));
  for (const { b } of cocok) {
    if (k.jumlah < b.minimum) continue;
    const kelompok = kelompokUntuk(b, k, tanggal);
    hasil.diuji++;
    if (kelompok) hasil[kelompok].push(publik(b));
  }
  // Bengkel nyata di atas bengkel contoh (D-18); urutan acak harian tetap di dalam masing-masing.
  for (const k of ["sanggup", "penyesuaian"] as const) hasil[k].sort((a, b) => Number(a.contoh) - Number(b.contoh));
  return hasil;
}

export function kelompokUntuk(b: Bengkel, k: Kebutuhan, hariIni = hariIniWib()): Kelompok | null {
  const input = inputUntuk(b, k, hariIni);
  if (!validasiInputMesin(input).valid) return null;
  const r = cariJalanAman(input);
  if (r.statusAsli === "aman") return "sanggup";
  return r.status === "aman" && r.opsi.length > 0 ? "penyesuaian" : null;
}
