import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  GalatValidasiMesin,
  MINIMUM_HARI_SARAN_DELTA,
  PERSENTIL_SARAN_DELTA,
  cariJalanAman,
  sarankanDelta,
  validasiInputSarankanDelta,
  type CatatanLaporHarian,
  type InputSarankanDelta,
  type JenisHari,
  type TanggalLokal,
} from "../src/index";

/**
 * 12 hari kerja (Sen–Jum) mulai Senin 2 Nov 2026 s.d. Selasa 17 Nov 2026,
 * persis mengikuti rumus seed Supabase `db/seed/demo.sql`.
 */
const TANGGAL_SEED_12_HARI: readonly TanggalLokal[] = [
  "2026-11-02", // Sen
  "2026-11-03", // Sel
  "2026-11-04", // Rab
  "2026-11-05", // Kam
  "2026-11-06", // Jum
  "2026-11-09", // Sen
  "2026-11-10", // Sel
  "2026-11-11", // Rab
  "2026-11-12", // Kam
  "2026-11-13", // Jum
  "2026-11-16", // Sen
  "2026-11-17", // Sel
];

const KEKURANGAN_AT_17 = [0, 0, 0, 0, 20, 20, 40, 40, 40, 40, 60, 0] as const;

function buatLaporanSeedAT17(): CatatanLaporHarian[] {
  return TANGGAL_SEED_12_HARI.map((tanggal, i) => ({
    tanggal,
    kunciTahap: "jahit",
    keluargaProduk: "tas",
    rencana: 140,
    aktual: 140 - KEKURANGAN_AT_17[i],
    jenisHari: "kerja",
  }));
}

/** Menghasilkan deret tanggal unik valid (Nov–Des 2026) tanpa memakai Date(). */
function buatDeretTanggalUnik(jumlah: number): TanggalLokal[] {
  const hasil: TanggalLokal[] = [];
  for (let i = 0; i < jumlah; i++) {
    if (i < 30) {
      hasil.push(`2026-11-${String(i + 1).padStart(2, "0")}`);
    } else {
      hasil.push(`2026-12-${String(i - 29).padStart(2, "0")}`);
    }
  }
  return hasil;
}

