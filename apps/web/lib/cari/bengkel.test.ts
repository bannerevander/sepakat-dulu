import { describe, expect, it, vi } from "vitest";
import { ujiJanji } from "@sepakat/engine";
import { cari, inputUntuk, kelompokUntuk, periksaKebutuhan } from "./bengkel";
import { BENGKEL_UJI, bengkelUntukUji } from "@/server/cari/fixture-bengkel";
import { kirimPermintaan } from "@/app/cari/aksi";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
// D-26: minta penawaran wajib akun pembeli; di uji unit dianggap sudah masuk sebagai pembeli.
vi.mock("@/server/akun/sesi", () => ({
  COOKIE_AKUN: "uji",
  akunDariCookie: () => "pembeli-uji",
  periksaPembeli: async (akun: string) => ({ ok: true, akun }),
}));
vi.mock("@/server/cari/batas-laju", async (impor) => {
  const asli = await impor<typeof import("@/server/cari/batas-laju")>();
  return { ...asli, LajuDb: asli.LajuMemori };
});
vi.mock("@/server/data/profil-publik", () => ({
  profil: async (slug: string) => BENGKEL_UJI.find((b) => b.slug === slug) ?? null,
}));
vi.mock("@/server/data/permintaan-masuk", () => ({
  simpanPermintaan: async () => ({ id: "uji", demo: false }),
}));

describe("Cari bengkel yang sanggup (FR-CARI-02)", () => {
  it("respons hanya berisi profil publik, tanpa angka kapasitas (H-06)", () => {
    const h = cari({ produk: "tas", jumlah: 400, kota: "", hari: 3 }, BENGKEL_UJI);
    const teks = JSON.stringify(h);
    for (const terlarang of ["bebas", "tahap", "delta", "lembur", "siap", "kapasitas"]) expect(teks).not.toContain(terlarang);
  });

  it("'Sanggup' sama dengan ujiJanji pemasok untuk permintaan yang sama", () => {
    const b = bengkelUntukUji("konveksi-medan-a");
    for (const jumlah of [200, 360, 400, 600]) {
      const k = { produk: "tas" as const, jumlah, kota: "" as const, hari: 3 };
      const aman = ujiJanji(inputUntuk(b, k)).status === "aman";
      expect(kelompokUntuk(b, k) === "sanggup").toBe(aman);
    }
  });

  it("400 tas Kamis: Medan-A rawan (360 kalau apes) jadi tidak 'Sanggup', Binjai-B sanggup", () => {
    const h = cari({ produk: "tas", jumlah: 400, kota: "", hari: 3 }, BENGKEL_UJI);
    expect(h.sanggup.map((x) => x.slug)).toContain("konveksi-binjai-b");
    expect(h.sanggup.map((x) => x.slug)).not.toContain("konveksi-medan-a");
    expect(h.penyesuaian.map((x) => x.slug)).toContain("konveksi-medan-a");
  });

  it("menolak masukan nakal", () => {
    expect(periksaKebutuhan({ produk: "narkoba", jumlah: -5, kota: "Atlantis", hari: 99 })).toEqual({ ok: false, galat: ["PRODUK", "JUMLAH", "KOTA", "TANGGAL"] });
    expect(periksaKebutuhan({ produk: "tas", jumlah: 1.5, hari: 3 }).ok).toBe(false);
  });
});

describe("Minta penawaran (FR-CARI-03)", () => {
  const sah = { produk: "tas", jumlah: 300, hari: 4, label: "Panitia", kontak: "0812-3456-7890", catatan: "" };
  it("menerima permintaan sah", async () => {
    expect(await kirimPermintaan("konveksi-medan-a", sah)).toEqual({ ok: true });
  });
  it("menolak produk yang tidak dibuat bengkel, nomor salah, catatan panjang", async () => {
    const r = await kirimPermintaan("konveksi-medan-a", { ...sah, produk: "buku", kontak: "12345", catatan: "x".repeat(281) });
    expect(r).toEqual({ ok: false, galat: ["PRODUK", "KONTAK", "CATATAN"] });
  });
  it("bengkel tak dikenal ditolak", async () => {
    expect((await kirimPermintaan("tidak-ada", sah)).ok).toBe(false);
  });
});
