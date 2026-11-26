import type { InputMesin } from "@sepakat/engine";

// Data K-DEMO requirement §13.3 / §14.1 [Data simulasi]. Hari ini (demo) = Jumat 27 Nov 2026.
// shortcut: kapasitas tetap di sini; diganti bacaan kalender sah dari server saat DB siap.
export const HARI_KDEMO = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];
export const BATCH_KDEMO = 20;

export const inputKDemo = (timpa: Partial<InputMesin> = {}): InputMesin => ({
  hariIni: "2026-11-27",
  hari: HARI_KDEMO,
  tahap: [
    { kunci: "potong", nama: "Potong", lagHari: 0 },
    { kunci: "jahit", nama: "Jahit", lagHari: 0 },
    { kunci: "qc", nama: "QC", lagHari: 0 },
  ],
  bebas: [
    [300, 300, 300, 300, 300],
    [120, 140, 140, 120, 160],
    [300, 300, 300, 300, 300],
  ],
  sisaSerah: 500,
  stokJadi: 0,
  mulaiProduksi: 1,
  tenggat: [
    { hari: 3, batas: "setelah_produksi", jumlah: 400 },
    { hari: 4, batas: "setelah_produksi", jumlah: 100 },
  ],
  aturanSerah: "bertahap",
  kelipatanBatch: BATCH_KDEMO,
  minimumWajib: 340,
  delta: { jahit: 40 },
  gamma: 1,
  tuasDiizinkan: [
    { kode: "L1" },
    { kode: "L2" },
    {
      kode: "L4",
      kebijakan: [
        {
          kunciTahap: "jahit",
          unitPerJam: 20,
          jamPerHari: 2,
          jamPerMinggu: 10,
          sisaJamHari: [2, 2, 2, 2, 2],
          sisaJamMinggu: [10, 10, 10, 10, 10],
          tarifJamPertama: 75_000,
          tarifJamBerikutnya: 75_000,
        },
      ],
    },
  ],
  ...timpa,
});
