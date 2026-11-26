// Implementasi hitungSiap (FR-ENG-01, requirement.md §8.3).
// Fungsi murni dan deterministik.
import { normalisasiJenisHari } from "./kalender";
import type {
  HasilHitungSiap,
  InfoBenturan,
  InfoTahapPembatas,
  InputHitungSiap,
  JenisHari,
  Tahap,
  TanggalLokal,
} from "./tipe";
import { pastikanValidInputHitungSiap } from "./validasi";

export interface HasilAliranInternal {
  siap: number[];
  kapasitasPotensial: number[];
  kumulatifTahap: number[][];
  produksi: number[][];
}

/**
 * Evaluasi cepat hanya untuk menghitung `Siap(batasHari)` tanpa alokasi matriks penuh.
 * Dipakai di loop dalam penempatan serakah L4 agar tetap di bawah anggaran kinerja NFR-P-01.
 */
export function evaluasiSiapAkhirCepat(
  kapasitas: readonly (readonly number[])[],
  tahap: readonly Tahap[],
  produksiDibutuhkan: number,
  stokJadi: number,
  mulaiProduksi: number,
  batasHari: number,
  bufA: Float64Array,
  bufB: Float64Array,
): number {
  const S = tahap.length;
  const H_efektif = Math.min(kapasitas[0].length, batasHari + 1);
  if (H_efektif <= 0) return stokJadi;

  let prev = bufA;
  let curr = bufB;

  for (let s = 0; s < S; s++) {
    const lag = tahap[s].lagHari;
    const kapS = kapasitas[s];
    let cLalu = 0;

    if (s === 0) {
      for (let d = 0; d < H_efektif; d++) {
        if (d < mulaiProduksi) {
          curr[d] = 0;
        } else {
          const sum = cLalu + kapS[d];
          cLalu = sum < produksiDibutuhkan ? sum : produksiDibutuhkan;
          curr[d] = cLalu;
        }
      }
    } else {
      for (let d = 0; d < H_efektif; d++) {
        const idxHulu = d - lag;
        const masukan = idxHulu >= 0 ? prev[idxHulu] : 0;
        const kap = d >= mulaiProduksi ? kapS[d] : 0;
        const sum = cLalu + kap;
        cLalu = sum < masukan ? sum : masukan;
        curr[d] = cLalu;
      }
    }

    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return stokJadi + prev[H_efektif - 1];
}

/**
 * Kernel aliran produksi linear (§8.3) yang dipakai bersama oleh hitungSiap, ujiJanji, dan cariJalanAman.
 * `kapasitas[s][d]` sudah bernilai >= 0 (0 untuk hari < mulaiProduksi atau bukan hari kerja).
 */
export function evaluasiAliranInternal(
  kapasitas: readonly (readonly number[])[],
  tahap: readonly Tahap[],
  produksiDibutuhkan: number,
  stokJadi: number,
  mulaiProduksi: number,
  hitungPotensial: boolean,
  batasHari?: number,
): HasilAliranInternal {
  const S = tahap.length;
  const H = kapasitas[0]?.length ?? 0;
  const H_efektif = batasHari !== undefined ? Math.min(H, batasHari + 1) : H;

  const kumulatifTahap: number[][] = Array.from({ length: S }, () =>
    new Array<number>(H_efektif).fill(0),
  );
  const produksi: number[][] = Array.from({ length: S }, () =>
    new Array<number>(H_efektif).fill(0),
  );

  for (let s = 0; s < S; s++) {
    const lag = tahap[s].lagHari;
    const kapS = kapasitas[s];
    const cS = kumulatifTahap[s];
    const pS = produksi[s];
    const cPrevStage = s > 0 ? kumulatifTahap[s - 1] : null;

    let cLalu = 0;
    for (let d = 0; d < H_efektif; d++) {
      let masukan: number;
      if (s === 0) {
        masukan = d >= mulaiProduksi ? produksiDibutuhkan : 0;
      } else {
        const idxHulu = d - lag;
        masukan = idxHulu >= 0 ? cPrevStage![idxHulu] : 0;
      }

      const kap = d >= mulaiProduksi ? kapS[d] : 0;
      const cSekarang = Math.min(cLalu + kap, masukan);
      cS[d] = cSekarang;
      pS[d] = cSekarang - cLalu;
      cLalu = cSekarang;
    }
  }

  const siap = new Array<number>(H_efektif);
  const cAkhir = kumulatifTahap[S - 1];
  for (let d = 0; d < H_efektif; d++) {
    siap[d] = stokJadi + cAkhir[d];
  }

  const kapasitasPotensial = new Array<number>(H_efektif).fill(stokJadi);
  if (hitungPotensial) {
    // Pasokan hulu tidak dibatasi P (§8.3: informasi kapasitas potensial kumulatif pada Kartu Bukti).
    const cPot: number[][] = Array.from({ length: S }, () =>
      new Array<number>(H_efektif).fill(0),
    );
    for (let s = 0; s < S; s++) {
      const lag = tahap[s].lagHari;
      const kapS = kapasitas[s];
      const potS = cPot[s];
      const potPrevStage = s > 0 ? cPot[s - 1] : null;
      let cLalu = 0;
      for (let d = 0; d < H_efektif; d++) {
        const kap = d >= mulaiProduksi ? kapS[d] : 0;
        let cSekarang: number;
        if (s === 0) {
          cSekarang = d >= mulaiProduksi ? cLalu + kap : 0;
        } else {
          const idxHulu = d - lag;
          const masukan = idxHulu >= 0 ? potPrevStage![idxHulu] : 0;
          cSekarang = Math.min(cLalu + kap, masukan);
        }
        potS[d] = cSekarang;
        cLalu = cSekarang;
      }
    }
    const potAkhir = cPot[S - 1];
    for (let d = 0; d < H_efektif; d++) {
      kapasitasPotensial[d] = stokJadi + potAkhir[d];
    }
  }

  return { siap, kapasitasPotensial, kumulatifTahap, produksi };
}

/**
 * Menentukan tahap pembatas pada indeks hari efektif `e_m` (§8.3):
 * tahap dengan Σ kap_s(d) terkecil pada d ∈ [R, e_m − L_{>s}]. Seri -> tahap paling hilir.
 */
export function cariTahapPembatas(
  kapasitas: readonly (readonly number[])[],
  tahap: readonly Tahap[],
  mulaiProduksi: number,
  indeksEfektif: number,
): InfoTahapPembatas {
  const S = tahap.length;
  // L_{>s} = jumlah lag tahap di hilir tahap s
  const lagHilir = new Array<number>(S).fill(0);
  for (let s = S - 2; s >= 0; s--) {
    lagHilir[s] = lagHilir[s + 1] + tahap[s + 1].lagHari;
  }

  let terbaikIndeks = 0;
  let terbaikJumlah = Infinity;

  for (let s = 0; s < S; s++) {
    const batasAkhir = indeksEfektif - lagHilir[s];
    let total = 0;
    if (batasAkhir >= mulaiProduksi) {
      const kapS = kapasitas[s];
      const akhir = Math.min(batasAkhir, kapS.length - 1);
      for (let d = mulaiProduksi; d <= akhir; d++) {
        total += kapS[d];
      }
    }
    // Memakai <= agar saat seri dipilih tahap paling hilir (§8.3).
    if (total <= terbaikJumlah) {
      terbaikJumlah = total;
      terbaikIndeks = s;
    }
  }

  return {
    indeksTahap: terbaikIndeks,
    kunciTahap: tahap[terbaikIndeks].kunci,
    namaTahap: tahap[terbaikIndeks].nama,
    kapasitasPotensialTahap: terbaikJumlah,
  };
}

/**
 * Membangun matriks kapasitas efektif, mendeteksi benturan lama (bebas < 0 sebelum dijepit),
 * dan mengumpulkan hari tanpa data kalender (null atau jenisHari === "tidak_diketahui").
 */
export function siapkanMatriksKapasitas(
  hari: readonly TanggalLokal[],
  jenisHari: readonly JenisHari[],
  tahap: readonly Tahap[],
  bebas: readonly (readonly (number | null)[])[],
  ekstra?: readonly (readonly number[])[],
): {
  kapasitas: number[][];
  benturan: InfoBenturan[];
  hariTanpaDataIndeks: number[];
  hariTanpaData: TanggalLokal[];
} {
  const S = tahap.length;
  const H = hari.length;
  const kapasitas: number[][] = Array.from({ length: S }, () =>
    new Array<number>(H).fill(0),
  );
  const benturan: InfoBenturan[] = [];
  const indeksTanpaData = new Set<number>();

  for (let d = 0; d < H; d++) {
    const jenis = jenisHari[d];
    if (jenis === "tidak_diketahui") {
      indeksTanpaData.add(d);
    }
    for (let s = 0; s < S; s++) {
      const nilaiBebas = bebas[s][d];
      if (jenis === "kerja") {
        if (nilaiBebas === null) {
          indeksTanpaData.add(d);
          kapasitas[s][d] = 0;
        } else {
          if (nilaiBebas < 0) {
            benturan.push({
              indeksTahap: s,
              kunciTahap: tahap[s].kunci,
              namaTahap: tahap[s].nama,
              indeksHari: d,
              tanggal: hari[d],
              kekurangan: -nilaiBebas,
            });
          }
          const tambahan = ekstra ? ekstra[s][d] : 0;
          kapasitas[s][d] = Math.max(0, nilaiBebas) + tambahan;
        }
      } else {
        // Hari libur, istirahat, atau tidak diketahui -> kapasitas produksi 0
        kapasitas[s][d] = 0;
      }
    }
  }

  const hariTanpaDataIndeks = Array.from(indeksTanpaData).sort((a, b) => a - b);
  const hariTanpaData = hariTanpaDataIndeks.map((d) => hari[d]);

  return { kapasitas, benturan, hariTanpaDataIndeks, hariTanpaData };
}

/**
 * FR-ENG-01 · Menghitung jumlah siap kumulatif per hari, kapasitas potensial,
 * dan produksi per sel tahap-hari untuk satu pesanan (§8.3).
 */
export function hitungSiap(input: InputHitungSiap): HasilHitungSiap {
  pastikanValidInputHitungSiap(input);

  const jenisHari = normalisasiJenisHari(input.hari.length, input.jenisHari);
  const { kapasitas, benturan, hariTanpaData } = siapkanMatriksKapasitas(
    input.hari,
    jenisHari,
    input.tahap,
    input.bebas,
    input.ekstra,
  );

  const produksiDibutuhkan = input.sisaSerah - input.stokJadi;
  const aliran = evaluasiAliranInternal(
    kapasitas,
    input.tahap,
    produksiDibutuhkan,
    input.stokJadi,
    input.mulaiProduksi,
    true,
  );

  return {
    sisaSerah: input.sisaSerah,
    stokJadi: input.stokJadi,
    produksiDibutuhkan,
    siap: aliran.siap,
    siapSebelumHorizon: input.stokJadi,
    kapasitasPotensial: aliran.kapasitasPotensial,
    kumulatifTahap: aliran.kumulatifTahap,
    produksi: aliran.produksi,
    benturan,
    hariTanpaData,
  };
}
