import { describe, expect, it } from "vitest";
import {
  bandingkanSlotTanggal,
  cariJalanAman,
  ujiJanji,
  validasiInputMesin,
  type InputMesin,
  type TawaranMitraInput,
} from "../src/index";

/**
 * Data mitra M-DEMO persis sesuai planning/requirement.md §13.3:
 * Sama seperti K-DEMO, tetapi acara satu hari: 500 tas wajib lengkap Kamis sore,
 * prasyarat tidak bisa dimajukan, tenggat tidak bisa digeser.
 */
function buatInputMDemo(timpa: Partial<InputMesin> = {}): InputMesin {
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
    mulaiProduksi: 1, // Selasa (tidak bisa dimajukan)
    tenggat: [{ hari: 3, batas: "setelah_produksi", jumlah: 500 }], // Kamis sore
    aturanSerah: "wajib_lengkap",
    kelipatanBatch: 20,
    minimumWajib: 500,
    delta: { jahit: 40 },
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

const TAWARAN_MITRA_B: TawaranMitraInput = {
  id: "mitra-b",
  nama: "Mitra Konveksi-B",
  jumlah: 150,
  tanggalSiap: "2026-12-03", // Kamis
  batasSiap: "setelah_produksi", // sore
  hargaPerUnit: 8_000,
};

describe("Uji Penerimaan M-DEMO / Tuas L6 Mitra-lite (requirement.md §13.3)", () => {
  it("AT-14: Tanpa mitra -> terburuk Kamis 360 < 500, lembur maks 6 jam (+120) hanya mencapai kapasitas 520 / terburuk 480 -> ditahan (tidak_mungkin)", () => {
    const input = buatInputMDemo();

    // Uji asli: nominal 400, terburuk 360 < 500
    const asli = ujiJanji(input);
    expect(asli.status).toBe("tidak_layak");
    expect(asli.kartuBukti!.baris[0].siapNominal).toBe(400);
    expect(asli.kartuBukti!.baris[0].siapTerburuk).toBe(360);
    expect(asli.kartuBukti!.baris[0].kekurangan).toBe(140);

    // Verifikasi eksplisit lembur maksimum (2 jam/hari Selasa–Kamis = 6 jam = +120)
    const denganLemburMaks = ujiJanji({
      ...input,
      ekstra: [
        [0, 0, 0, 0, 0],
        [0, 40, 40, 40, 0],
        [0, 0, 0, 0, 0],
      ],
    });
    expect(denganLemburMaks.status).toBe("rapuh");
    expect(denganLemburMaks.kartuBukti!.baris[0].kapasitasKumulatif).toBe(520);
    expect(denganLemburMaks.kartuBukti!.baris[0].siapNominal).toBe(500);
    expect(denganLemburMaks.kartuBukti!.baris[0].siapTerburuk).toBe(480);

    // cariJalanAman tanpa mitra -> ditahan (tidak_mungkin)
    const jalanAman = cariJalanAman(input);
    expect(jalanAman.status).toBe("ditahan");
    expect(jalanAman.opsi).toHaveLength(0);
    expect(jalanAman.ditahan).not.toBeNull();
    expect(jalanAman.ditahan!.alasan).toBe("tidak_mungkin");
    expect(jalanAman.ditahan!.siapTerburukMaksimum).toBe(480);
    expect(jalanAman.ditahan!.kekuranganTerhadapMinimum).toBe(20);
  });

  it("AT-15: Dengan Mitra B (150 tas siap Kamis sore, Rp8.000/tas) -> opsi L6 140 tas Mitra B, 360 lokal (terburuk 360), tanpa lembur; 120 ke mitra tidak cukup", () => {
    const jalanAman = cariJalanAman(
      buatInputMDemo({
        tawaranMitra: [TAWARAN_MITRA_B],
      }),
    );

    expect(jalanAman.status).toBe("aman");
    expect(jalanAman.statusAsli).toBe("tidak_layak");
    expect(jalanAman.perluPerubahan).toBe(true);
    expect(jalanAman.opsi).toHaveLength(1);

    const opsi = jalanAman.opsi[0];
    expect(opsi.urutan).toBe(1);
    expect(opsi.pakaiMitra).toBe(true);
    expect(opsi.pakaiLembur).toBe(false);
    expect(opsi.pemilikTindakan).toEqual(["pemasok", "mitra"]);
    expect(opsi.biaya).toBe(140 * 8_000);
    expect(opsi.tenggat).toEqual([
      {
        hari: 3,
        batas: "setelah_produksi",
        jumlah: 500,
        tanggal: "2026-12-03",
        slot: "sore",
      },
    ]);

    expect(opsi.tuas).toEqual([
      {
        kode: "L6",
        pemilik: "pemasok",
        idMitra: "mitra-b",
        namaMitra: "Mitra Konveksi-B",
        jumlahUnit: 140,
        tanggalSiap: "2026-12-03",
        batasSiap: "setelah_produksi",
        hargaPerUnit: 8_000,
        biaya: 1_120_000,
      },
    ]);

    // Kartu bukti: 360 lokal + 140 mitra = 500 aman nominal & terburuk
    const baris = opsi.kartuBukti.baris[0];
    expect(baris.siapNominal).toBe(500);
    expect(baris.siapTerburuk).toBe(500);
    expect(baris.kapasitasKumulatif).toBe(540); // 400 lokal + 140 mitra
    expect(baris.kekurangan).toBe(0);
    expect(baris.marginTerburuk).toBe(0);

    // Reservasi lokal hanya 360 nominal + 40 cadangan pemulihan = 400 (Jumat = 0)
    const resJahit = opsi.reservasi.perTahap["jahit"];
    expect(resJahit.nominalHarian).toEqual([0, 140, 140, 80, 0]);
    expect(resJahit.harian).toEqual([0, 140, 140, 120, 0]);
    expect(resJahit.cadanganPemulihanHarian).toEqual([0, 0, 0, 40, 0]);
    expect(resJahit.totalNominal).toBe(360);
    expect(resJahit.totalReservasi).toBe(400);
    expect(resJahit.totalCadanganPemulihan).toBe(40);

    expect(opsi.tanggalSemuaSiapNominal).toEqual({
      status: "siap",
      indeksHari: 3,
      tanggal: "2026-12-03",
      batas: "setelah_produksi",
      slot: "sore",
    });
    expect(opsi.tanggalSemuaSiapTerburuk).toEqual({
      status: "siap",
      indeksHari: 3,
      tanggal: "2026-12-03",
      batas: "setelah_produksi",
      slot: "sore",
    });

    // Minimalitas AT-15: kuota 120 TIDAK cukup (bengkel sendiri butuh 380 > terburuk 360)
    const kuota120TanpaL4 = cariJalanAman(
      buatInputMDemo({
        tuasDiizinkan: [],
        tawaranMitra: [{ ...TAWARAN_MITRA_B, jumlah: 120 }],
      }),
    );
    expect(kuota120TanpaL4.status).toBe("ditahan");
    expect(kuota120TanpaL4.ditahan!.alasan).toBe("tidak_mungkin");
    expect(kuota120TanpaL4.ditahan!.siapTerburukMaksimum).toBe(480); // 360 lokal + 120 mitra
    expect(kuota120TanpaL4.ditahan!.kekuranganTerhadapMinimum).toBe(20);

    // Kuota tepat 140 cukup
    const kuota140 = cariJalanAman(
      buatInputMDemo({
        tuasDiizinkan: [],
        tawaranMitra: [{ ...TAWARAN_MITRA_B, jumlah: 140 }],
      }),
    );
    expect(kuota140.status).toBe("aman");
    expect(kuota140.opsi[0].tuas[0]).toMatchObject({ kode: "L6", jumlahUnit: 140 });
  });
});

describe("Aturan urutan, dominasi, slot tenggat, dan kasus tepi L6 (§8.5–§8.6)", () => {
  it("Urutan kelompok §8.6: tanpa lembur/mitra (L1, L2) < mitra (L6) < lembur (L4), meski biaya mitra lebih besar dari lembur", () => {
    // K-DEMO 400 Kamis + 100 Jumat (kurang 40 di Kamis) dengan L1, L4, dan Mitra B (40 × 8.000 = 320.000 > L4 150.000)
    const hasil = cariJalanAman(
      buatInputMDemo({
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 400 },
          { hari: 4, batas: "setelah_produksi", jumlah: 100 },
        ],
        aturanSerah: "bertahap",
        minimumWajib: 340,
        tuasDiizinkan: [
          { kode: "L1" },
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
        tawaranMitra: [TAWARAN_MITRA_B],
      }),
    );

    expect(hasil.status).toBe("aman");
    expect(hasil.opsi).toHaveLength(3);
    expect(hasil.opsi.map((o) => o.tuas[0].kode)).toEqual(["L1", "L6", "L4"]);
    expect(hasil.opsi[1].pakaiMitra).toBe(true);
    expect(hasil.opsi[1].pakaiLembur).toBe(false);
    expect(hasil.opsi[1].tuas[0]).toMatchObject({ kode: "L6", jumlahUnit: 40, biaya: 320_000 });
    expect(hasil.opsi[2].pakaiLembur).toBe(true);
    expect(hasil.opsi[2].biaya).toBe(150_000);
  });

  it("Dominasi & tie-break ID mitra: lebih murah mendominasi yang mahal; seri di biaya & unit diurutkan deterministik menurut ID mitra tanpa tergantung urutan input", () => {
    const mitraMahal: TawaranMitraInput = {
      id: "mitra-a-mahal",
      nama: "Mitra Mahal",
      jumlah: 200,
      tanggalSiap: "2026-12-03",
      batasSiap: "setelah_produksi",
      hargaPerUnit: 12_000,
    };
    const mitraSeri1: TawaranMitraInput = {
      id: "mitra-b",
      nama: "Mitra B",
      jumlah: 150,
      tanggalSiap: "2026-12-03",
      batasSiap: "setelah_produksi",
      hargaPerUnit: 8_000,
    };
    const mitraSeri2: TawaranMitraInput = {
      id: "mitra-d",
      nama: "Mitra D",
      jumlah: 200,
      tanggalSiap: "2026-12-03",
      batasSiap: "setelah_produksi",
      hargaPerUnit: 8_000,
    };
    const mitraDuplikat: TawaranMitraInput = { ...mitraSeri1 };

    const hasilUrut1 = cariJalanAman(
      buatInputMDemo({
        tuasDiizinkan: [],
        tawaranMitra: [mitraMahal, mitraSeri2, mitraSeri1, mitraDuplikat],
      }),
    );
    const hasilUrut2 = cariJalanAman(
      buatInputMDemo({
        tuasDiizinkan: [],
        tawaranMitra: [mitraSeri1, mitraMahal, mitraSeri2],
      }),
    );

    expect(hasilUrut1).toEqual(hasilUrut2);
    expect(hasilUrut1.status).toBe("aman");
    // mitraMahal dibuang oleh dominasi, mitraDuplikat dideduplikasi; mitra-b & mitra-d keduanya dipertahankan berurutan ID
    expect(hasilUrut1.opsi).toHaveLength(2);
    expect(
      hasilUrut1.opsi.map((o) => (o.tuas[0].kode === "L6" ? o.tuas[0].idMitra : "")),
    ).toEqual(["mitra-b", "mitra-d"]);
  });

  it("Perbandingan slot siap mitra: sore hari yang sama tidak cukup untuk tenggat pagi; pagi cukup untuk pagi & sore; tanggal di luar horizon tetap valid", () => {
    expect(
      bandingkanSlotTanggal("2026-12-03", "sebelum_produksi", "2026-12-03", "setelah_produksi"),
    ).toBeLessThan(0);
    expect(
      bandingkanSlotTanggal("2026-12-03", "setelah_produksi", "2026-12-03", "setelah_produksi"),
    ).toBe(0);
    expect(
      bandingkanSlotTanggal("2026-12-04", "sebelum_produksi", "2026-12-03", "setelah_produksi"),
    ).toBeGreaterThan(0);

    // Tenggat Kamis PAGI (sebelum_produksi, e_0 = Rabu = 2): kapasitas lokal Sel+Rab = 280, terburuk 240. Minta 300.
    const inputKamisPagi = buatInputMDemo({
      sisaSerah: 300,
      minimumWajib: 300,
      tenggat: [{ hari: 3, batas: "sebelum_produksi", jumlah: 300 }],
      tuasDiizinkan: [],
    });

    // Mitra siap Kamis SORE -> terlambat untuk Kamis PAGI!
    const terlambat = cariJalanAman({
      ...inputKamisPagi,
      tawaranMitra: [
        {
          id: "m-sore",
          nama: "Mitra Sore",
          jumlah: 100,
          tanggalSiap: "2026-12-03",
          batasSiap: "setelah_produksi",
          hargaPerUnit: 5_000,
        },
      ],
    });
    expect(terlambat.status).toBe("ditahan");
    expect(terlambat.ditahan!.alasan).toBe("tidak_mungkin");

    // Mitra siap Kamis PAGI -> tepat waktu, butuh 60 (300 - 240 = 60)
    const tepatPagi = cariJalanAman({
      ...inputKamisPagi,
      tawaranMitra: [
        {
          id: "m-pagi",
          nama: "Mitra Pagi",
          jumlah: 100,
          tanggalSiap: "2026-12-03",
          batasSiap: "sebelum_produksi",
          hargaPerUnit: 5_000,
        },
      ],
    });
    expect(tepatPagi.status).toBe("aman");
    expect(tepatPagi.opsi[0].tuas[0]).toMatchObject({
      kode: "L6",
      idMitra: "m-pagi",
      jumlahUnit: 60,
      biaya: 300_000,
    });

    // Mitra siap Minggu 2026-11-29 (tanggal di luar input.hari) -> dianggap sudah siap sebelum semua tenggat
    const luarHorizon = cariJalanAman({
      ...inputKamisPagi,
      tawaranMitra: [
        {
          id: "m-minggu",
          nama: "Mitra Minggu",
          jumlah: 100,
          tanggalSiap: "2026-11-29",
          batasSiap: "setelah_produksi",
          hargaPerUnit: 5_000,
        },
      ],
    });
    expect(luarHorizon.status).toBe("aman");
    expect(luarHorizon.opsi[0].tuas[0]).toMatchObject({ kode: "L6", jumlahUnit: 60 });
  });

  it("Dua tenggat: mitra yang hanya siap untuk tenggat 2 tidak memperbaiki tenggat 1, namun memperbaiki tenggat 2 tanpa mengurangi pasokan tenggat 1", () => {
    // T0 Kamis sore = 400 (rapuh, terburuk lokal 360), T1 Jumat sore = 100 (aman)
    // Mitra siap Jumat sore -> tidak bisa menolong T0!
    const gagalT0 = cariJalanAman(
      buatInputMDemo({
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 400 },
          { hari: 4, batas: "setelah_produksi", jumlah: 100 },
        ],
        aturanSerah: "bertahap",
        minimumWajib: 340,
        tuasDiizinkan: [],
        tawaranMitra: [
          {
            id: "m-jumat",
            nama: "Mitra Jumat",
            jumlah: 200,
            tanggalSiap: "2026-12-04",
            batasSiap: "setelah_produksi",
            hargaPerUnit: 7_000,
          },
        ],
      }),
    );
    expect(gagalT0.status).toBe("ditahan");
    expect(gagalT0.ditahan!.alasan).toBe("tidak_mungkin");

    // T0 Kamis sore = 300 (aman lokal, terburuk 360), T1 Jumat sore = 200 (kapasitas Jumat diperkecil ke 100 -> total Sel..Jum = 500, terburuk 460 < 500!)
    // Mitra siap Jumat sore kuota 400 (> q_1 = 200) -> x tetap dibatasi q_1=200 sehingga T0 tidak pernah kekurangan; minimal x = 40!
    const suksesT1 = cariJalanAman(
      buatInputMDemo({
        bebas: [
          [300, 300, 300, 300, 300],
          [120, 140, 140, 120, 100], // total Sel..Jum = 500, terburuk 460
          [300, 300, 300, 300, 300],
        ],
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 300 },
          { hari: 4, batas: "setelah_produksi", jumlah: 200 },
        ],
        aturanSerah: "bertahap",
        minimumWajib: 300,
        tuasDiizinkan: [],
        tawaranMitra: [
          {
            id: "m-jumat",
            nama: "Mitra Jumat",
            jumlah: 400,
            tanggalSiap: "2026-12-04",
            batasSiap: "setelah_produksi",
            hargaPerUnit: 7_000,
          },
        ],
      }),
    );
    expect(suksesT1.status).toBe("aman");
    expect(suksesT1.opsi).toHaveLength(1);
    expect(suksesT1.opsi[0].tuas[0]).toMatchObject({
      kode: "L6",
      idMitra: "m-jumat",
      jumlahUnit: 40,
      biaya: 280_000,
    });
    // T0 hanya memakai kapasitas lokal (kontribusi mitra 0 di T0), T1 memakai lokal + 40 mitra
    expect(suksesT1.opsi[0].kartuBukti.baris[0].siapTerburuk).toBe(360);
    expect(suksesT1.opsi[0].kartuBukti.baris[1].siapTerburuk).toBe(500);
  });

  it("stokJadi > 0 membatasi x <= P = N - F; kuota 0 atau < batch diabaikan; 100% mitra menghasilkan reservasi lokal 0", () => {
    // N=500, F=100 (P=400), terburuk lokal Kamis 360 -> butuh 40 dari mitra (100 + 360 + 40 = 500)
    const denganStok = cariJalanAman(
      buatInputMDemo({
        stokJadi: 100,
        tuasDiizinkan: [],
        tawaranMitra: [
          { ...TAWARAN_MITRA_B, id: "m-kosong", jumlah: 0 },
          { ...TAWARAN_MITRA_B, id: "m-kecil", jumlah: 15 }, // < batch 20
          { ...TAWARAN_MITRA_B, id: "m-cukup", jumlah: 500 },
        ],
      }),
    );
    expect(denganStok.status).toBe("aman");
    expect(denganStok.opsi).toHaveLength(1);
    expect(denganStok.opsi[0].tuas[0]).toMatchObject({
      kode: "L6",
      idMitra: "m-cukup",
      jumlahUnit: 40,
    });
    expect(denganStok.opsi[0].reservasi.perTahap["jahit"].totalNominal).toBe(360);

    // 100% mitra (P_lokal = 0) dan mitra siap setelah lokal selesai -> reservasi lokal 0, tanggalSemuaSiap ikut slot mitra
    const penuhMitra = cariJalanAman({
      hariIni: "2026-11-27",
      hari: ["2026-11-30", "2026-12-03"], // 0: Sen, 1: Kam (tanggal 2026-12-02 di luar hari)
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      bebas: [[0, 0]],
      sisaSerah: 40,
      stokJadi: 0,
      mulaiProduksi: 0,
      tenggat: [{ hari: 1, batas: "setelah_produksi", jumlah: 40 }],
      aturanSerah: "wajib_lengkap",
      kelipatanBatch: 20,
      minimumWajib: 40,
      delta: { jahit: 20 },
      gamma: 1,
      tuasDiizinkan: [],
      tawaranMitra: [
        {
          id: "m-luar",
          nama: "Mitra Luar Hari",
          jumlah: 60,
          tanggalSiap: "2026-12-02",
          batasSiap: "setelah_produksi",
          hargaPerUnit: 5_000,
        },
      ],
    });
    expect(penuhMitra.status).toBe("aman");
    expect(penuhMitra.opsi[0].tuas[0]).toMatchObject({ kode: "L6", jumlahUnit: 40 });
    expect(penuhMitra.opsi[0].reservasi.perTahap["jahit"].totalReservasi).toBe(0);
    expect(penuhMitra.opsi[0].tanggalSemuaSiapNominal).toEqual({
      status: "siap",
      indeksHari: -1,
      tanggal: "2026-12-02",
      batas: "setelah_produksi",
      slot: "sore",
    });
  });

  it("Uji batas atas dengan L6: gabungan L4 + L6 lolos -> belum_ditemukan; batas kelipatan batch dipatuhi; minimumWajib gagal tetap ditolak", () => {
    // M-DEMO + L4 (maks 480) + Mitra B 100 (maks 460): masing-masing gagal, gabungan lolos -> belum_ditemukan
    const gabunganLolos = cariJalanAman(
      buatInputMDemo({
        tawaranMitra: [{ ...TAWARAN_MITRA_B, jumlah: 100 }],
      }),
    );
    expect(gabunganLolos.status).toBe("ditahan");
    expect(gabunganLolos.ditahan!.alasan).toBe("belum_ditemukan");
    expect(gabunganLolos.ditahan!.kandidatTerbaik).not.toBeNull();

    // N=50, b=20, lokal=0, kuota=60: kelipatan batch maks = 40 < 50 -> tidak_mungkin
    const bukanKelipatan = cariJalanAman({
      hariIni: "2026-11-30",
      hari: ["2026-11-30"],
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      bebas: [[0]],
      sisaSerah: 50,
      stokJadi: 0,
      mulaiProduksi: 0,
      tenggat: [{ hari: 0, batas: "setelah_produksi", jumlah: 50 }],
      aturanSerah: "wajib_lengkap",
      kelipatanBatch: 20,
      minimumWajib: 50,
      delta: {},
      gamma: 1,
      tuasDiizinkan: [],
      tawaranMitra: [
        {
          id: "m1",
          nama: "Mitra 1",
          jumlah: 60,
          tanggalSiap: "2026-11-30",
          batasSiap: "setelah_produksi",
          hargaPerUnit: 1_000,
        },
      ],
    });
    expect(bukanKelipatan.status).toBe("ditahan");
    expect(bukanKelipatan.ditahan!.alasan).toBe("tidak_mungkin");
    expect(bukanKelipatan.ditahan!.siapTerburukMaksimum).toBe(40);

    // Dua tenggat dengan dua mitra (satu di T0, satu hanya di T1) di uji batas atas
    const duaMitraBatasAtas = cariJalanAman(
      buatInputMDemo({
        bebas: [
          [300, 300, 300, 300, 300],
          [0, 100, 100, 100, 40], // Sel..Kam=300 (terburuk 260), Sel..Jum=340 (terburuk 300)
          [300, 300, 300, 300, 300],
        ],
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 320 },
          { hari: 4, batas: "setelah_produksi", jumlah: 180 },
        ],
        aturanSerah: "bertahap",
        minimumWajib: 320,
        tuasDiizinkan: [],
        tawaranMitra: [
          {
            id: "m-kamis",
            nama: "Mitra Kamis",
            jumlah: 80,
            tanggalSiap: "2026-12-03",
            batasSiap: "setelah_produksi",
            hargaPerUnit: 5_000,
          },
          {
            id: "m-jumat",
            nama: "Mitra Jumat",
            jumlah: 140,
            tanggalSiap: "2026-12-04",
            batasSiap: "setelah_produksi",
            hargaPerUnit: 5_000,
          },
        ],
      }),
    );
    // Satu mitra tidak cukup (m-kamis -> T1 terburuk 380 < 500; m-jumat -> T0 terburuk 260 < 320),
    // namun gabungan keduanya (80 di T0 + 140 di T1) cukup -> belum_ditemukan!
    expect(duaMitraBatasAtas.status).toBe("ditahan");
    expect(duaMitraBatasAtas.ditahan!.alasan).toBe("belum_ditemukan");

    // Jika minimumWajib tidak dipenuhi tenggat[0] asli, L6 tidak boleh meloloskannya
    const gagalMinimum = cariJalanAman(
      buatInputMDemo({
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 200 },
          { hari: 4, batas: "setelah_produksi", jumlah: 300 },
        ],
        aturanSerah: "bertahap",
        minimumWajib: 300,
        tuasDiizinkan: [],
        tawaranMitra: [TAWARAN_MITRA_B],
      }),
    );
    expect(gagalMinimum.status).toBe("ditahan");

    // Duplikat id tawaran yang sama (100 + 100) tidak boleh dihitung ganda di uji batas atas
    const duplikatIdBatasAtas = cariJalanAman(
      buatInputMDemo({
        tuasDiizinkan: [],
        tawaranMitra: [
          { ...TAWARAN_MITRA_B, jumlah: 100 },
          { ...TAWARAN_MITRA_B, jumlah: 100 },
        ],
      }),
    );
    expect(duplikatIdBatasAtas.status).toBe("ditahan");
    expect(duplikatIdBatasAtas.ditahan!.alasan).toBe("tidak_mungkin");
    expect(duplikatIdBatasAtas.ditahan!.siapTerburukMaksimum).toBe(460);
  });

  it("Validasi menolak tawaranMitra yang tidak valid (bukan array, id/nama kosong, jumlah/harga negatif/pecahan, tanggal/batas invalid)", () => {
    const cekKode = (tawaranMitra: unknown, kode: string) => {
      const res = validasiInputMesin(
        buatInputMDemo({ tawaranMitra: tawaranMitra as TawaranMitraInput[] }),
      );
      expect(res.valid).toBe(false);
      if (!res.valid) {
        expect(res.galat.some((g) => g.kode === kode)).toBe(true);
      }
    };

    cekKode("bukan-array", "TAWARAN_MITRA_TIDAK_VALID");
    cekKode([null], "TAWARAN_MITRA_TIDAK_VALID");
    cekKode([{ ...TAWARAN_MITRA_B, id: "  " }], "TAWARAN_MITRA_TIDAK_VALID");
    cekKode([{ ...TAWARAN_MITRA_B, nama: "" }], "TAWARAN_MITRA_TIDAK_VALID");
    cekKode([{ ...TAWARAN_MITRA_B, jumlah: -10 }], "JUMLAH_NEGATIF");
    cekKode([{ ...TAWARAN_MITRA_B, jumlah: 10.5 }], "JUMLAH_PECAHAN");
    cekKode([{ ...TAWARAN_MITRA_B, tanggalSiap: "2026-02-30" }], "TANGGAL_TIDAK_VALID");
    cekKode(
      [{ ...TAWARAN_MITRA_B, batasSiap: "siang" as never }],
      "TAWARAN_MITRA_TIDAK_VALID",
    );
    cekKode([{ ...TAWARAN_MITRA_B, hargaPerUnit: -100 }], "JUMLAH_NEGATIF");
    cekKode([{ ...TAWARAN_MITRA_B, hargaPerUnit: 8000.5 }], "JUMLAH_PECAHAN");

    expect(validasiInputMesin(buatInputMDemo({ tawaranMitra: [] })).valid).toBe(true);
    expect(
      validasiInputMesin(buatInputMDemo({ tawaranMitra: [TAWARAN_MITRA_B] })).valid,
    ).toBe(true);
  });
});
