import "server-only";
import { createHash } from "node:crypto";
import type { Kebutuhan } from "@/server/cari/validasi";
import { cariJalanAman, validasiInputMesin, type InputMesin, type JenisHari, type KebijakanLembur, type Tahap } from "@sepakat/engine";
import { HARI_CARI, type Produk } from "./umum";

export interface ProfilPublik {
  slug: string;
  nama: string;
  kota: string;
  sektor: "konveksi" | "percetakan";
  produk: Produk[];
  minimum: number;
  deskripsi: string;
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

const publik = ({ slug, nama, kota, sektor, produk, minimum, deskripsi, ditepati }: Bengkel): ProfilPublik => ({
  slug, nama, kota, sektor, produk, minimum, deskripsi,
  ditepati: ditepati && ditepati[1] >= 5 ? ditepati : null,
});

export { periksaKebutuhan, type Kebutuhan, type Galat } from "@/server/cari/validasi";

// Hari ini (demo) Jumat 27 Nov; desain dianggap disetujui Senin sehingga produksi mulai Selasa (indeks 1), sama dengan K-DEMO.
export function inputUntuk(b: Bengkel, k: Kebutuhan): InputMesin {
  return {
    hariIni: "2026-11-27",
    hari: HARI_CARI,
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