describe("Uji Penerimaan Belajar Otomatis — sarankanDelta (requirement.md §8.8, §13.3)", () => {
  it("AT-17: 12 hari kekurangan jahit seed [0,0,0,0,20,20,40,40,40,40,60,0] -> saran Δ = 40, n = 12, rentang 2–17 Nov 2026", () => {
    const hasil = sarankanDelta({
      kunciTahap: "jahit",
      keluargaProduk: "tas",
      deltaSaatIni: 40,
      laporan: buatLaporanSeedAT17(),
    });

    expect(hasil.status).toBe("ada_saran");
    expect(hasil.kunciTahap).toBe("jahit");
    expect(hasil.keluargaProduk).toBe("tas");
    expect(hasil.n).toBe(12);
    expect(hasil.minimumHari).toBe(MINIMUM_HARI_SARAN_DELTA);
    expect(hasil.jumlahDiabaikan).toBe(0);
    expect(hasil.deltaSaatIni).toBe(40);
    expect(hasil.butuhPersetujuanKepalaProduksi).toBe(true);
    expect(hasil.rentangTanggal).toEqual({
      mulai: "2026-11-02",
      akhir: "2026-11-17",
    });
    expect(hasil.kekuranganTerurut).toEqual([
      0, 0, 0, 0, 0, 20, 20, 40, 40, 40, 40, 60,
    ]);

    if (hasil.status === "ada_saran") {
      expect(hasil.persentil).toBe(PERSENTIL_SARAN_DELTA);
      // ⌈0.8 * 12⌉ = ⌈9.6⌉ = 10 -> elemen ke-10 (indeks 9) = 40
      expect(hasil.peringkatTerpilih).toBe(10);
      expect(hasil.deltaSaran).toBe(40);
      expect(hasil.selisihDariSaatIni).toBe(0);
    }
  });

  it("AT-18: tambah 3 hari [60,60,80] -> saran Δ = 60, n = 15; setelah disetujui, AT-05 berlaku pada K-DEMO", () => {
    const tambahan: CatatanLaporHarian[] = [
      { tanggal: "2026-11-18", kunciTahap: "jahit", keluargaProduk: "tas", rencana: 140, aktual: 80 },
      { tanggal: "2026-11-19", kunciTahap: "jahit", keluargaProduk: "tas", rencana: 140, aktual: 80 },
      { tanggal: "2026-11-20", kunciTahap: "jahit", keluargaProduk: "tas", rencana: 140, aktual: 60 },
    ];

    const hasil = sarankanDelta({
      kunciTahap: "jahit",
      keluargaProduk: "tas",
      deltaSaatIni: 40,
      laporan: [...buatLaporanSeedAT17(), ...tambahan],
    });

    expect(hasil.status).toBe("ada_saran");
    expect(hasil.n).toBe(15);
    expect(hasil.rentangTanggal).toEqual({
      mulai: "2026-11-02",
      akhir: "2026-11-20",
    });
    expect(hasil.kekuranganTerurut).toEqual([
      0, 0, 0, 0, 0, 20, 20, 40, 40, 40, 40, 60, 60, 60, 80,
    ]);

    if (hasil.status === "ada_saran") {
      // ⌈0.8 * 15⌉ = 12 -> elemen ke-12 (indeks 11) = 60
      expect(hasil.peringkatTerpilih).toBe(12);
      expect(hasil.deltaSaran).toBe(60);
      expect(hasil.selisihDariSaatIni).toBe(20);

      // Verifikasi integrasi AT-18 -> AT-05 saat kepala produksi menyetujui deltaSaran = 60
      const jalanAman = cariJalanAman({
        hariIni: "2026-11-27",
        hari: ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"],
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
        kelipatanBatch: 20,
        minimumWajib: 340,
        delta: { jahit: hasil.deltaSaran },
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
      });

      expect(jalanAman.status).toBe("aman");
      expect(jalanAman.opsi[0].tenggat.map((t) => t.jumlah)).toEqual([340, 160]);
      expect(jalanAman.opsi[2].tuas[0]).toMatchObject({ kode: "L4", totalJam: 3, biaya: 225_000 });
    }
  });

  it("AT-19: n = 9 -> tidak ada saran (data_kurang, kurangHari = 1); n = 0 -> rentang null; n = 10 -> tepat terbit saran", () => {
    const sembilanHari = buatLaporanSeedAT17().slice(0, 9);
    const hasil9 = sarankanDelta({
      kunciTahap: "jahit",
      keluargaProduk: "tas",
      deltaSaatIni: 40,
      laporan: sembilanHari,
    });

    expect(hasil9.status).toBe("data_kurang");
    expect(hasil9.n).toBe(9);
    expect(hasil9.deltaSaran).toBeNull();
    expect(hasil9.deltaSaatIni).toBe(40);
    expect(hasil9.rentangTanggal).toEqual({
      mulai: "2026-11-02",
      akhir: "2026-11-12",
    });
    expect(hasil9.butuhPersetujuanKepalaProduksi).toBe(true);
    if (hasil9.status === "data_kurang") {
      expect(hasil9.kurangHari).toBe(1);
    }

    const hasil0 = sarankanDelta({
      kunciTahap: "jahit",
      keluargaProduk: "tas",
      laporan: [],
    });
    expect(hasil0.status).toBe("data_kurang");
    expect(hasil0.n).toBe(0);
    expect(hasil0.deltaSaatIni).toBe(0);
    expect(hasil0.deltaSaran).toBeNull();
    expect(hasil0.rentangTanggal).toBeNull();
    if (hasil0.status === "data_kurang") {
      expect(hasil0.kurangHari).toBe(10);
    }

    // Batas tepat n = 10: kekurangan [0, 10, 20, 30, 40, 50, 60, 70, 80, 90] -> ⌈0.8 * 10⌉ = 8 -> 70
    const sepuluhHari: CatatanLaporHarian[] = buatDeretTanggalUnik(10).map((tanggal, i) => ({
      tanggal,
      rencana: 100,
      aktual: 100 - i * 10,
    }));
    const hasil10 = sarankanDelta({
      kunciTahap: "jahit",
      keluargaProduk: "tas",
      laporan: sepuluhHari,
    });
    expect(hasil10.status).toBe("ada_saran");
    if (hasil10.status === "ada_saran") {
      expect(hasil10.peringkatTerpilih).toBe(8);
      expect(hasil10.deltaSaran).toBe(70);
      expect(hasil10.selisihDariSaatIni).toBe(70);
    }
  });
});

