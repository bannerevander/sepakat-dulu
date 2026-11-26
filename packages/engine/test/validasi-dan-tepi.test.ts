import { describe, expect, it } from "vitest";
import {
  GalatValidasiMesin,
  cariJalanAman,
  hitungSiap,
  hitungSisaSerah,
  kanonikalisasiJson,
  kunciMingguSenin,
  parseTanggalLokal,
  sha256Hex,
  ujiJanji,
  validasiInputHitungSiap,
  validasiInputMesin,
  type InputMesin,
  type ProfilYurisdiksi,
} from "../src/index";

function inputDasar(timpa: Partial<InputMesin> = {}): InputMesin {
  return {
    hariIni: "2026-11-27",
    hari: [
      "2026-11-30", // 0: Sen
      "2026-12-01", // 1: Sel
      "2026-12-02", // 2: Rab
      "2026-12-03", // 3: Kam
      "2026-12-04", // 4: Jum
    ],
    tahap: [
      { kunci: "potong", nama: "Potong", lagHari: 0 },
      { kunci: "jahit", nama: "Jahit", lagHari: 0 },
    ],
    bebas: [
      [300, 300, 300, 300, 300],
      [120, 140, 140, 120, 160],
    ],
    sisaSerah: 500,
    stokJadi: 0,
    mulaiProduksi: 1,
    tenggat: [
      { hari: 3, batas: "setelah_produksi", jumlah: 400 },
      { hari: 4, batas: "setelah_produksi", jumlah: 100 },
    ],
    aturanSerah: "bertahap",
    kelipatanBatch: 20,
    minimumWajib: 340,
    delta: { jahit: 40 },
    gamma: 1,
    tuasDiizinkan: [],
    ...timpa,
  };
}

describe("Kalender murni & sidik jari JCS/SHA-256", () => {
  it("parseTanggalLokal memvalidasi tahun kabisat, bulan 30 hari, dan format tidak valid", () => {
    expect(parseTanggalLokal("2024-02-29")).not.toBeNull(); // kabisat
    expect(parseTanggalLokal("2000-02-29")).not.toBeNull(); // kabisat abad
    expect(parseTanggalLokal("1900-02-29")).toBeNull(); // bukan kabisat
    expect(parseTanggalLokal("2026-02-29")).toBeNull(); // bukan kabisat
    expect(parseTanggalLokal("2026-04-31")).toBeNull(); // April 30 hari
    expect(parseTanggalLokal("2026-04-30")).not.toBeNull();
    expect(parseTanggalLokal("2026-13-01")).toBeNull();
    expect(parseTanggalLokal("2026-00-10")).toBeNull();
    expect(parseTanggalLokal("2026-01-00")).toBeNull();
    expect(parseTanggalLokal("bukan-tanggal")).toBeNull();
    expect(parseTanggalLokal(123 as unknown as string)).toBeNull();
  });

  it("kunciMingguSenin mengelompokkan Senin–Minggu secara tepat termasuk lintas bulan dan tahun", () => {
    expect(kunciMingguSenin("2026-11-30")).toBe("2026-11-30"); // Senin
    expect(kunciMingguSenin("2026-12-06")).toBe("2026-11-30"); // Minggu minggu yang sama
    expect(kunciMingguSenin("2026-12-07")).toBe("2026-12-07"); // Senin berikutnya
    expect(kunciMingguSenin("2026-01-01")).toBe("2025-12-29"); // Kamis 1 Jan 2026 -> Senin 29 Des 2025
    expect(kunciMingguSenin("1969-12-31")).toBe("1969-12-29"); // sebelum epoch 1970
    expect(() => kunciMingguSenin("invalid")).toThrow();
  });

  it("sha256Hex cocok dengan vektor resmi FIPS 180-4 & kanonikalisasiJson mengurutkan kunci + UTF-8 multi-byte", () => {
    // Vektor resmi NIST FIPS 180-4 untuk "" dan "abc"
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    // Uji UTF-8 2-byte (é), 3-byte (Rp/€), 4-byte (✅ / surrogate pair)
    expect(sha256Hex("Sepakat é € 🚀")).toMatch(/^[0-9a-f]{64}$/);

    // Urutan kunci berbeda -> hasil kanonik & hash identik (prinsip AT-22)
    const j1 = kanonikalisasiJson({ b: 1, a: [true, null, -0, undefined], c: "ok", d: undefined });
    const j2 = kanonikalisasiJson({ c: "ok", a: [true, null, 0, undefined], b: 1 });
    expect(j1).toBe(j2);
    expect(sha256Hex(j1)).toBe(sha256Hex(j2));
    expect(kanonikalisasiJson(undefined)).toBe("null");
    expect(() => kanonikalisasiJson(Number.NaN)).toThrow();
  });
});

