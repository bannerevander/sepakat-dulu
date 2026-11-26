// Implementasi sarankanDelta (Belajar Otomatis: FR-LEARN-01, FR-LEARN-02, §8.8, ADR-7).
// Fungsi murni dan deterministik: tanpa I/O, tanpa jam sistem, tanpa acak.
import { parseTanggalLokal } from "./kalender";
import {
  GalatValidasiMesin,
  MINIMUM_HARI_SARAN_DELTA,
  PERSENTIL_SARAN_DELTA,
  type HasilSarankanDelta,
  type HasilValidasi,
  type InfoGalatMesin,
  type InputSarankanDelta,
  type JenisHari,
  type RentangTanggal,
  type TanggalLokal,
} from "./tipe";

const JENIS_HARI_SAH: ReadonlySet<JenisHari> = new Set([
  "kerja",
  "libur",
  "istirahat",
  "tidak_diketahui",
]);

function periksaBilanganBulatNonNegatif(
  nilai: number,
  field: string,
  galat: InfoGalatMesin[],
): void {
  if (typeof nilai !== "number" || !Number.isFinite(nilai) || !Number.isInteger(nilai)) {
    galat.push({
      kode: "JUMLAH_PECAHAN",
      field,
      pesan: `${field} harus berupa bilangan bulat.`,
    });
    return;
  }
  if (nilai < 0) {
    galat.push({
      kode: "JUMLAH_NEGATIF",
      field,
      pesan: `${field} tidak boleh bernilai negatif (${nilai}).`,
      detail: { nilai },
    });
  }
}

/** Validasi non-throwing untuk masukan `sarankanDelta` (§8.8, §8.1). */
export function validasiInputSarankanDelta(
  input: InputSarankanDelta,
): HasilValidasi {
  const galat: InfoGalatMesin[] = [];

  if (typeof input.kunciTahap !== "string" || input.kunciTahap.trim().length === 0) {
    galat.push({
      kode: "TAHAP_TIDAK_VALID",
      field: "kunciTahap",
      pesan: "kunciTahap tidak boleh kosong.",
    });
  }

  if (
    typeof input.keluargaProduk !== "string" ||
    input.keluargaProduk.trim().length === 0
  ) {
    galat.push({
      kode: "TAHAP_TIDAK_VALID",
      field: "keluargaProduk",
      pesan: "keluargaProduk tidak boleh kosong.",
    });
  }

  if (input.deltaSaatIni !== undefined) {
    periksaBilanganBulatNonNegatif(input.deltaSaatIni, "deltaSaatIni", galat);
  }

  if (input.kalenderHari !== undefined) {
    for (const [tgl, jenis] of Object.entries(input.kalenderHari)) {
      if (!parseTanggalLokal(tgl)) {
        galat.push({
          kode: "TANGGAL_TIDAK_VALID",
          field: `kalenderHari.${tgl}`,
          pesan: `Tanggal kalender "${tgl}" tidak berformat YYYY-MM-DD yang valid.`,
          detail: { nilai: tgl },
        });
      }
      if (!JENIS_HARI_SAH.has(jenis)) {
        galat.push({
          kode: "JENIS_HARI_TIDAK_COCOK",
          field: `kalenderHari.${tgl}`,
          pesan: `Jenis hari "${String(jenis)}" pada kalender tidak dikenali.`,
        });
      }
    }
  }

  if (!Array.isArray(input.laporan)) {
    galat.push({
      kode: "DELTA_TIDAK_VALID",
      field: "laporan",
      pesan: "laporan harus berupa array catatan Lapor Harian.",
    });
  } else {
    const tanggalTerlihat = new Set<TanggalLokal>();
    for (let i = 0; i < input.laporan.length; i++) {
      const item = input.laporan[i];
      const parsed = parseTanggalLokal(item.tanggal);
      if (!parsed) {
        galat.push({
          kode: "TANGGAL_TIDAK_VALID",
          field: `laporan[${i}].tanggal`,
          pesan: `Tanggal "${String(item.tanggal)}" tidak berformat YYYY-MM-DD yang valid.`,
          detail: { nilai: String(item.tanggal) },
        });
      }

      if (item.jenisHari !== undefined && !JENIS_HARI_SAH.has(item.jenisHari)) {
        galat.push({
          kode: "JENIS_HARI_TIDAK_COCOK",
          field: `laporan[${i}].jenisHari`,
          pesan: `Jenis hari "${String(item.jenisHari)}" tidak dikenali.`,
        });
      }

      if (item.rencana !== undefined && item.rencana !== null) {
        periksaBilanganBulatNonNegatif(item.rencana, `laporan[${i}].rencana`, galat);
      }

      if (item.aktual !== undefined && item.aktual !== null) {
        periksaBilanganBulatNonNegatif(item.aktual, `laporan[${i}].aktual`, galat);
      }

      const cocokTahap =
        item.kunciTahap === undefined || item.kunciTahap === input.kunciTahap;
      const cocokProduk =
        item.keluargaProduk === undefined ||
        item.keluargaProduk === input.keluargaProduk;

      if (parsed && cocokTahap && cocokProduk) {
        if (tanggalTerlihat.has(item.tanggal)) {
          galat.push({
            kode: "TANGGAL_TIDAK_VALID",
            field: `laporan[${i}].tanggal`,
            pesan: `Tanggal "${item.tanggal}" duplikat pada laporan harian tahap "${input.kunciTahap}" untuk produk "${input.keluargaProduk}".`,
            detail: { tanggal: item.tanggal },
          });
        } else {
          tanggalTerlihat.add(item.tanggal);
        }
      }
    }
  }

  return galat.length === 0 ? { valid: true } : { valid: false, galat };
}

