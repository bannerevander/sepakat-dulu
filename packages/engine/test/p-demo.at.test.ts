import { describe, expect, it } from "vitest";
import {
  GalatValidasiMesin,
  PROFIL_YURISDIKSI_ID,
  cariJalanAman,
  hitungSiap,
  hitungSisaSerah,
  ujiJanji,
  validasiInputMesin,
  type InputMesin,
} from "../src/index";

/**
 * Data percetakan P-DEMO (§13.3) untuk memverifikasi lagHari=1, tuas L2/L3/L4, dan pagar lembur (AT-11 s.d. AT-13).
 * Hari ini = Jumat 2026-11-27; hari kerja = Jum 27 Nov, Sen 30 Nov, Sel 1 Des, Rab 2 Des, Kam 3 Des.
 */
function buatInputPDemo(timpa: Partial<InputMesin> = {}): InputMesin {
  return {
    hariIni: "2026-11-27",
    hari: [
      "2026-11-27", // 0: Jumat (hari ini)
      "2026-11-30", // 1: Senin
      "2026-12-01", // 2: Selasa
      "2026-12-02", // 3: Rabu
      "2026-12-03", // 4: Kamis
    ],
    tahap: [
      { kunci: "cetak", nama: "Cetak", lagHari: 0 },
      { kunci: "jilid", nama: "Jilid", lagHari: 1 },
    ],
    bebas: [
      [250, 250, 250, 250, 250],
      [80, 80, 80, 80, 80],
    ],
    sisaSerah: 200,
    stokJadi: 0,
    mulaiProduksi: 1, // ACC proof Senin
    tenggat: [{ hari: 4, batas: "sebelum_produksi", jumlah: 200 }], // Kamis pagi
    aturanSerah: "wajib_lengkap",
    kelipatanBatch: 10,
    minimumWajib: 200,
    delta: {},
    gamma: 1,
    tuasDiizinkan: [
      { kode: "L2" },
      { kode: "L3", indeksTenggat: 0 },
      {
        kode: "L4",
        kebijakan: [
          {
            kunciTahap: "jilid",
            unitPerJam: 10,
            jamPerHari: 2,
            jamPerMinggu: 10,
            sisaJamHari: [2, 2, 2, 2, 2],
            sisaJamMinggu: [10, 10, 10, 10, 10],
            tarifJamPertama: 60_000,
            tarifJamBerikutnya: 60_000,
          },
        ],
      },
    ],
    ...timpa,
  };
}

