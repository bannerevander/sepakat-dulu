import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { cari } from "@/lib/cari/bengkel";
import { HARI_PILIHAN, KOTA, PRODUK } from "@/lib/cari/umum";
import { periksaKebutuhan } from "./validasi";
import { cariTerbatas, mintaTerbatas, pasangTerbatas } from "./layanan";
import { identitasIp, LajuMemori } from "./batas-laju";
import { BENGKEL_UJI } from "./fixture-bengkel";

const simpanTerbuka = vi.fn(async (...args: unknown[]) => void args);
vi.mock("server-only", () => ({}));
vi.mock("@/server/data/pencarian-bengkel", () => ({ bacaBengkel: async () => BENGKEL_UJI }));
vi.mock("@/server/data/profil-publik", () => ({
  profil: async (slug: string) => {
    if (slug === "bengkel-akun-uji") return { ...BENGKEL_UJI[0], slug, contoh: false };
    if (slug === "bengkel-akun-b") return { ...BENGKEL_UJI[1], slug, contoh: false };
    // Fixture bengkel biasa; "konveksi-medan-a" diperlakukan sebagai bengkel contoh (seed) untuk uji D-18.
    const b = BENGKEL_UJI.find((x) => x.slug === slug);
    return b ? { ...b, contoh: slug === "konveksi-medan-a" } : null;
  },
}));
vi.mock("@/server/data/permintaan-masuk", () => ({
  simpanPermintaan: async () => ({ id: "uji" }),
}));
vi.mock("@/server/data/papan", () => ({
  simpanPermintaanTerbuka: (...args: unknown[]) => simpanTerbuka(...args),
  bersihkanKontakLama: async () => {},
}));

const kebutuhan = { produk: "tas", jumlah: 400, kota: "", hari: 3 } as const;
const slug = "bengkel-akun-uji";
const minta = { ...kebutuhan, label: "Panitia", kontak: "081234567890" };
const terbatas = { ok: false, kode: "TERLALU_SERING", galat: ["umum"] };

describe("Proyeksi publik dan validasi formulir", () => {
  it("setiap hasil acak persis profil publik, dengan angka hanya dari minimum dan statistik publik", () => {
    const profilAktif = BENGKEL_UJI;
    fc.assert(fc.property(fc.record({
      produk: fc.constantFrom(...PRODUK),
      kota: fc.constantFrom("", ...KOTA),
      jumlah: fc.oneof(fc.integer({ min: 1, max: 1_500 }), fc.integer({ min: 1, max: 20_000 })),
      hari: fc.constantFrom(...HARI_PILIHAN),
    }), (k) => {
      const h = cari(k, profilAktif);
      expect(Object.keys(h).sort()).toEqual(["diuji", "penyesuaian", "sanggup"]);
      const cocok = profilAktif.filter((p) => p.produk.includes(k.produk)
        && (!k.kota || k.kota === p.kota) && k.jumlah >= p.minimum);
      expect(h.diuji).toBe(cocok.length);
      for (const p of [...h.sanggup, ...h.penyesuaian]) {
        const sumber = cocok.find((b) => b.slug === p.slug)!;
        const { slug, nama, kota, sektor, produk, minimum, deskripsi, contoh, foto, ditepati } = sumber;
        expect(p).toStrictEqual({ slug, nama, kota, sektor, produk, minimum, deskripsi, contoh, foto,
          ditepati: ditepati && ditepati[1] >= 5 ? ditepati : null });
      }
    }), { numRuns: 200 });
  });

  it("menolak jumlah di bawah minimum, pada hasil dan permintaan", async () => {
    expect(cari({ ...kebutuhan, jumlah: 99 }, BENGKEL_UJI)).toEqual({ diuji: 0, sanggup: [], penyesuaian: [] });
    expect(await mintaTerbatas(new LajuMemori(), "a", slug, { ...minta, jumlah: 99 }))
      .toEqual({ ok: false, galat: ["JUMLAH"] });
  });

  it("angka harus bilangan bulat dalam batas dan tanggal harus dalam horizon", () => {
    for (const jumlah of [NaN, Infinity, 0, -1, 20_001, 10.5, true, [200], "9".repeat(100_000)]) {
      expect(periksaKebutuhan({ ...kebutuhan, jumlah })).toEqual({ ok: false, galat: ["JUMLAH"] });
    }
    for (const hari of [1, 10, "3", NaN]) {
      expect(periksaKebutuhan({ ...kebutuhan, hari })).toEqual({ ok: false, galat: ["TANGGAL"] });
    }
  });

  it("hanya memproses properti data milik objek", () => {
    const getter = vi.fn(() => { throw Error(); });
    const aksesori = Object.defineProperty({ ...kebutuhan }, "hari", { get: getter });
    for (const x of [null, [], new Date(0), Object.create(kebutuhan), aksesori,
      { ...kebutuhan, ["__proto__"]: {} }, { ...kebutuhan, constructor: {} },
      new Proxy({}, { getPrototypeOf: getter })]) {
      expect(periksaKebutuhan(x).ok).toBe(false);
    }
    expect(getter).not.toHaveBeenCalled();
    expect(periksaKebutuhan(Object.assign(Object.create(null), kebutuhan)).ok).toBe(true);
  });

  it("memeriksa ukuran sebelum normalisasi dan menolak tipe catatan salah", async () => {
    const r = await mintaTerbatas(new LajuMemori(), "a", slug, {
      ...minta, label: " ".repeat(100_000) + "a", kontak: "-".repeat(100_000) + minta.kontak, catatan: {},
    });
    expect(r).toEqual({ ok: false, galat: ["LABEL", "KONTAK", "CATATAN"] });
  });
});