describe("Penyaringan hari non-kerja/tanpa data, kekurangan negatif, dan validasi sarankanDelta", () => {
  it("mengabaikan hari libur, istirahat, tidak_diketahui, tanpa data (null/undefined), tahap lain, dan produk lain", () => {
    const laporan: CatatanLaporHarian[] = [
      // Sebelum dan sesudah rentang 2–17 Nov, tetapi seharusnya diabaikan sehingga rentang tetap 2–17 Nov
      { tanggal: "2026-11-01", rencana: 140, aktual: 0, jenisHari: "libur" },
      { tanggal: "2026-11-07", rencana: 140, aktual: 0, jenisHari: "istirahat" },
      { tanggal: "2026-11-08", rencana: 140, aktual: 0, jenisHari: "tidak_diketahui" },
      { tanggal: "2026-11-14", rencana: 140, aktual: 0 }, // ditandai libur di kalenderHari
      { tanggal: "2026-11-15", rencana: 140, aktual: 0, jenisHari: "kerja" }, // ditandai istirahat di kalenderHari
      { tanggal: "2026-11-18", rencana: null, aktual: 120 }, // rencana null (tanpa data)
      { tanggal: "2026-11-19", rencana: 140, aktual: null }, // aktual null (tanpa data)
      { tanggal: "2026-11-20" }, // keduanya undefined (tanpa data)
      { tanggal: "2026-11-21", kunciTahap: "potong", keluargaProduk: "tas", rencana: 300, aktual: 0 }, // tahap lain
      { tanggal: "2026-11-22", kunciTahap: "jahit", keluargaProduk: "kaos", rencana: 140, aktual: 0 }, // produk lain
      // Tanggal sama dengan data jahit/tas, tetapi tahap atau produk berbeda -> sah, bukan duplikat
      { tanggal: "2026-11-02", kunciTahap: "potong", keluargaProduk: "tas", rencana: 300, aktual: 200 },
      { tanggal: "2026-11-02", kunciTahap: "jahit", keluargaProduk: "kaos", rencana: 140, aktual: 50 },
      ...buatLaporanSeedAT17(),
    ];

    const hasil = sarankanDelta({
      kunciTahap: "jahit",
      keluargaProduk: "tas",
      deltaSaatIni: 40,
      laporan,
      kalenderHari: {
        "2026-11-14": "libur",
        "2026-11-15": "istirahat",
        "2026-11-02": "kerja",
      },
    });

    expect(hasil.status).toBe("ada_saran");
    expect(hasil.n).toBe(12);
    expect(hasil.jumlahDiabaikan).toBe(12);
    expect(hasil.rentangTanggal).toEqual({
      mulai: "2026-11-02",
      akhir: "2026-11-17",
    });
    if (hasil.status === "ada_saran") {
      expect(hasil.deltaSaran).toBe(40);
    }

    // Jika 12 baris hanya berisi 9 hari kerja + 3 libur/tanpa data -> n = 9 (data_kurang)
    const hanyaSembilanSah = sarankanDelta({
      kunciTahap: "jahit",
      keluargaProduk: "tas",
      laporan: [
        ...buatLaporanSeedAT17().slice(0, 9),
        { tanggal: "2026-11-14", rencana: 140, aktual: 40, jenisHari: "libur" },
        { tanggal: "2026-11-15", rencana: null, aktual: null },
        { tanggal: "2026-11-16", rencana: 140, aktual: null },
      ],
    });
    expect(hanyaSembilanSah.status).toBe("data_kurang");
    expect(hanyaSembilanSah.n).toBe(9);
    expect(hanyaSembilanSah.jumlahDiabaikan).toBe(3);
    expect(hanyaSembilanSah.deltaSaran).toBeNull();
  });

  it("kekurangan negatif (aktual melebihi rencana) dijepit menjadi 0", () => {
    const tanggal = buatDeretTanggalUnik(10);
    const laporan: CatatanLaporHarian[] = tanggal.map((tgl, i) => ({
      tanggal: tgl,
      rencana: 140,
      // 8 hari melampaui rencana (aktual 150..220), 2 hari kurang 30 dan 50
      aktual: i < 8 ? 150 + i * 10 : i === 8 ? 110 : 90,
    }));

    const hasil = sarankanDelta({
      kunciTahap: "jahit",
      keluargaProduk: "tas",
      deltaSaatIni: -0,
      laporan,
    });

    expect(Object.is(hasil.deltaSaatIni, 0)).toBe(true);
    expect(hasil.status).toBe("ada_saran");
    expect(hasil.kekuranganTerurut).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 30, 50]);
    if (hasil.status === "ada_saran") {
      // ⌈0.8 * 10⌉ = 8 -> elemen ke-8 adalah 0
      expect(hasil.deltaSaran).toBe(0);
    }
  });

  it("validasiInputSarankanDelta menolak input tidak valid dan melempar GalatValidasiMesin", () => {
    const cekKode = (input: InputSarankanDelta, kode: string) => {
      const res = validasiInputSarankanDelta(input);
      expect(res.valid).toBe(false);
      if (!res.valid) {
        expect(res.galat.some((g) => g.kode === kode)).toBe(true);
      }
      expect(() => sarankanDelta(input)).toThrowError(GalatValidasiMesin);
    };

    const dasar: InputSarankanDelta = {
      kunciTahap: "jahit",
      keluargaProduk: "tas",
      deltaSaatIni: 40,
      laporan: [],
    };

    cekKode({ ...dasar, kunciTahap: "   " }, "TAHAP_TIDAK_VALID");
    cekKode({ ...dasar, keluargaProduk: "" }, "TAHAP_TIDAK_VALID");
    cekKode({ ...dasar, deltaSaatIni: -10 }, "JUMLAH_NEGATIF");
    cekKode({ ...dasar, deltaSaatIni: 12.5 }, "JUMLAH_PECAHAN");
    cekKode({ ...dasar, deltaSaatIni: Number.NaN }, "JUMLAH_PECAHAN");
    cekKode({ ...dasar, laporan: null as unknown as CatatanLaporHarian[] }, "DELTA_TIDAK_VALID");
    cekKode(
      { ...dasar, kalenderHari: { "2026-02-29": "libur" } },
      "TANGGAL_TIDAK_VALID",
    );
    cekKode(
      { ...dasar, kalenderHari: { "2026-11-02": "salah" as JenisHari } },
      "JENIS_HARI_TIDAK_COCOK",
    );
    cekKode(
      { ...dasar, laporan: [{ tanggal: "bukan-tanggal", rencana: 100, aktual: 100 }] },
      "TANGGAL_TIDAK_VALID",
    );
    cekKode(
      {
        ...dasar,
        laporan: [{ tanggal: "2026-11-02", rencana: 100, aktual: 100, jenisHari: "aneh" as JenisHari }],
      },
      "JENIS_HARI_TIDAK_COCOK",
    );
    cekKode(
      { ...dasar, laporan: [{ tanggal: "2026-11-02", rencana: -1, aktual: 100 }] },
      "JUMLAH_NEGATIF",
    );
    cekKode(
      { ...dasar, laporan: [{ tanggal: "2026-11-02", rencana: 100.5, aktual: 100 }] },
      "JUMLAH_PECAHAN",
    );
    cekKode(
      { ...dasar, laporan: [{ tanggal: "2026-11-02", rencana: 100, aktual: -5 }] },
      "JUMLAH_NEGATIF",
    );
    cekKode(
      { ...dasar, laporan: [{ tanggal: "2026-11-02", rencana: 100, aktual: 99.1 }] },
      "JUMLAH_PECAHAN",
    );
    // Tanggal duplikat pada tahap & keluarga produk yang sama ditolak (cegah menggandakan 1 hari menjadi n >= 10)
    cekKode(
      {
        ...dasar,
        laporan: [
          { tanggal: "2026-11-02", rencana: 140, aktual: 100 },
          { tanggal: "2026-11-02", rencana: 140, aktual: 120 },
        ],
      },
      "TANGGAL_TIDAK_VALID",
    );

    expect(validasiInputSarankanDelta(dasar)).toEqual({ valid: true });
  });
});

