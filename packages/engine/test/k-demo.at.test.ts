import { describe, expect, it } from "vitest";
import {
  GalatValidasiMesin,
  cariJalanAman,
  hitungSiap,
  hitungSisaSerah,
  ujiJanji,
  validasiInputMesin,
  type InputMesin,
} from "../src/index";

/**
 * Data konveksi K-DEMO persis sesuai planning/requirement.md §13.3.
 * Hari ini = Jumat 2026-11-27; horizon kerja = Sen 2026-11-30 s.d. Jum 2026-12-04.
 */
function buatInputKDemo(timpa: Partial<InputMesin> = {}): InputMesin {
  return {
    hariIni: "2026-11-27",
    hari: [
      "2026-11-30", // 0: Senin
      "2026-12-01", // 1: Selasa
      "2026-12-02", // 2: Rabu
      "2026-12-03", // 3: Kamis
      "2026-12-04", // 4: Jumat
    ],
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
    mulaiProduksi: 1, // Selasa
    tenggat: [
      { hari: 3, batas: "setelah_produksi", jumlah: 400 }, // Kamis sore
      { hari: 4, batas: "setelah_produksi", jumlah: 100 }, // Jumat sore
    ],
    aturanSerah: "bertahap",
    kelipatanBatch: 20,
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
  };
}

