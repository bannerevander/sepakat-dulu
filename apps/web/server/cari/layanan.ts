import "server-only";
import { setTimeout as tunda } from "node:timers/promises";
import { cari } from "@/lib/cari/bengkel";
import { bacaBengkel } from "@/server/data/pencarian-bengkel";
import { PRODUK } from "@/lib/cari/umum";
import { bersihkanKontakLama, simpanPermintaanTerbuka } from "@/server/data/papan";
import { simpanPermintaan } from "@/server/data/permintaan-masuk";
import { profil } from "@/server/data/profil-publik";
import type { PenyimpanLaju } from "./batas-laju";
import { periksaKebutuhan, periksaPermintaan, slugPublik } from "./validasi";

const SEPULUH_MENIT = 10 * 60_000;
const SEHARI = 24 * 60 * 60_000;
// Review Claude: 5 terlalu ketat untuk juri yang mencoba beberapa jumlah; 10 tetap jauh dari ~15 langkah pencarian biner kapasitas.
const VARIASI_JUMLAH = 10;

// Kode terpisah agar UI yang sudah memakai kamus "umum" tetap menampilkan galat.
function terlaluSering(): { ok: false; kode: "TERLALU_SERING"; galat: ["umum"] } {
  return { ok: false, kode: "TERLALU_SERING", galat: ["umum"] };
}

export async function cariTerbatas(laju: PenyimpanLaju, ip: string, masukan: unknown) {
  if (!await laju.ambil("cari/" + ip, 20, SEPULUH_MENIT)) return terlaluSering();
  const k = periksaKebutuhan(masukan);
  if (!k.ok) return k;
  const { produk, jumlah, hari } = k.nilai;
  // Kota tidak membedakan kuota karena profil yang sama bisa muncul di semua kota.
  if (!await laju.ambil(["variasi", ip, produk, hari].join("/"), VARIASI_JUMLAH, SEHARI, jumlah)) return terlaluSering();
  const mulai = performance.now();
  const hasil = cari(k.nilai, await bacaBengkel(k.nilai));
  // Samarkan beda waktu jalur mesin yang singkat, termasuk hasil kosong.
  const sisa = 100 - (performance.now() - mulai);
  if (sisa > 0) await tunda(Math.ceil(sisa));
  return { ok: true, hasil } as const;
}

export async function mintaTerbatas(
  laju: PenyimpanLaju, ip: string, slug: unknown, masukan: unknown, akunPembeli: string | null = null,
) {
  if (!await laju.ambil("minta/" + ip, 20, SEPULUH_MENIT)) return terlaluSering();
  const s = slugPublik.safeParse(slug);
  const b = s.success ? await profil(s.data) : null;
  // Bengkel contoh tidak menerima permintaan (D-18); tolak sebelum kuota kontak pembeli terpakai.
  if (b?.contoh) return { ok: false, galat: ["PRODUK"] } as const;
  const r = periksaPermintaan(masukan, b);
  if (r.jenis === "galat") return { ok: false, galat: r.galat } as const;
  if (r.jenis === "jebakan") return { ok: true } as const;
  if (!s.success) return { ok: false, galat: ["PRODUK"] } as const;
  if (!await laju.ambil("kontak/" + r.nilai.kontak, 5, SEHARI)) return terlaluSering();
  const baris = await simpanPermintaan(s.data, r.nilai, akunPembeli);
  if (!baris) return { ok: false, galat: ["PRODUK"] } as const;
  await bersihkanKontakLama().catch(() => {});
  return { ok: true } as const;
}

// D-20: papan permintaan terbuka. Batas laju per IP dan per nomor WA sama dengan Minta penawaran.
export async function pasangTerbatas(laju: PenyimpanLaju, ip: string, masukan: unknown, akunPembeli: string | null = null) {
  if (!await laju.ambil("papan/" + ip, 10, SEPULUH_MENIT)) return terlaluSering();
  const r = periksaPermintaan(masukan, { produk: [...PRODUK], minimum: 0 });
  if (r.jenis === "galat") return { ok: false, galat: r.galat } as const;
  if (r.jenis === "jebakan") return { ok: true } as const;
  if (!await laju.ambil("kontak/" + r.nilai.kontak, 5, SEHARI)) return terlaluSering();
  await simpanPermintaanTerbuka(r.nilai, akunPembeli);
  await bersihkanKontakLama().catch(() => {});
  return { ok: true } as const;
}