describe("Property-based tests sarankanDelta (fast-check: determinisme, urutan, persentil, monoton)", () => {
  const arbCatatanAcak = fc
    .array(
      fc.record({
        rencana: fc.option(fc.integer({ min: 0, max: 500 }), { nil: null }),
        aktual: fc.option(fc.integer({ min: 0, max: 500 }), { nil: null }),
        jenisHari: fc.constantFrom<JenisHari>(
          "kerja",
          "kerja",
          "kerja",
          "kerja",
          "libur",
          "istirahat",
          "tidak_diketahui",
        ),
        kunciTahap: fc.constantFrom("jahit", "jahit", "jahit", "potong"),
        keluargaProduk: fc.constantFrom("tas", "tas", "tas", "kaos"),
      }),
      { minLength: 0, maxLength: 35 },
    )
    .map((items) => {
      const tanggal = buatDeretTanggalUnik(items.length);
      return items.map<CatatanLaporHarian>((item, i) => ({
        tanggal: tanggal[i],
        rencana: item.rencana,
        aktual: item.aktual,
        jenisHari: item.jenisHari,
        kunciTahap: item.kunciTahap,
        keluargaProduk: item.keluargaProduk,
      }));
    });

  it("INV-2 & INV-7: deterministik, bebas mutasi, dan tidak bergantung urutan input laporan", () => {
    fc.assert(
      fc.property(
        arbCatatanAcak,
        fc.integer({ min: 0, max: 200 }),
        fc.infiniteStream(fc.integer({ min: 0, max: 1_000_000 })),
        (laporan, deltaSaatIni, kunciAcak) => {
          // Acak urutan array secara deterministik dari generator fast-check
          const teracak = laporan
            .map((item) => ({ item, bobot: kunciAcak.next().value }))
            .sort((a, b) => a.bobot - b.bobot)
            .map((x) => x.item);

          const inputAsli: InputSarankanDelta = {
            kunciTahap: "jahit",
            keluargaProduk: "tas",
            deltaSaatIni,
            laporan,
          };
          const salinanJson = JSON.stringify(inputAsli);

          const hasilAsli = sarankanDelta(inputAsli);
          const hasilTeracak = sarankanDelta({
            kunciTahap: "jahit",
            keluargaProduk: "tas",
            deltaSaatIni,
            laporan: teracak,
          });
          const hasilTerbalik = sarankanDelta({
            kunciTahap: "jahit",
            keluargaProduk: "tas",
            deltaSaatIni,
            laporan: laporan.slice().reverse(),
          });

          // Tidak ada mutasi input (INV-2)
          expect(JSON.stringify(inputAsli)).toBe(salinanJson);
          // Urutan masukan tidak mengubah hasil sama sekali (INV-7)
          expect(hasilTeracak).toEqual(hasilAsli);
          expect(hasilTerbalik).toEqual(hasilAsli);
        },
      ),
      { numRuns: 150 },
    );
  });

  it("memenuhi definisi matematis persentil ke-80 nearest-rank dan batas n < 10 (§8.8)", () => {
    fc.assert(
      fc.property(arbCatatanAcak, fc.integer({ min: 0, max: 200 }), (laporan, deltaSaatIni) => {
        const hasil = sarankanDelta({
          kunciTahap: "jahit",
          keluargaProduk: "tas",
          deltaSaatIni,
          laporan,
        });

        // Total terhitung + diabaikan = panjang masukan
        expect(hasil.n + hasil.jumlahDiabaikan).toBe(laporan.length);
        expect(hasil.kekuranganTerurut).toHaveLength(hasil.n);
        expect(hasil.butuhPersetujuanKepalaProduksi).toBe(true);

        // Semua kekurangan bilangan bulat >= 0 dan terurut menaik
        for (let i = 0; i < hasil.kekuranganTerurut.length; i++) {
          const val = hasil.kekuranganTerurut[i];
          expect(Number.isInteger(val)).toBe(true);
          expect(val).toBeGreaterThanOrEqual(0);
          if (i > 0) {
            expect(val).toBeGreaterThanOrEqual(hasil.kekuranganTerurut[i - 1]);
          }
        }

        if (hasil.n === 0) {
          expect(hasil.rentangTanggal).toBeNull();
        } else {
          expect(hasil.rentangTanggal).not.toBeNull();
          expect(hasil.rentangTanggal!.mulai <= hasil.rentangTanggal!.akhir).toBe(true);
        }

        if (hasil.n < MINIMUM_HARI_SARAN_DELTA) {
          expect(hasil.status).toBe("data_kurang");
          expect(hasil.deltaSaran).toBeNull();
          if (hasil.status === "data_kurang") {
            expect(hasil.kurangHari).toBe(MINIMUM_HARI_SARAN_DELTA - hasil.n);
          }
        } else {
          expect(hasil.status).toBe("ada_saran");
          if (hasil.status === "ada_saran") {
            // Verifikasi exact integer rank: ⌈4n / 5⌉
            const peringkatHarapan = Math.floor((4 * hasil.n + 4) / 5);
            expect(hasil.peringkatTerpilih).toBe(peringkatHarapan);
            expect(hasil.deltaSaran).toBe(hasil.kekuranganTerurut[peringkatHarapan - 1]);
            expect(hasil.selisihDariSaatIni).toBe(hasil.deltaSaran - deltaSaatIni);

            // Sifat nearest-rank: deltaSaran adalah elemen nyata, ≥ peringkat elemen ≤ deltaSaran,
            // dan ≥ (n - peringkat + 1) elemen ≥ deltaSaran
            expect(hasil.kekuranganTerurut).toContain(hasil.deltaSaran);
            const jmlKurangAtauSama = hasil.kekuranganTerurut.filter(
              (x) => x <= hasil.deltaSaran,
            ).length;
            const jmlLebihAtauSama = hasil.kekuranganTerurut.filter(
              (x) => x >= hasil.deltaSaran,
            ).length;
            expect(jmlKurangAtauSama).toBeGreaterThanOrEqual(peringkatHarapan);
            expect(jmlLebihAtauSama).toBeGreaterThanOrEqual(hasil.n - peringkatHarapan + 1);
          }
        }
      }),
      { numRuns: 150 },
    );
  });

  it("monoton: menaikkan kekurangan (rencana naik atau aktual turun) tidak pernah menurunkan deltaSaran", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            rencana: fc.integer({ min: 0, max: 300 }),
            aktual: fc.integer({ min: 0, max: 300 }),
          }),
          { minLength: 10, maxLength: 25 },
        ),
        fc.integer({ min: 0, max: 24 }),
        fc.integer({ min: 1, max: 100 }),
        (baris, rawIdx, tambahanRencana) => {
          const tanggal = buatDeretTanggalUnik(baris.length);
          const laporanAwal: CatatanLaporHarian[] = baris.map((b, i) => ({
            tanggal: tanggal[i],
            rencana: b.rencana,
            aktual: b.aktual,
          }));
          const idx = rawIdx % baris.length;
          const laporanNaik = laporanAwal.map((item, i) =>
            i === idx ? { ...item, rencana: (item.rencana ?? 0) + tambahanRencana } : item,
          );

          const sebelum = sarankanDelta({
            kunciTahap: "jahit",
            keluargaProduk: "tas",
            laporan: laporanAwal,
          });
          const sesudah = sarankanDelta({
            kunciTahap: "jahit",
            keluargaProduk: "tas",
            laporan: laporanNaik,
          });

          expect(sebelum.status).toBe("ada_saran");
          expect(sesudah.status).toBe("ada_saran");
          if (sebelum.status === "ada_saran" && sesudah.status === "ada_saran") {
            expect(sesudah.deltaSaran).toBeGreaterThanOrEqual(sebelum.deltaSaran);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