/**
 * Menghitung saran penurunan kapasitas hari apes (Δ) dari riwayat Lapor Harian (§8.8).
 *
 * Aturan (§8.8, FR-LEARN-01, FR-LEARN-02):
 * - Hanya menghitung hari kerja yang sebanding (tahap sama, keluarga produk sama, bukan libur/istirahat/tanpa data).
 * - kekurangan_i = max(0, rencana_i − aktual_i).
 * - Jika n < 10 → status "data_kurang", tanpa saran (deltaSaran = null).
 * - Jika n >= 10 → deltaSaran = persentil ke-80 metode nearest-rank:
 *   urutkan menaik, ambil elemen 1-indexed ke-⌈0,8 · n⌉ (dihitung dengan aritmetika bilangan bulat tepat).
 * - Mesin tidak mengubah Δ sendiri; penerapan wajib disetujui kepala produksi.
 */
export function sarankanDelta(input: InputSarankanDelta): HasilSarankanDelta {
  const validasi = validasiInputSarankanDelta(input);
  if (!validasi.valid) {
    throw new GalatValidasiMesin(validasi.galat);
  }

  const deltaSaatIni = (input.deltaSaatIni ?? 0) + 0;
  const kekurangan: number[] = [];
  let jumlahDiabaikan = 0;
  let rentangTanggal: RentangTanggal | null = null;

  for (const item of input.laporan) {
    const cocokTahap =
      item.kunciTahap === undefined || item.kunciTahap === input.kunciTahap;
    const cocokProduk =
      item.keluargaProduk === undefined ||
      item.keluargaProduk === input.keluargaProduk;

    if (!cocokTahap || !cocokProduk) {
      jumlahDiabaikan++;
      continue;
    }

    const jenisEntri = item.jenisHari;
    const jenisKalender = input.kalenderHari?.[item.tanggal];
    if (
      (jenisEntri !== undefined && jenisEntri !== "kerja") ||
      (jenisKalender !== undefined && jenisKalender !== "kerja")
    ) {
      jumlahDiabaikan++;
      continue;
    }

    if (
      item.rencana === null ||
      item.rencana === undefined ||
      item.aktual === null ||
      item.aktual === undefined
    ) {
      jumlahDiabaikan++;
      continue;
    }

    const kurang = Math.max(0, item.rencana - item.aktual);
    kekurangan.push(kurang);

    if (rentangTanggal === null) {
      rentangTanggal = { mulai: item.tanggal, akhir: item.tanggal };
    } else {
      if (item.tanggal < rentangTanggal.mulai) {
        rentangTanggal.mulai = item.tanggal;
      }
      if (item.tanggal > rentangTanggal.akhir) {
        rentangTanggal.akhir = item.tanggal;
      }
    }
  }

  kekurangan.sort((a, b) => a - b);
  const n = kekurangan.length;

  if (n < MINIMUM_HARI_SARAN_DELTA) {
    return {
      status: "data_kurang",
      kunciTahap: input.kunciTahap,
      keluargaProduk: input.keluargaProduk,
      n,
      minimumHari: MINIMUM_HARI_SARAN_DELTA,
      jumlahDiabaikan,
      rentangTanggal,
      deltaSaatIni,
      kekuranganTerurut: kekurangan,
      butuhPersetujuanKepalaProduksi: true,
      deltaSaran: null,
      kurangHari: MINIMUM_HARI_SARAN_DELTA - n,
    };
  }

  // Aritmetika bilangan bulat tepat untuk ⌈0,8 · n⌉ = ⌈(80 · n) / 100⌉ agar kebal galat pembulatan IEEE-754.
  const peringkatTerpilih = Math.floor((PERSENTIL_SARAN_DELTA * n + 99) / 100);
  const deltaSaran = kekurangan[peringkatTerpilih - 1];

  return {
    status: "ada_saran",
    kunciTahap: input.kunciTahap,
    keluargaProduk: input.keluargaProduk,
    n,
    minimumHari: MINIMUM_HARI_SARAN_DELTA,
    jumlahDiabaikan,
    rentangTanggal: rentangTanggal as RentangTanggal,
    deltaSaatIni,
    kekuranganTerurut: kekurangan,
    butuhPersetujuanKepalaProduksi: true,
    deltaSaran,
    persentil: PERSENTIL_SARAN_DELTA,
    peringkatTerpilih,
    selisihDariSaatIni: deltaSaran - deltaSaatIni,
  };
}
