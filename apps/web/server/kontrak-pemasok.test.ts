import { describe, expect, it } from "vitest";
import { catatPesanan, simpanLaporHarian, ubahKapasitas, ubahPengaturanProduksi } from "./kontrak-pemasok";

const idTahap = "20000000-0000-4000-8000-000000000001";
const tanggal = "2026-11-27";

describe("kontrak pemasok demo", () => {
  it("menolak tahap/tanggal duplikat dan cadangan melebihi kapasitas", () => {
    const sel = { idTahap, tanggal, kapasitasNormal: 12, cadangan: 2, jenisHari: "kerja" };
    expect(ubahKapasitas.safeParse({ peran: "pemilik", sel: [sel] }).success).toBe(true);
    expect(ubahKapasitas.safeParse({ peran: "pemilik", sel: [sel, sel] }).success).toBe(false);
    expect(ubahKapasitas.safeParse({ peran: "pemilik", sel: [{ ...sel, cadangan: 13 }] }).success).toBe(false);
  });

  it("menegakkan angka 4/18 pada kebijakan aktif dan nonaktif", () => {
    const kebijakan = { jamPerHari: 4, jamPerMinggu: 18, aktif: false,
      unitPerJam: 1, tarifJamPertama: 0, tarifJamBerikutnya: 0 };
    const valid = (lembur: typeof kebijakan) => ubahPengaturanProduksi.safeParse({
      peran: "kepala_produksi", tahap: [{ idTahap, delta: 0, lembur }],
    }).success;
    expect(valid(kebijakan)).toBe(true);
    expect(valid({ ...kebijakan, jamPerHari: 5 })).toBe(false);
    expect(valid({ ...kebijakan, jamPerMinggu: 19 })).toBe(false);
  });

  it("menolak identitas pekerja di formulir laporan", () => {
    const laporan = { idTahap, tanggal, peran: "kepala_produksi",
      keluargaProduk: "tas", rencana: 100, aktualLolosQc: 90, menitLembur: 0 };
    expect(simpanLaporHarian.safeParse(laporan).success).toBe(true);
    expect(simpanLaporHarian.safeParse({ ...laporan, namaPekerja: "A" }).success).toBe(false);
  });

  it("menolak tenggat ganda dengan slot yang sama", () => {
    const tenggat = { tanggal: "2026-12-01", batas: "setelah_produksi", jumlah: 20 };
    const pesanan = { peran: "pemilik", labelPembeli: "Contoh", keluargaProduk: "tas",
      prasyarat: tanggal, jumlahTotal: 40, aturanSerah: "bertahap" };
    expect(catatPesanan.safeParse({ ...pesanan, tenggat: [{ ...tenggat, jumlah: 40 }] }).success).toBe(true);
    expect(catatPesanan.safeParse({ ...pesanan, tenggat: [tenggat, tenggat] }).success).toBe(false);
  });
});