describe("Validasi lengkap InputMesin dan GalatValidasiMesin", () => {
  it("menolak horizon kosong/terlalu panjang, tanggal invalid, jenisHari mismatch", () => {
    const cekKode = (input: InputMesin, kode: string) => {
      const res = validasiInputMesin(input);
      expect(res.valid).toBe(false);
      if (!res.valid) {
        expect(res.galat.some((g) => g.kode === kode)).toBe(true);
      }
    };

    cekKode(inputDasar({ hariIni: "tidak-valid" }), "TANGGAL_TIDAK_VALID");
    cekKode(inputDasar({ hari: [], bebas: [[], []] }), "HORIZON_KOSONG");
    cekKode(
      inputDasar({
        hari: Array.from({ length: 32 }, (_, i) =>
          i < 31 ? `2026-01-${String(i + 1).padStart(2, "0")}` : "2026-02-01",
        ),
      }),
      "HORIZON_TERLALU_PANJANG",
    );
    cekKode(
      inputDasar({ hari: ["2026-11-30", "invalid", "2026-12-02", "2026-12-03", "2026-12-04"] }),
      "TANGGAL_TIDAK_VALID",
    );
    cekKode(inputDasar({ jenisHari: ["kerja", "kerja"] }), "JENIS_HARI_TIDAK_COCOK");
    cekKode(
      inputDasar({
        jenisHari: ["kerja", "aneh" as never, "kerja", "kerja", "kerja"],
      }),
      "JENIS_HARI_TIDAK_COCOK",
    );
  });

  it("menolak tahap, bebas, ekstra, stok, batch, gamma, delta, minimumWajib, tenggat, profil, dan tuas tidak valid", () => {
    const cekKode = (input: InputMesin, kode: string) => {
      const res = validasiInputMesin(input);
      expect(res.valid).toBe(false);
      if (!res.valid) {
        expect(res.galat.some((g) => g.kode === kode)).toBe(true);
      }
    };

    cekKode(inputDasar({ tahap: [] }), "TAHAP_TIDAK_VALID");
    cekKode(
      inputDasar({
        tahap: [
          { kunci: "", nama: "A", lagHari: 0 },
          { kunci: "jahit", nama: "B", lagHari: 0 },
        ],
      }),
      "TAHAP_TIDAK_VALID",
    );
    cekKode(
      inputDasar({
        tahap: [
          { kunci: "jahit", nama: "A", lagHari: 0 },
          { kunci: "jahit", nama: "B", lagHari: 0 },
        ],
      }),
      "TAHAP_DUPLIKAT",
    );
    cekKode(
      inputDasar({
        tahap: [
          { kunci: "potong", nama: "A", lagHari: 0 },
          { kunci: "jahit", nama: "B", lagHari: 2 as never },
        ],
      }),
      "LAG_TIDAK_VALID",
    );
    cekKode(inputDasar({ bebas: [[100, 100, 100, 100, 100]] }), "DIMENSI_BEBAS_TIDAK_COCOK");
    cekKode(
      inputDasar({ bebas: [[100], [100, 100, 100, 100, 100]] }),
      "DIMENSI_BEBAS_TIDAK_COCOK",
    );
    cekKode(
      inputDasar({ bebas: [[100.5, 100, 100, 100, 100], [100, 100, 100, 100, 100]] }),
      "JUMLAH_PECAHAN",
    );
    cekKode(inputDasar({ ekstra: [[0, 0, 0, 0, 0]] }), "DIMENSI_EKSTRA_TIDAK_COCOK");
    cekKode(
      inputDasar({ ekstra: [[0], [0, 0, 0, 0, 0]] }),
      "DIMENSI_EKSTRA_TIDAK_COCOK",
    );
    cekKode(inputDasar({ stokJadi: 600 }), "STOK_MELEBIHI_SISA_SERAH");
    cekKode(inputDasar({ mulaiProduksi: 9 }), "MULAI_PRODUKSI_TIDAK_VALID");
    cekKode(inputDasar({ kelipatanBatch: 0 }), "BATCH_TIDAK_VALID");
    cekKode(inputDasar({ gamma: 2 as never }), "GAMMA_TIDAK_VALID");
    cekKode(inputDasar({ delta: { jahit: -5 } }), "JUMLAH_NEGATIF");
    cekKode(inputDasar({ minimumWajib: 600 }), "MINIMUM_WAJIB_TIDAK_VALID");
    cekKode(inputDasar({ tenggat: [] }), "TENGGAT_KOSONG");
    cekKode(
      inputDasar({
        tenggat: [
          { hari: 2, batas: "setelah_produksi", jumlah: 200 },
          { hari: 3, batas: "setelah_produksi", jumlah: 200 },
          { hari: 4, batas: "setelah_produksi", jumlah: 100 },
        ],
      }),
      "TENGGAT_TERLALU_BANYAK",
    );
    cekKode(
      inputDasar({ tenggat: [{ hari: 9, batas: "setelah_produksi", jumlah: 500 }] }),
      "TENGGAT_HARI_TIDAK_VALID",
    );
    cekKode(
      inputDasar({ tenggat: [{ hari: 3, batas: "siang" as never, jumlah: 500 }] }),
      "TENGGAT_HARI_TIDAK_VALID",
    );
    cekKode(
      inputDasar({
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 0 },
          { hari: 4, batas: "setelah_produksi", jumlah: 500 },
        ],
      }),
      "TENGGAT_JUMLAH_TIDAK_POSITIF",
    );
    cekKode(
      inputDasar({
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 200 },
          { hari: 3, batas: "setelah_produksi", jumlah: 300 },
        ],
      }),
      "TENGGAT_SLOT_SAMA",
    );
    cekKode(
      inputDasar({
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 200 },
          { hari: 4, batas: "setelah_produksi", jumlah: 200 },
        ],
      }),
      "TOTAL_TENGGAT_TIDAK_COCOK",
    );
    cekKode(
      inputDasar({
        profilYurisdiksi: {
          kode: "XX",
          batasLembur: { hari: -1, minggu: null, bulan: null, kuartal: null, tahun: null },
          ambangKonsumsiJam: null,
        },
      }),
      "PROFIL_YURISDIKSI_TIDAK_VALID",
    );
    cekKode(
      inputDasar({
        tuasDiizinkan: [
          { kode: "L1", biayaSerahKedua: -100, tenggatKedua: { hari: 99, batas: "setelah_produksi" } },
        ],
      }),
      "TUAS_TIDAK_VALID",
    );
    cekKode(
      inputDasar({ tuasDiizinkan: [{ kode: "L2", batasTanggalPalingAwal: "invalid" }] }),
      "TANGGAL_TIDAK_VALID",
    );
    cekKode(
      inputDasar({ tuasDiizinkan: [{ kode: "L3", indeksTenggat: 5, maksSlot: 0 }] }),
      "TUAS_TIDAK_VALID",
    );
    cekKode(
      inputDasar({
        tuasDiizinkan: [
          {
            kode: "L4",
            kebijakan: [
              {
                kunciTahap: "",
                unitPerJam: -1,
                jamPerHari: 2,
                jamPerMinggu: 10,
                sisaJamHari: undefined as never,
                sisaJamMinggu: [10],
                tarifJamPertama: 1000,
                tarifJamBerikutnya: 1000,
              },
            ],
          },
        ],
      }),
      "KEBIJAKAN_LEMBUR_TIDAK_VALID",
    );

    // Validasi helper hitungSiap dan GalatValidasiMesin fallback
    expect(validasiInputHitungSiap(inputDasar()).valid).toBe(true);
    expect(() => hitungSiap(inputDasar({ stokJadi: -5 }))).toThrowError(GalatValidasiMesin);
    expect(hitungSisaSerah(100, 100)).toBe(0);
    const errKosong = new GalatValidasiMesin([]);
    expect(errKosong.kode).toBe("TUAS_TIDAK_VALID");
  });
});