describe("Batas laju bergulir", () => {
  it("alamat publik hanya dari edge Vercel, dengan kuota bersama saat identitas tidak sah", () => {
    const h = new Headers({ "x-vercel-forwarded-for": "192.0.2.1", "x-forwarded-for": "192.0.2.2" });
    expect(identitasIp(h, false)).toBe("bersama");
    expect(identitasIp(h, true)).toBe("192.0.2.1");
    h.set("x-vercel-forwarded-for", "192.0.2.2, 192.0.2.1");
    expect(identitasIp(h, true)).toBe("bersama");
  });

  it("20 pencarian/10 menit per IP, termasuk formulir salah dan permintaan serentak", async () => {
    let waktu = 0;
    const laju = new LajuMemori(() => waktu);
    const salah = { ok: false, galat: ["PRODUK"] };
    const semua = await Promise.all(Array.from({ length: 30 }, () => cariTerbatas(laju, "a", null)));
    expect(semua.filter((r) => "kode" in r)).toHaveLength(10);
    expect(await cariTerbatas(laju, "b", null)).toEqual(salah);
    waktu = 599_999;
    expect(await cariTerbatas(laju, "a", null)).toEqual(terbatas);
    waktu++;
    expect(await cariTerbatas(laju, "a", null)).toEqual(salah);
  });

  it("membatasi variasi jumlah lintas filter kota, pencarian jumlah sama tetap tersedia", async () => {
    const laju = new LajuMemori();
    for (const jumlah of [300, 320, 340, 360, 380, 400, 420, 440, 460, 480, 400]) {
      expect((await cariTerbatas(laju, "a", { ...kebutuhan, jumlah })).ok).toBe(true);
    }
    expect(await cariTerbatas(laju, "a", { ...kebutuhan, jumlah: 550, kota: "Medan" })).toEqual(terbatas);
  });

  it("5 penawaran per kontak/24 jam lintas IP, slug, dan format nomor", async () => {
    let waktu = 0;
    const laju = new LajuMemori(() => waktu);
    expect(await mintaTerbatas(laju, "a", slug, { ...minta, situs: "bot" })).toEqual({ ok: true });
    const nomor = ["081234567890", "6281234567890", "+62 812-3456-7890"];
    const hasil = await Promise.all(Array.from({ length: 8 }, (_, i) =>
      mintaTerbatas(laju, String(i), i % 2 ? "bengkel-akun-b" : slug, { ...minta, kontak: nomor[i % 3] })));
    expect(hasil.filter((r) => r.ok)).toHaveLength(5);
    expect(hasil.filter((r) => "kode" in r)).toHaveLength(3);
    waktu = 86_399_999;
    expect(await mintaTerbatas(laju, "a", slug, minta)).toEqual(terbatas);
    waktu++;
    expect(await mintaTerbatas(laju, "a", slug, minta)).toEqual({ ok: true });
  });

  it("menolak permintaan ke bengkel contoh tanpa mengurangi kuota kontak harian", async () => {
    const laju = new LajuMemori();
    for (let i = 0; i < 6; i++) {
      expect(await mintaTerbatas(laju, "a", "konveksi-medan-a", minta)).toEqual({ ok: false, galat: ["PRODUK"] });
    }
    expect(await mintaTerbatas(laju, "b", slug, minta)).toEqual({ ok: true });
  });

  it("pasangTerbatas menegakkan jebakan situs, 10/10m per IP, dan 5/24j per kontak lintas format", async () => {
    simpanTerbuka.mockClear();
    let waktu = 0;
    const laju = new LajuMemori(() => waktu);
    expect(await pasangTerbatas(laju, "a", { ...minta, situs: "bot" })).toEqual({ ok: true });
    expect(simpanTerbuka).not.toHaveBeenCalled();

    const nomor = ["081234567890", "6281234567890", "+62 812-3456-7890"];
    const hasilKontak = await Promise.all(Array.from({ length: 7 }, (_, i) =>
      pasangTerbatas(laju, "k" + i, { ...minta, kontak: nomor[i % 3] })));
    expect(hasilKontak.filter((r) => r.ok)).toHaveLength(5);
    expect(hasilKontak.filter((r) => "kode" in r)).toHaveLength(2);
    expect(simpanTerbuka).toHaveBeenCalledTimes(5);

    const hasilIp = await Promise.all(Array.from({ length: 12 }, (_, i) =>
      pasangTerbatas(laju, "ip-uji", { ...minta, kontak: `081300000${String(i).padStart(2, "0")}` })));
    expect(hasilIp.filter((r) => r.ok)).toHaveLength(10);
    expect(hasilIp.filter((r) => "kode" in r)).toHaveLength(2);
    waktu = 600_000;
    expect(await pasangTerbatas(laju, "ip-uji", { ...minta, kontak: "081399999999" })).toEqual({ ok: true });
  });

  it("saat penuh mempertahankan kuota aktif dan melepas kunci yang kedaluwarsa", async () => {
    let waktu = 0;
    const laju = new LajuMemori(() => waktu, 1);
    expect(await laju.ambil("a", 1, 60_000)).toBe(true);
    expect(await laju.ambil("b", 1, 60_000)).toBe(false);
    expect(await laju.ambil("a", 1, 60_000)).toBe(false);
    waktu = 60_000;
    expect(await laju.ambil("b", 1, 60_000)).toBe(true);
  });
});