describe("Uji Penerimaan K-DEMO (requirement.md §13.3)", () => {
  it("AT-01: 400 Kamis + 100 Jumat -> nominal 400, terburuk 360 (Selasa, jahit), rapuh, kurang 40", () => {
    const hasil = ujiJanji(buatInputKDemo());

    expect(hasil.status).toBe("rapuh");
    expect(hasil.kartuBukti).not.toBeNull();

    const [kamis, jumat] = hasil.kartuBukti!.baris;
    expect(kamis.siapNominal).toBe(400);
    expect(kamis.siapTerburuk).toBe(360);
    expect(kamis.kekurangan).toBe(40);
    expect(kamis.marginTerburuk).toBe(-40);
    expect(kamis.skenarioTerburuk).toMatchObject({
      indeksHari: 1,
      tanggal: "2026-12-01",
      kunciTahap: "jahit",
      delta: 40,
    });
    expect(kamis.tahapPembatas.kunciTahap).toBe("jahit");

    expect(jumat.siapNominal).toBe(500);
    expect(jumat.siapTerburuk).toBe(500);
    expect(jumat.kekurangan).toBe(0);
  });

  it("AT-02: Jalan Aman untuk AT-01 menghasilkan tepat 3 opsi berurutan A (L1), B (L2), C (L4)", () => {
    const hasil = cariJalanAman(buatInputKDemo());

    expect(hasil.status).toBe("aman");
    expect(hasil.statusAsli).toBe("rapuh");
    expect(hasil.perluPerubahan).toBe(true);
    expect(hasil.opsi).toHaveLength(3);

    const [opsiA, opsiB, opsiC] = hasil.opsi;

    // A: 360 Kamis + 140 Jumat (L1, pembeli, Rp0)
    expect(opsiA.tuas).toHaveLength(1);
    expect(opsiA.tuas[0]).toMatchObject({
      kode: "L1",
      pemilik: "pembeli",
      jumlahBatch: 2,
      jumlahUnit: 40,
      biaya: 0,
    });
    expect(opsiA.pemilikTindakan).toEqual(["pembeli"]);
    expect(opsiA.biaya).toBe(0);
    expect(opsiA.pakaiLembur).toBe(false);
    expect(opsiA.tenggat.map((t) => t.jumlah)).toEqual([360, 140]);

    // B: desain disetujui Senin, tetap 400 + 100 (L2, pembeli, Rp0)
    expect(opsiB.tuas).toHaveLength(1);
    expect(opsiB.tuas[0]).toMatchObject({
      kode: "L2",
      pemilik: "pembeli",
      majuHariKerja: 1,
      mulaiProduksiBaru: 0,
      tanggalBaru: "2026-11-30",
      biaya: 0,
    });
    expect(opsiB.pemilikTindakan).toEqual(["pembeli"]);
    expect(opsiB.biaya).toBe(0);
    expect(opsiB.pakaiLembur).toBe(false);
    expect(opsiB.tenggat.map((t) => t.jumlah)).toEqual([400, 100]);

    // C: lembur 2 jam jahit Selasa, tetap 400 + 100 (L4, kepala produksi, Rp150.000)
    expect(opsiC.tuas).toHaveLength(1);
    expect(opsiC.tuas[0]).toMatchObject({
      kode: "L4",
      pemilik: "kepala_produksi",
      totalJam: 2,
      biaya: 150_000,
    });
    if (opsiC.tuas[0].kode === "L4") {
      expect(opsiC.tuas[0].penempatan).toEqual([
        expect.objectContaining({
          kunciTahap: "jahit",
          indeksHari: 1,
          tanggal: "2026-12-01",
          jam: 2,
          tambahanUnit: 40,
          biaya: 150_000,
        }),
      ]);
    }
    expect(opsiC.pemilikTindakan).toEqual(["kepala_produksi"]);
    expect(opsiC.biaya).toBe(150_000);
    expect(opsiC.pakaiLembur).toBe(true);
    expect(opsiC.tenggat.map((t) => t.jumlah)).toEqual([400, 100]);
  });

  it("AT-03: Minimalitas — 380+120 gagal (terburuk Kamis 360) dan lembur 1 jam gagal (terburuk Kamis 380)", () => {
    const ujiGeser1 = ujiJanji(
      buatInputKDemo({
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 380 },
          { hari: 4, batas: "setelah_produksi", jumlah: 120 },
        ],
      }),
    );
    expect(ujiGeser1.status).toBe("rapuh");
    expect(ujiGeser1.kartuBukti!.baris[0].siapTerburuk).toBe(360);

    const ujiLembur1Jam = ujiJanji(
      buatInputKDemo({
        ekstra: [
          [0, 0, 0, 0, 0],
          [0, 20, 0, 0, 0], // 1 jam jahit Selasa = +20 unit
          [0, 0, 0, 0, 0],
        ],
      }),
    );
    expect(ujiLembur1Jam.status).toBe("rapuh");
    expect(ujiLembur1Jam.kartuBukti!.baris[0].siapTerburuk).toBe(380);
  });

  it("AT-04: Kapasitas jahit Jumat 160 -> 120 menarik opsi A (potensial 520, nominal 500, terburuk 480); B dan C tetap aman", () => {
    const inputAT04 = buatInputKDemo({
      bebas: [
        [300, 300, 300, 300, 300],
        [120, 140, 140, 120, 120],
        [300, 300, 300, 300, 300],
      ],
    });

    // Pastikan Opsi A (360 + 140) gagal di Jumat
    const ujiOpsiA = ujiJanji({
      ...inputAT04,
      tenggat: [
        { hari: 3, batas: "setelah_produksi", jumlah: 360 },
        { hari: 4, batas: "setelah_produksi", jumlah: 140 },
      ],
    });
    expect(ujiOpsiA.status).toBe("rapuh");
    expect(ujiOpsiA.kartuBukti!.baris[1].siapNominal).toBe(500);
    expect(ujiOpsiA.kartuBukti!.baris[1].kapasitasKumulatif).toBe(520);
    expect(ujiOpsiA.kartuBukti!.baris[1].siapTerburuk).toBe(480);

    const jalanAman = cariJalanAman(inputAT04);
    expect(jalanAman.status).toBe("aman");
    expect(jalanAman.opsi).toHaveLength(2);
    expect(jalanAman.opsi[0].tuas[0].kode).toBe("L2");
    expect(jalanAman.opsi[1].tuas[0].kode).toBe("L4");
  });

  it("AT-05: Delta jahit 40 -> 60 menghasilkan A (340+160), B (terburuk Kamis 460), C (lembur 3 jam: Sel 2 + Rab 1, Rp225.000)", () => {
    const inputAT05 = buatInputKDemo({
      delta: { jahit: 60 },
    });

    // 360 + 140 gagal dengan terburuk Kamis 340
    const uji360 = ujiJanji({
      ...inputAT05,
      tenggat: [
        { hari: 3, batas: "setelah_produksi", jumlah: 360 },
        { hari: 4, batas: "setelah_produksi", jumlah: 140 },
      ],
    });
    expect(uji360.status).toBe("rapuh");
    expect(uji360.kartuBukti!.baris[0].siapTerburuk).toBe(340);

    const jalanAman = cariJalanAman(inputAT05);
    expect(jalanAman.status).toBe("aman");
    expect(jalanAman.opsi).toHaveLength(3);

    const [opsiA, opsiB, opsiC] = jalanAman.opsi;
    expect(opsiA.tuas[0]).toMatchObject({ kode: "L1", jumlahBatch: 3, jumlahUnit: 60 });
    expect(opsiA.tenggat.map((t) => t.jumlah)).toEqual([340, 160]);

    expect(opsiB.tuas[0]).toMatchObject({ kode: "L2", majuHariKerja: 1 });
    expect(opsiB.kartuBukti.baris[0].siapTerburuk).toBe(460);

    expect(opsiC.tuas[0]).toMatchObject({
      kode: "L4",
      totalJam: 3,
      biaya: 225_000,
    });
    if (opsiC.tuas[0].kode === "L4") {
      expect(opsiC.tuas[0].penempatan).toEqual([
        expect.objectContaining({ kunciTahap: "jahit", indeksHari: 1, jam: 2 }),
        expect.objectContaining({ kunciTahap: "jahit", indeksHari: 2, jam: 1 }),
      ]);
    }
  });

  it("AT-06: Minta 460 Kamis + 40 Jumat, min wajib 450, tanpa L2/L3/L4 -> ditahan (tidak_mungkin), kurang 90, siap terburuk maks 360, semua siap Jumat sore", () => {
    const hasil = cariJalanAman(
      buatInputKDemo({
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 460 },
          { hari: 4, batas: "setelah_produksi", jumlah: 40 },
        ],
        minimumWajib: 450,
        tuasDiizinkan: [{ kode: "L1" }],
      }),
    );

    expect(hasil.status).toBe("ditahan");
    expect(hasil.opsi).toHaveLength(0);
    expect(hasil.ditahan).not.toBeNull();
    expect(hasil.ditahan!.alasan).toBe("tidak_mungkin");
    expect(hasil.ditahan!.kekuranganTerhadapMinimum).toBe(90);
    expect(hasil.ditahan!.siapTerburukMaksimum).toBe(360);
    expect(hasil.ditahan!.tanggalSemuaSiapNominal).toEqual({
      status: "siap",
      indeksHari: 4,
      tanggal: "2026-12-04",
      batas: "setelah_produksi",
      slot: "sore",
    });
    expect(hasil.ditahan!.tanggalSemuaSiapTerburuk).toEqual({
      status: "siap",
      indeksHari: 4,
      tanggal: "2026-12-04",
      batas: "setelah_produksi",
      slot: "sore",
    });
  });

  it("AT-07: Sudah diserahkan 100 dari 500, stok jadi 40 -> sisa serah 400, produksi baru 360, total tenggat 400", () => {
    const sisaSerah = hitungSisaSerah(500, 100);
    expect(sisaSerah).toBe(400);

    const input = buatInputKDemo({
      sisaSerah,
      stokJadi: 40,
      tenggat: [
        { hari: 3, batas: "setelah_produksi", jumlah: 300 },
        { hari: 4, batas: "setelah_produksi", jumlah: 100 },
      ],
      minimumWajib: 300,
    });

    const siap = hitungSiap(input);
    expect(siap.sisaSerah).toBe(400);
    expect(siap.stokJadi).toBe(40);
    expect(siap.produksiDibutuhkan).toBe(360);
    expect(siap.siap[0]).toBe(40); // Senin < R, hanya stok jadi
    expect(siap.siap[3]).toBe(400); // Kamis: 40 + 360 (dibatasi N=400)
    expect(siap.siap[4]).toBe(400);

    const uji = ujiJanji(input);
    expect(uji.status).toBe("aman");
    expect(uji.kartuBukti!.baris[1].kebutuhanKumulatif).toBe(400);
  });

  it("AT-08: Tenggat Kamis sebelum_produksi dihitung sampai Rabu sore -> nominal 280 (Sel 140 + Rab 140)", () => {
    const hasil = ujiJanji(
      buatInputKDemo({
        tenggat: [
          { hari: 3, batas: "sebelum_produksi", jumlah: 280 },
          { hari: 4, batas: "setelah_produksi", jumlah: 220 },
        ],
        minimumWajib: 200,
      }),
    );

    const barisKamisPagi = hasil.kartuBukti!.baris[0];
    expect(barisKamisPagi.slot).toBe("pagi");
    expect(barisKamisPagi.indeksEfektif).toBe(2); // Rabu sore
    expect(barisKamisPagi.siapNominal).toBe(280);
    expect(barisKamisPagi.siapTerburuk).toBe(240);
    expect(hasil.status).toBe("rapuh");
  });

  it("AT-09: Tolak jumlah negatif, pecahan, dan tenggat non-terakhir bukan kelipatan batch; terima N=41 -> 20+21", () => {
    // Negatif
    expect(() =>
      ujiJanji(buatInputKDemo({ sisaSerah: -10 })),
    ).toThrowError(GalatValidasiMesin);
    const valNegatif = validasiInputMesin(buatInputKDemo({ stokJadi: -1 }));
    expect(valNegatif.valid).toBe(false);
    if (!valNegatif.valid) {
      expect(valNegatif.galat[0].kode).toBe("JUMLAH_NEGATIF");
      expect(valNegatif.galat[0].pesan.length).toBeGreaterThan(0);
    }

    // Pecahan
    const valPecahan = validasiInputMesin(
      buatInputKDemo({
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 399.5 },
          { hari: 4, batas: "setelah_produksi", jumlah: 100.5 },
        ],
      }),
    );
    expect(valPecahan.valid).toBe(false);
    if (!valPecahan.valid) {
      expect(valPecahan.galat[0].kode).toBe("JUMLAH_PECAHAN");
    }

    // Tenggat selain terakhir bukan kelipatan batch (21 + 20 ditolak untuk b=20)
    const valBukanKelipatan = validasiInputMesin(
      buatInputKDemo({
        sisaSerah: 41,
        kelipatanBatch: 20,
        minimumWajib: 20,
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 21 },
          { hari: 4, batas: "setelah_produksi", jumlah: 20 },
        ],
      }),
    );
    expect(valBukanKelipatan.valid).toBe(false);
    if (!valBukanKelipatan.valid) {
      expect(valBukanKelipatan.galat[0].kode).toBe("TENGGAT_BUKAN_KELIPATAN_BATCH");
    }

    // Tenggat terakhir boleh bukan kelipatan batch: N=41 -> 20 + 21 diterima
    const diterima = ujiJanji(
      buatInputKDemo({
        sisaSerah: 41,
        kelipatanBatch: 20,
        minimumWajib: 20,
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 20 },
          { hari: 4, batas: "setelah_produksi", jumlah: 21 },
        ],
      }),
    );
    expect(diterima.status).toBe("aman");
    expect(diterima.tenggat.map((t) => t.jumlah)).toEqual([20, 21]);
  });

  it("AT-23: Reservasi opsi A K-DEMO mengunci jahit Sel 140, Rab 140, Kam 120, Jum 140 (total 540, cadangan pemulihan 40)", () => {
    const jalanAman = cariJalanAman(buatInputKDemo());
    const opsiA = jalanAman.opsi[0];
    expect(opsiA.tuas[0].kode).toBe("L1");

    const resJahit = opsiA.reservasi.perTahap["jahit"];
    expect(resJahit.harian).toEqual([0, 140, 140, 120, 140]);
    expect(resJahit.nominalHarian).toEqual([0, 140, 140, 120, 100]);
    expect(resJahit.cadanganPemulihanHarian).toEqual([0, 0, 0, 0, 40]);
    expect(resJahit.totalReservasi).toBe(540);
    expect(resJahit.totalNominal).toBe(500);
    expect(resJahit.totalCadanganPemulihan).toBe(40);
    expect(opsiA.reservasi.cadanganPemulihanMaksTahap).toBe(40);
  });

  it("AT-26: Potong-sebelum-gangguan — N=100, bebas 140 pada 1 hari, delta=40 -> siap terburuk 100 (bukan 60)", () => {
    const hasil = ujiJanji({
      hariIni: "2026-11-30",
      hari: ["2026-11-30"],
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      bebas: [[140]],
      sisaSerah: 100,
      stokJadi: 0,
      mulaiProduksi: 0,
      tenggat: [{ hari: 0, batas: "setelah_produksi", jumlah: 100 }],
      aturanSerah: "wajib_lengkap",
      kelipatanBatch: 10,
      minimumWajib: 100,
      delta: { jahit: 40 },
      gamma: 1,
      tuasDiizinkan: [],
    });

    expect(hasil.status).toBe("aman");
    expect(hasil.kartuBukti!.baris[0].siapNominal).toBe(100);
    expect(hasil.kartuBukti!.baris[0].siapTerburuk).toBe(100);
    expect(hasil.kartuBukti!.baris[0].kapasitasKumulatif).toBe(140);
  });
});