describe("Skenario lanjutan cariJalanAman (L1 1-tenggat, L2/L3 batas, L4 multi-periode, dominasi)", () => {
  it("L1 dari 1 tenggat dengan tenggatKedua baru, biaya serah kedua, dan N bukan kelipatan batch", () => {
    const hasil = cariJalanAman(
      inputDasar({
        sisaSerah: 410,
        kelipatanBatch: 20,
        minimumWajib: 340,
        tenggat: [{ hari: 3, batas: "setelah_produksi", jumlah: 410 }],
        tuasDiizinkan: [
          {
            kode: "L1",
            biayaSerahKedua: 50_000,
            tenggatKedua: { hari: 4, batas: "setelah_produksi" },
          },
        ],
      }),
    );

    expect(hasil.status).toBe("aman");
    expect(hasil.opsi).toHaveLength(1);
    const opsi = hasil.opsi[0];
    expect(opsi.biaya).toBe(50_000);
    expect(opsi.tenggat.map((t) => t.jumlah)).toEqual([360, 50]);
    expect(opsi.tuas[0]).toMatchObject({
      kode: "L1",
      tenggatKeduaBaru: true,
      jumlahUnit: 50,
      biaya: 50_000,
    });
  });

  it("L2 menghormati batasTanggalPalingAwal dan L3 melompati hari libur serta menghormati maksSlot dan urutan tenggat", () => {
    const hasil = cariJalanAman({
      hariIni: "2026-11-27",
      hari: [
        "2026-11-30", // 0: Sen (kerja)
        "2026-12-01", // 1: Sel (kerja, R awal)
        "2026-12-02", // 2: Rab (libur)
        "2026-12-03", // 3: Kam (kerja)
        "2026-12-04", // 4: Jum (kerja)
      ],
      jenisHari: ["kerja", "kerja", "libur", "kerja", "kerja"],
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      bebas: [[100, 100, 0, 100, 100]],
      sisaSerah: 200,
      stokJadi: 0,
      mulaiProduksi: 1,
      tenggat: [
        { hari: 1, batas: "setelah_produksi", jumlah: 160 },
        { hari: 4, batas: "setelah_produksi", jumlah: 40 },
      ],
      aturanSerah: "bertahap",
      kelipatanBatch: 20,
      minimumWajib: 160,
      delta: {},
      gamma: 1,
      tuasDiizinkan: [
        // batasTanggalPalingAwal = Selasa -> L2 tidak bisa maju ke Senin
        { kode: "L2", batasTanggalPalingAwal: "2026-12-01" },
        // L3 melompati Rabu (libur) ke Kamis pagi (slot 1), lalu Kamis sore (slot 2) -> siap 200!
        { kode: "L3", indeksTenggat: 0, maksSlot: 3 },
      ],
    });

    expect(hasil.status).toBe("aman");
    expect(hasil.opsi).toHaveLength(1);
    expect(hasil.opsi[0].tuas[0]).toMatchObject({
      kode: "L3",
      indeksTenggat: 0,
      mundurSlot: 2,
      hariBaru: 3,
      batasBaru: "setelah_produksi",
    });
  });

  it("Profil yurisdiksi dengan batas bulan/kuartal/tahun (NFR-I-04) & L4 nonaktif/unitPerJam=0/jamTerpakaiHari", () => {
    const profilKetat: ProfilYurisdiksi = {
      kode: "CUSTOM",
      batasLembur: { hari: 4, minggu: 10, bulan: 2, kuartal: 2, tahun: 2 },
      ambangKonsumsiJam: 4,
    };

    const hasil = cariJalanAman(
      inputDasar({
        profilYurisdiksi: profilKetat,
        tuasDiizinkan: [
          {
            kode: "L4",
            kebijakan: [
              {
                kunciTahap: "potong",
                aktif: false,
                unitPerJam: 20,
                jamPerHari: 2,
                jamPerMinggu: 10,
                sisaJamHari: [2, 2, 2, 2, 2],
                sisaJamMinggu: [10, 10, 10, 10, 10],
                tarifJamPertama: 50_000,
                tarifJamBerikutnya: 50_000,
              },
              {
                kunciTahap: "jahit",
                unitPerJam: 20,
                jamPerHari: 2,
                jamPerMinggu: 10,
                sisaJamHari: [2, 2, 2, 2, 2],
                sisaJamMinggu: [10, 10, 10, 10, 10],
                jamTerpakaiHari: [0, 0, 0, 0, 0],
                sisaJamBulan: [2, 2, 2, 2, 2],
                sisaJamKuartal: [2, 2, 2, 2, 2],
                sisaJamTahun: [2, 2, 2, 2, 2],
                tarifJamPertama: 75_000,
                tarifJamBerikutnya: 75_000,
              },
            ],
          },
        ],
      }),
    );

    expect(hasil.status).toBe("aman");
    expect(hasil.opsi[0].tuas[0]).toMatchObject({ kode: "L4", totalJam: 2 });

    // Jika batas bulan = 1 jam, L4 mentok di 1 jam (tidak cukup, butuh 2 jam) -> ditahan
    const hasilMentokBulan = cariJalanAman(
      inputDasar({
        profilYurisdiksi: {
          kode: "CUSTOM",
          batasLembur: { hari: 4, minggu: 10, bulan: 1, kuartal: 1, tahun: 1 },
          ambangKonsumsiJam: 4,
        },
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
      }),
    );
    expect(hasilMentokBulan.status).toBe("ditahan");
    expect(hasilMentokBulan.ditahan!.alasan).toBe("belum_ditemukan");
    expect(hasilMentokBulan.ditahan!.kandidatTerbaik).not.toBeNull();
  });

  it("Tenggat hari=0 sebelum_produksi (e_m = -1) dan stokJadi === sisaSerah ditangani bersih", () => {
    const hasilStokPenuh = ujiJanji({
      hariIni: "2026-11-30",
      hari: ["2026-11-30"],
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      bebas: [[0]],
      sisaSerah: 50,
      stokJadi: 50,
      mulaiProduksi: 0,
      tenggat: [{ hari: 0, batas: "sebelum_produksi", jumlah: 50 }],
      aturanSerah: "wajib_lengkap",
      kelipatanBatch: 10,
      minimumWajib: 50,
      delta: { jahit: 40 },
      gamma: 1,
      tuasDiizinkan: [],
    });

    expect(hasilStokPenuh.status).toBe("aman");
    expect(hasilStokPenuh.kartuBukti!.baris[0].indeksEfektif).toBe(-1);
    expect(hasilStokPenuh.kartuBukti!.baris[0].siapNominal).toBe(50);
    expect(hasilStokPenuh.tanggalSemuaSiapNominal).toMatchObject({
      status: "siap",
      batas: "sebelum_produksi",
      slot: "pagi",
    });
  });

  it("tanggalSemuaSiapTerburuk menguji skenario hari apes SETELAH tenggat asli (§8.4)", () => {
    // Tenggat Kamis minta 400 (gagal, hanya siap 200), Jumat punya kapasitas 300, delta 60 -> Jumat nominal 500, terburuk 440 < 500 -> butuh_data_kalender
    const hasil = ujiJanji({
      hariIni: "2026-11-30",
      hari: ["2026-11-30", "2026-12-01"],
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      bebas: [[200, 300]],
      sisaSerah: 500,
      stokJadi: 0,
      mulaiProduksi: 0,
      tenggat: [{ hari: 0, batas: "setelah_produksi", jumlah: 500 }],
      aturanSerah: "wajib_lengkap",
      kelipatanBatch: 20,
      minimumWajib: 500,
      delta: { jahit: 60 },
      gamma: 1,
      tuasDiizinkan: [],
    });

    expect(hasil.status).toBe("tidak_layak");
    expect(hasil.tanggalSemuaSiapNominal).toMatchObject({
      status: "siap",
      indeksHari: 1,
      tanggal: "2026-12-01",
    });
    expect(hasil.tanggalSemuaSiapTerburuk).toEqual({
      status: "butuh_data_kalender",
      tanggalTerakhirDiketahui: "2026-12-01",
    });
  });

  it("Duplikat konfigurasi tuas & dominasi membuang opsi terdominasi dan menjaga maks 3 opsi", () => {
    // Tambah hari ke-6 (Senin berikutnya) untuk tenggat 2 agar L3 pada tenggat 1 (Kamis sore -> Jumat sore) sah tanpa tabrakan slot
    const hasil = cariJalanAman(
      inputDasar({
        hari: [
          "2026-11-30", // 0: Sen
          "2026-12-01", // 1: Sel
          "2026-12-02", // 2: Rab
          "2026-12-03", // 3: Kam
          "2026-12-04", // 4: Jum
          "2026-12-07", // 5: Sen pekan depan
        ],
        bebas: [
          [300, 300, 300, 300, 300, 300],
          [120, 140, 140, 120, 160, 140],
        ],
        tenggat: [
          { hari: 3, batas: "setelah_produksi", jumlah: 400 },
          { hari: 5, batas: "setelah_produksi", jumlah: 100 },
        ],
        tuasDiizinkan: [
          { kode: "L1" },
          { kode: "L1" }, // duplikat
          { kode: "L2" },
          { kode: "L3", indeksTenggat: 0 },
          {
            kode: "L4",
            kebijakan: [
              {
                kunciTahap: "jahit",
                unitPerJam: 20,
                jamPerHari: 2,
                jamPerMinggu: 10,
                sisaJamHari: [2, 2, 2, 2, 2, 2],
                sisaJamMinggu: [10, 10, 10, 10, 10, 10],
                tarifJamPertama: 75_000,
                tarifJamBerikutnya: 75_000,
              },
            ],
          },
        ],
      }),
    );

    expect(hasil.status).toBe("aman");
    expect(hasil.opsi).toHaveLength(3);
    // Semua tanpa lembur masuk duluan: L1, L2, L3 (L4 tergeser karena sudah 3 opsi non-lembur)
    expect(hasil.opsi.map((o) => o.tuas[0].kode)).toEqual(["L1", "L2", "L3"]);

    // Uji dominasi ketat: dua L1 identik dengan biaya berbeda -> yang lebih murah mendominasi yang mahal
    const hasilDom = cariJalanAman(
      inputDasar({
        sisaSerah: 400,
        minimumWajib: 340,
        tenggat: [{ hari: 3, batas: "setelah_produksi", jumlah: 400 }],
        tuasDiizinkan: [
          {
            kode: "L1",
            biayaSerahKedua: 100_000,
            tenggatKedua: { hari: 4, batas: "setelah_produksi" },
          },
          {
            kode: "L1",
            biayaSerahKedua: 0,
            tenggatKedua: { hari: 4, batas: "setelah_produksi" },
          },
        ],
      }),
    );
    expect(hasilDom.status).toBe("aman");
    expect(hasilDom.opsi).toHaveLength(1);
    expect(hasilDom.opsi[0].biaya).toBe(0);
  });
});