describe("Uji P-DEMO (lagHari=1, L2/L3/L4, pagar lembur) & kasus tepi", () => {
  it("AT-11: Permintaan asli P-DEMO -> siap Kamis pagi 160, kurang 40, tahap pembatas jilid, semua siap Kamis sore", () => {
    const hasil = ujiJanji(buatInputPDemo());

    expect(hasil.status).toBe("tidak_layak");
    const baris = hasil.kartuBukti!.baris[0];
    expect(baris.siapNominal).toBe(160);
    expect(baris.siapTerburuk).toBe(160);
    expect(baris.kekurangan).toBe(40);
    expect(baris.tahapPembatas.kunciTahap).toBe("jilid");
    expect(hasil.tanggalSemuaSiapNominal).toEqual({
      status: "siap",
      indeksHari: 4,
      tanggal: "2026-12-03",
      batas: "setelah_produksi",
      slot: "sore",
    });
  });

  it("AT-12 & AT-13: Jalan Aman P-DEMO -> 3 opsi berurutan (L2 Jumat, L3 Kamis sore, L4 4 jam: Sel 2 + Rab 2, Rp240.000); pagar 2 jam/hari dipatuhi", () => {
    const hasil = cariJalanAman(buatInputPDemo());

    expect(hasil.status).toBe("aman");
    expect(hasil.opsi).toHaveLength(3);

    const [opsi1, opsi2, opsi3] = hasil.opsi;
    expect(opsi1.tuas[0]).toMatchObject({
      kode: "L2",
      majuHariKerja: 1,
      tanggalBaru: "2026-11-27",
      biaya: 0,
    });
    expect(opsi1.tanggalSemuaSiapNominal).toMatchObject({
      status: "siap",
      tanggal: "2026-12-02",
      slot: "sore",
    });

    expect(opsi2.tuas[0]).toMatchObject({
      kode: "L3",
      indeksTenggat: 0,
      mundurSlot: 1,
      tanggalBaru: "2026-12-03",
      batasBaru: "setelah_produksi",
      slotBaru: "sore",
      biaya: 0,
    });

    expect(opsi3.tuas[0]).toMatchObject({
      kode: "L4",
      totalJam: 4,
      biaya: 240_000,
    });
    if (opsi3.tuas[0].kode === "L4") {
      // AT-13: tidak pernah > 2 jam dalam satu hari
      for (const p of opsi3.tuas[0].penempatan) {
        expect(p.jam).toBeLessThanOrEqual(2);
      }
      expect(opsi3.tuas[0].penempatan).toEqual([
        expect.objectContaining({ kunciTahap: "jilid", indeksHari: 2, jam: 2 }),
        expect.objectContaining({ kunciTahap: "jilid", indeksHari: 3, jam: 2 }),
      ]);
    }

    // Lembur 3 jam gagal (siap 190)
    const uji3Jam = ujiJanji(
      buatInputPDemo({
        ekstra: [
          [0, 0, 0, 0, 0],
          [0, 0, 20, 10, 0],
        ],
      }),
    );
    expect(uji3Jam.status).toBe("tidak_layak");
    expect(uji3Jam.kartuBukti!.baris[0].siapNominal).toBe(190);
  });

  it("Batas keras yurisdiksi ID (4 jam/hari, 18 jam/minggu) dan larangan lembur pada hari libur/istirahat", () => {
    const input: InputMesin = {
      hariIni: "2026-11-30",
      hari: [
        "2026-11-30", // 0: Sen (kerja)
        "2026-12-01", // 1: Sel (libur)
        "2026-12-02", // 2: Rab (istirahat)
        "2026-12-03", // 3: Kam (kerja)
      ],
      jenisHari: ["kerja", "libur", "istirahat", "kerja"],
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      bebas: [[100, 100, 100, 100]],
      sisaSerah: 280,
      stokJadi: 0,
      mulaiProduksi: 0,
      tenggat: [{ hari: 3, batas: "setelah_produksi", jumlah: 280 }],
      aturanSerah: "wajib_lengkap",
      kelipatanBatch: 10,
      minimumWajib: 280,
      delta: {},
      gamma: 1,
      tuasDiizinkan: [
        {
          kode: "L4",
          kebijakan: [
            {
              kunciTahap: "jahit",
              unitPerJam: 10,
              // Sengaja melewati batas keras ID (4 jam/hari) -> mesin tetap menjepit ke 4 jam/hari
              jamPerHari: 8,
              jamPerMinggu: 30,
              sisaJamHari: [8, 8, 8, 8],
              sisaJamMinggu: [30, 30, 30, 30],
              tarifJamPertama: 30_000,
              tarifJamBerikutnya: 40_000,
            },
          ],
        },
      ],
      profilYurisdiksi: PROFIL_YURISDIKSI_ID,
    };

    const hasil = cariJalanAman(input);
    expect(hasil.status).toBe("aman");
    const tuasL4 = hasil.opsi[0].tuas[0];
    expect(tuasL4.kode).toBe("L4");
    if (tuasL4.kode === "L4") {
      // Hanya Sen (4 jam) dan Kam (4 jam) = 8 jam -> +80 unit; Sel (libur) & Rab (istirahat) tidak tersentuh
      expect(tuasL4.totalJam).toBe(8);
      expect(tuasL4.penempatan.map((p) => p.indeksHari)).toEqual([0, 3]);
      for (const p of tuasL4.penempatan) {
        expect(p.jam).toBe(4);
        expect(p.perluPengingatKonsumsi).toBe(true); // >= 4 jam (PP 35/2021 Pasal 29)
        // Tarif bertingkat: 1 jam pertama 30k + 3 jam berikutnya @40k = 150k per hari
        expect(p.biaya).toBe(150_000);
      }
      expect(tuasL4.biaya).toBe(300_000);
      expect(tuasL4.perluPengingatKonsumsi).toBe(true);
    }
  });

  it("Tarif lembur bertingkat memperhitungkan saldo lembur hari itu dari pesanan lain", () => {
    const input: InputMesin = {
      hariIni: "2026-11-30",
      hari: ["2026-11-30"],
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      bebas: [[100]],
      sisaSerah: 120,
      stokJadi: 0,
      mulaiProduksi: 0,
      tenggat: [{ hari: 0, batas: "setelah_produksi", jumlah: 120 }],
      aturanSerah: "wajib_lengkap",
      kelipatanBatch: 10,
      minimumWajib: 120,
      delta: {},
      gamma: 1,
      tuasDiizinkan: [
        {
          kode: "L4",
          kebijakan: [
            {
              kunciTahap: "jahit",
              unitPerJam: 20,
              jamPerHari: 2,
              jamPerMinggu: 10,
              // Sudah terpakai 1 jam oleh pesanan lain -> sisa 1 jam, biaya memakai tarif jam berikutnya
              sisaJamHari: [1],
              sisaJamMinggu: [9],
              tarifJamPertama: 30_000,
              tarifJamBerikutnya: 50_000,
            },
          ],
        },
      ],
    };

    const hasil = cariJalanAman(input);
    expect(hasil.status).toBe("aman");
    expect(hasil.opsi[0].biaya).toBe(50_000);
  });

  it("Tanggal kosong (null / tidak_diketahui) berbeda dari libur dan mengembalikan butuh_data_kalender", () => {
    const input = buatInputPDemo({
      bebas: [
        [250, 250, null, 250, 250],
        [80, 80, 80, 80, 80],
      ],
    });

    const uji = ujiJanji(input);
    expect(uji.status).toBe("butuh_data_kalender");
    expect(uji.hariTanpaData).toContain("2026-12-01");

    const jalan = cariJalanAman(input);
    expect(jalan.status).toBe("butuh_data_kalender");
    expect(jalan.hariTanpaData).toContain("2026-12-01");
  });

  it("Benturan kapasitas lama (bebas < 0) dideteksi sebelum dijepit ke 0", () => {
    const siap = hitungSiap({
      hari: ["2026-11-30", "2026-12-01"],
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      bebas: [[-30, 100]],
      sisaSerah: 80,
      stokJadi: 0,
      mulaiProduksi: 0,
    });

    expect(siap.benturan).toEqual([
      {
        indeksTahap: 0,
        kunciTahap: "jahit",
        namaTahap: "Jahit",
        indeksHari: 0,
        tanggal: "2026-11-30",
        kekurangan: 30,
      },
    ]);
    expect(siap.siap).toEqual([0, 80]);
  });

  it("Permintaan yang sudah aman dikembalikan sebagai opsi tunggal tanpa perubahan", () => {
    const hasil = cariJalanAman({
      hariIni: "2026-11-30",
      hari: ["2026-11-30", "2026-12-01"],
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      bebas: [[150, 150]],
      sisaSerah: 100,
      stokJadi: 0,
      mulaiProduksi: 0,
      tenggat: [{ hari: 1, batas: "setelah_produksi", jumlah: 100 }],
      aturanSerah: "wajib_lengkap",
      kelipatanBatch: 10,
      minimumWajib: 100,
      delta: { jahit: 40 },
      gamma: 1,
      tuasDiizinkan: [{ kode: "L2" }],
    });

    expect(hasil.status).toBe("aman");
    expect(hasil.perluPerubahan).toBe(false);
    expect(hasil.opsi).toHaveLength(1);
    expect(hasil.opsi[0].tuas).toEqual([]);
    expect(hasil.opsi[0].biaya).toBe(0);
  });

  it("Uji batas atas lolos tetapi tidak ada satu tuas yang cukup -> ditahan dengan alasan belum_ditemukan", () => {
    // Butuh 500 Kamis sore; L2 sendiri hanya mencapai terburuk 480; L4 sendiri hanya 480;
    // gabungan L2 + L4 di uji batas atas mencapai 500 -> belum_ditemukan (karena P0 satu tuas).
    const hasil = cariJalanAman({
      hariIni: "2026-11-27",
      hari: [
        "2026-11-30", // Sen
        "2026-12-01", // Sel
        "2026-12-02", // Rab
        "2026-12-03", // Kam
      ],
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      bebas: [[120, 140, 140, 120]],
      sisaSerah: 500,
      stokJadi: 0,
      mulaiProduksi: 1,
      tenggat: [{ hari: 3, batas: "setelah_produksi", jumlah: 500 }],
      aturanSerah: "wajib_lengkap",
      kelipatanBatch: 20,
      minimumWajib: 500,
      delta: { jahit: 40 },
      gamma: 1,
      tuasDiizinkan: [
        { kode: "L2" },
        {
          kode: "L4",
          kebijakan: [
            {
              kunciTahap: "jahit",
              unitPerJam: 20,
              jamPerHari: 2,
              jamPerMinggu: 10,
              sisaJamHari: [2, 2, 2, 2],
              sisaJamMinggu: [10, 10, 10, 10],
              tarifJamPertama: 75_000,
              tarifJamBerikutnya: 75_000,
            },
          ],
        },
      ],
    });

    expect(hasil.status).toBe("ditahan");
    expect(hasil.ditahan).not.toBeNull();
    expect(hasil.ditahan!.alasan).toBe("belum_ditemukan");
    expect(hasil.ditahan!.siapTerburukMaksimum).toBe(500);
    expect(hasil.ditahan!.kandidatTerbaik).not.toBeNull();
  });

  it("Validasi menolak berbagai kasus invalid termasuk hitungSisaSerah & lag tahap pertama bukan 0", () => {
    expect(() => hitungSisaSerah(100, 120)).toThrowError(GalatValidasiMesin);
    expect(() => hitungSisaSerah(-1, 0)).toThrowError(GalatValidasiMesin);

    const vLag = validasiInputMesin(
      buatInputPDemo({
        tahap: [
          { kunci: "cetak", nama: "Cetak", lagHari: 1 },
          { kunci: "jilid", nama: "Jilid", lagHari: 0 },
        ],
      }),
    );
    expect(vLag.valid).toBe(false);
    if (!vLag.valid) {
      expect(vLag.galat[0].kode).toBe("LAG_TAHAP_PERTAMA_BUKAN_NOL");
    }

    const vTanggal = validasiInputMesin(
      buatInputPDemo({
        hari: ["2026-12-03", "2026-12-02", "2026-12-01", "2026-11-30", "2026-11-27"],
      }),
    );
    expect(vTanggal.valid).toBe(false);
    if (!vTanggal.valid) {
      expect(vTanggal.galat[0].kode).toBe("TANGGAL_TIDAK_URUT");
    }
  });
});
