"use server";

import { cari, periksaKebutuhan, profil, type Galat, type HasilCari } from "@/lib/cari/bengkel";

// shortcut: belum ada batas laju (FR-CARI-02: 20 pencarian/10 menit per IP) dan permintaan belum disimpan;
// keduanya dipindah ke POST /api/cari dan /api/bengkel/:slug/permintaan (jalur B) saat DB siap.

export async function cariBengkel(masukan: unknown): Promise<{ ok: true; hasil: HasilCari } | { ok: false; galat: Galat[] }> {
  const k = periksaKebutuhan(masukan);
  return k.ok ? { ok: true, hasil: cari(k.nilai) } : k;
}

export type GalatMinta = Galat | "LABEL" | "KONTAK" | "CATATAN";

const NOMOR_WA = /^(\+62|62|0)8\d{7,12}$/;

export async function kirimPermintaan(slug: string, masukan: unknown): Promise<{ ok: true } | { ok: false; galat: GalatMinta[] }> {
  const b = profil(slug);
  const r = (masukan ?? {}) as Record<string, unknown>;
  // Isian jebakan tersembunyi: manusia tidak mengisinya. Jawab "ok" supaya bot tidak belajar.
  if (typeof r.situs === "string" && r.situs !== "") return { ok: true };
  const k = periksaKebutuhan({ ...r, kota: "" });
  const galat: GalatMinta[] = k.ok ? [] : [...k.galat];
  if (!b || (k.ok && !b.produk.includes(k.nilai.produk))) galat.push("PRODUK");
  const label = typeof r.label === "string" ? r.label.trim() : "";
  if (label.length < 1 || label.length > 60) galat.push("LABEL");
  const kontak = typeof r.kontak === "string" ? r.kontak.replace(/[\s-]/g, "") : "";
  if (!NOMOR_WA.test(kontak)) galat.push("KONTAK");
  const catatan = typeof r.catatan === "string" ? r.catatan : "";
  if (catatan.length > 280) galat.push("CATATAN");
  return galat.length ? { ok: false, galat: [...new Set(galat)] } : { ok: true };
}
