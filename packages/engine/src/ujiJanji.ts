// Implementasi ujiJanji (FR-ENG-02), Kartu Bukti (FR-ENG-04), tanggal semua siap (FR-ENG-05),
// dan reservasi kapasitas tangguh (§8.4a, AT-23, INV-11).
import {
  cariTahapPembatas,
  evaluasiAliranInternal,
  evaluasiSiapAkhirCepat,
  siapkanMatriksKapasitas,
} from "./hitungSiap";
import {
  bandingkanSlotTanggal,
  batasKeSlot,
  indeksEfektifTenggat,
  nilaiSlotLokal,
  normalisasiJenisHari,
} from "./kalender";
import { hitungSidikJariInput } from "./sidikJari";
import type {
  BarisKartuBukti,
  BatasWaktuTenggat,
  HasilTanggalSemuaSiap,
  HasilUjiJanji,
  InputMesin,
  JadwalReservasi,
  ReservasiTahap,
  SkenarioHariApes,
  TanggalLokal,
  TenggatInput,
  TenggatTerjadwal,
} from "./tipe";
import { pastikanValidInputMesin } from "./validasi";

/** Mengurutkan tenggat berdasarkan slot lokal (tanggal, lalu pagi sebelum sore, §8.4). */
export function urutkanTenggat(
  tenggat: readonly TenggatInput[],
  hari: readonly string[],
): TenggatTerjadwal[] {
  return tenggat
    .map((t) => ({
      hari: t.hari,
      batas: t.batas,
      jumlah: t.jumlah,
      tanggal: hari[t.hari],
      slot: batasKeSlot(t.batas),
    }))
    .sort((a, b) => nilaiSlotLokal(a.hari, a.batas) - nilaiSlotLokal(b.hari, b.batas));
}

/**
 * Evaluasi cepat siap terburuk pada satu tenggat target (dipakai penempatan serakah L4).
 * Hanya menjalankan skenario gangguan d* ∈ [R, eTarget] karena gangguan setelah eTarget tidak memengaruhi Siap(eTarget).
 */
export function hitungSiapTerburukPadaIndeks(
  kapasitas: readonly number[][],
  input: InputMesin,
  indeksEfektifTarget: number,
  kerja?: number[][],
  bufA?: Float64Array,
  bufB?: Float64Array,
): number {
  if (indeksEfektifTarget < 0) {
    return input.stokJadi;
  }

  const H = input.hari.length;
  const S = input.tahap.length;
  const jenisHari = normalisasiJenisHari(H, input.jenisHari);
  const P = input.sisaSerah - input.stokJadi;
  const R = input.mulaiProduksi;

  const bA = bufA ?? new Float64Array(H);
  const bB = bufB ?? new Float64Array(H);

  let terburuk = evaluasiSiapAkhirCepat(
    kapasitas,
    input.tahap,
    P,
    input.stokJadi,
    R,
    indeksEfektifTarget,
    bA,
    bB,
  );

  // Salin atau pakai ulang matriks kerja tanpa alokasi berulang
  const matKerja = kerja ?? kapasitas.map((baris) => baris.slice());

  for (let dStar = R; dStar <= indeksEfektifTarget; dStar++) {
    if (jenisHari[dStar] !== "kerja") continue;
    for (let s = 0; s < S; s++) {
      const deltaS = input.delta[input.tahap[s].kunci] ?? 0;
      if (deltaS <= 0) continue;

      const asli = matKerja[s][dStar];
      matKerja[s][dStar] = asli > deltaS ? asli - deltaS : 0;
      const siapSken = evaluasiSiapAkhirCepat(
        matKerja,
        input.tahap,
        P,
        input.stokJadi,
        R,
        indeksEfektifTarget,
        bA,
        bB,
      );
      matKerja[s][dStar] = asli;

      if (siapSken < terburuk) {
        terburuk = siapSken;
      }
    }
  }

  return terburuk;
}

function cariTanggalSemuaSiap(
  siapHarian: readonly number[],
  sisaSerah: number,
  stokJadi: number,
  hari: readonly string[],
  batasDiketahui: number,
): HasilTanggalSemuaSiap {
  if (stokJadi >= sisaSerah) {
    return {
      status: "siap",
      indeksHari: 0,
      tanggal: hari[0],
      batas: "sebelum_produksi",
      slot: "pagi",
    };
  }
  const akhir = Math.min(batasDiketahui, siapHarian.length - 1);
  for (let d = 0; d <= akhir; d++) {
    if (siapHarian[d] >= sisaSerah) {
      return {
        status: "siap",
        indeksHari: d,
        tanggal: hari[d],
        batas: "setelah_produksi",
        slot: "sore",
      };
    }
  }
  return {
    status: "butuh_data_kalender",
    tanggalTerakhirDiketahui: akhir >= 0 ? hari[akhir] : null,
  };
}

/** Alokasi kapasitas mitra internal saat mengevaluasi opsi L6 (§8.5). */
export interface AlokasiMitraInternal {
  /** Total unit produksi lokal yang dialihkan ke mitra (0 <= totalUnit <= P). */
  totalUnit: number;
  /** Kontribusi unit mitra pada masing-masing tenggat terurut (panjang = tenggatTerurut.length). */
  kontribusiPerTenggat: readonly number[];
  /** Slot paling akhir seluruh unit mitra siap (untuk tanggalSemuaSiap). */
  slotSiapTerakhir: {
    tanggal: TanggalLokal;
    batas: BatasWaktuTenggat;
  };
}

function gabungTanggalSemuaSiapDenganMitra(
  siapLokal: HasilTanggalSemuaSiap,
  slotMitra: { tanggal: TanggalLokal; batas: BatasWaktuTenggat },
  hari: readonly TanggalLokal[],
): HasilTanggalSemuaSiap {
  if (siapLokal.status === "butuh_data_kalender") {
    return siapLokal;
  }
  if (
    bandingkanSlotTanggal(
      siapLokal.tanggal,
      siapLokal.batas,
      slotMitra.tanggal,
      slotMitra.batas,
    ) >= 0
  ) {
    return siapLokal;
  }
  return {
    status: "siap",
    indeksHari: hari.indexOf(slotMitra.tanggal),
    tanggal: slotMitra.tanggal,
    batas: slotMitra.batas,
    slot: batasKeSlot(slotMitra.batas),
  };
}

/**
 * Inti `ujiJanji` (boleh dipanggil setelah validasi, mis. dari `cariJalanAman`).
 */
export function jalankanUjiJanjiTervalidasi(
  input: InputMesin,
  mitra?: AlokasiMitraInternal,
): HasilUjiJanji {
  const H = input.hari.length;
  const S = input.tahap.length;
  const R = input.mulaiProduksi;
  const totalMitra = mitra ? mitra.totalUnit : 0;
  const P = input.sisaSerah - input.stokJadi - totalMitra;
  const targetLokal = input.sisaSerah - totalMitra;
  const jenisHari = normalisasiJenisHari(H, input.jenisHari);
  const tenggatTerurut = urutkanTenggat(input.tenggat, input.hari);

  const { kapasitas, benturan, hariTanpaDataIndeks, hariTanpaData } =
    siapkanMatriksKapasitas(
      input.hari,
      jenisHari,
      input.tahap,
      input.bebas,
      input.ekstra,
    );

  const indeksEfektif = tenggatTerurut.map((t) =>
    indeksEfektifTenggat(t.hari, t.batas),
  );
  const eTerakhir = indeksEfektif[indeksEfektif.length - 1];

  // Hari pertama tanpa data pada rentang [R, H-1]
  const tanpaDataDalamKebutuhan = hariTanpaDataIndeks.filter(
    (d) => d >= R && d <= eTerakhir,
  );
  if (tanpaDataDalamKebutuhan.length > 0) {
    const tanggalHilang = tanpaDataDalamKebutuhan.map((d) => input.hari[d]);
    const butuh: HasilTanggalSemuaSiap = {
      status: "butuh_data_kalender",
      tanggalTerakhirDiketahui:
        tanpaDataDalamKebutuhan[0] > 0
          ? input.hari[tanpaDataDalamKebutuhan[0] - 1]
          : null,
    };
    return {
      status: "butuh_data_kalender",
      tenggat: tenggatTerurut,
      kartuBukti: null,
      reservasi: null,
      tanggalSemuaSiapNominal: butuh,
      tanggalSemuaSiapTerburuk: butuh,
      benturan,
      hariTanpaData: tanggalHilang,
    };
  }

  // Batas hari terakhir sebelum menemukan hari tanpa data setelah eTerakhir (untuk FR-ENG-05)
  const pertamaHilangSetelahR = hariTanpaDataIndeks.find((d) => d >= R);
  const batasDiketahui =
    pertamaHilangSetelahR !== undefined ? pertamaHilangSetelahR - 1 : H - 1;

  // Skenario σ0 (nominal)
  const nominal = evaluasiAliranInternal(
    kapasitas,
    input.tahap,
    P,
    input.stokJadi,
    R,
    true,
  );

  const M = tenggatTerurut.length;
  const kebutuhanKumulatif = new Array<number>(M);
  const siapNominalTenggat = new Array<number>(M);
  const kapPotTenggat = new Array<number>(M);
  const siapTerburukTenggat = new Array<number>(M);
  const skenarioTerburukTenggat: (SkenarioHariApes | null)[] = new Array(M).fill(
    null,
  );

  let kum = 0;
  for (let m = 0; m < M; m++) {
    kum += tenggatTerurut[m].jumlah;
    kebutuhanKumulatif[m] = kum;
    const em = indeksEfektif[m];
    const kontribusi = mitra ? mitra.kontribusiPerTenggat[m] : 0;
    const sNom = (em < 0 ? input.stokJadi : nominal.siap[em]) + kontribusi;
    const kPot =
      (em < 0 ? input.stokJadi : nominal.kapasitasPotensial[em]) + kontribusi;
    siapNominalTenggat[m] = sNom;
    kapPotTenggat[m] = kPot;
    siapTerburukTenggat[m] = sNom;
  }

  // Reservasi tangguh (§8.4a): mulai dari produksi nominal σ0
  const reservasiMatriks: number[][] = nominal.produksi.map((baris) =>
    baris.slice(),
  );

  // Siap terburuk per hari di seluruh horizon diketahui untuk tanggalSemuaSiapTerburuk (FR-ENG-05)
  const siapTerburukHorizon = nominal.siap.slice();

  // Skenario hari apes Γ = 1: urutkan d* menaik lalu s menaik agar seri memilih hari paling awal, lalu tahap paling hulu (§8.4).
  const kerja: number[][] = kapasitas.map((baris) => baris.slice());
  const batasSkenarioJanji = Math.min(eTerakhir, H - 1);

  for (let dStar = R; dStar <= batasSkenarioJanji; dStar++) {
    if (jenisHari[dStar] !== "kerja") continue;
    for (let s = 0; s < S; s++) {
      const deltaS = input.delta[input.tahap[s].kunci] ?? 0;
      if (deltaS <= 0) continue;

      const asli = kerja[s][dStar];
      kerja[s][dStar] = Math.max(0, asli - deltaS);
      const sken = evaluasiAliranInternal(
        kerja,
        input.tahap,
        P,
        input.stokJadi,
        R,
        false,
      );
      kerja[s][dStar] = asli;

      for (let m = 0; m < M; m++) {
        const em = indeksEfektif[m];
        const kontribusi = mitra ? mitra.kontribusiPerTenggat[m] : 0;
        const sSken = (em < 0 ? input.stokJadi : sken.siap[em]) + kontribusi;
        if (sSken < siapTerburukTenggat[m]) {
          siapTerburukTenggat[m] = sSken;
          skenarioTerburukTenggat[m] = {
            indeksHari: dStar,
            tanggal: input.hari[dStar],
            indeksTahap: s,
            kunciTahap: input.tahap[s].kunci,
            namaTahap: input.tahap[s].nama,
            delta: deltaS,
          };
        }
      }

      // Perbarui reservasi = max_σ produksi_σ,s(d) (§8.4a, INV-11)
      for (let st = 0; st < S; st++) {
        const resBaris = reservasiMatriks[st];
        const prodBaris = sken.produksi[st];
        for (let d = 0; d < H; d++) {
          if (prodBaris[d] > resBaris[d]) {
            resBaris[d] = prodBaris[d];
          }
        }
      }

      // Perbarui siap terburuk untuk seluruh horizon (FR-ENG-05)
      for (let d = dStar; d <= batasDiketahui; d++) {
        if (sken.siap[d] < siapTerburukHorizon[d]) {
          siapTerburukHorizon[d] = sken.siap[d];
        }
      }
    }
  }

  // Skenario gangguan SETELAH tenggat asli untuk tanggalSemuaSiapTerburuk (§8.4: "diuji sampai akhir horizon, termasuk skenario gangguan setelah tenggat asli").
  // Tidak mengubah reservasi janji saat ini.
  const sudahSemuaSiapTerburukDiAkhirJanji =
    batasSkenarioJanji >= 0 &&
    batasSkenarioJanji <= batasDiketahui &&
    siapTerburukHorizon[batasSkenarioJanji] >= targetLokal;

  if (!sudahSemuaSiapTerburukDiAkhirJanji && batasSkenarioJanji < batasDiketahui) {
    const mulaiSetelah = Math.max(R, batasSkenarioJanji + 1);
    for (let dStar = mulaiSetelah; dStar <= batasDiketahui; dStar++) {
      if (jenisHari[dStar] !== "kerja") continue;
      for (let s = 0; s < S; s++) {
        const deltaS = input.delta[input.tahap[s].kunci] ?? 0;
        if (deltaS <= 0) continue;

        const asli = kerja[s][dStar];
        kerja[s][dStar] = Math.max(0, asli - deltaS);
        const sken = evaluasiAliranInternal(
          kerja,
          input.tahap,
          P,
          input.stokJadi,
          R,
          false,
          batasDiketahui,
        );
        kerja[s][dStar] = asli;

        for (let d = dStar; d <= batasDiketahui; d++) {
          if (sken.siap[d] < siapTerburukHorizon[d]) {
            siapTerburukHorizon[d] = sken.siap[d];
          }
        }
      }
    }
  }

  // Status (§8.4)
  let nominalLolos = true;
  let terburukLolos = true;
  for (let m = 0; m < M; m++) {
    if (siapNominalTenggat[m] < kebutuhanKumulatif[m]) nominalLolos = false;
    if (siapTerburukTenggat[m] < kebutuhanKumulatif[m]) terburukLolos = false;
  }
  const status = !nominalLolos
    ? "tidak_layak"
    : terburukLolos
      ? "aman"
      : "rapuh";

  // Susun JadwalReservasi (§8.4a)
  const cadanganPemulihanMatriks: number[][] = Array.from({ length: S }, (_, s) =>
    Array.from({ length: H }, (_, d) => reservasiMatriks[s][d] - nominal.produksi[s][d]),
  );

  const perTahap: Record<string, ReservasiTahap> = {};
  const cadanganPemulihanPerTahap: Record<string, number> = {};
  let cadanganPemulihanMaksTahap = 0;
  let totalSelCadanganPemulihan = 0;

  for (let s = 0; s < S; s++) {
    const t = input.tahap[s];
    const harian = reservasiMatriks[s];
    const nominalHarian = nominal.produksi[s];
    const cadanganHarian = cadanganPemulihanMatriks[s];
    let totalReservasi = 0;
    let totalNominal = 0;
    let totalCadangan = 0;
    for (let d = 0; d < H; d++) {
      totalReservasi += harian[d];
      totalNominal += nominalHarian[d];
      totalCadangan += cadanganHarian[d];
    }
    perTahap[t.kunci] = {
      indeksTahap: s,
      kunciTahap: t.kunci,
      namaTahap: t.nama,
      harian,
      nominalHarian,
      cadanganPemulihanHarian: cadanganHarian,
      totalReservasi,
      totalNominal,
      totalCadanganPemulihan: totalCadangan,
    };
    cadanganPemulihanPerTahap[t.kunci] = totalCadangan;
    if (totalCadangan > cadanganPemulihanMaksTahap) {
      cadanganPemulihanMaksTahap = totalCadangan;
    }
    totalSelCadanganPemulihan += totalCadangan;
  }

  const reservasi: JadwalReservasi = {
    reservasi: reservasiMatriks,
    produksiNominal: nominal.produksi,
    cadanganPemulihan: cadanganPemulihanMatriks,
    perTahap,
    cadanganPemulihanMaksTahap,
    totalSelCadanganPemulihan,
  };

  // Susun Kartu Bukti Hitungan (FR-ENG-04)
  const baris: BarisKartuBukti[] = tenggatTerurut.map((t, m) => {
    const em = indeksEfektif[m];
    const Qm = kebutuhanKumulatif[m];
    const sNom = siapNominalTenggat[m];
    const sTerburuk = siapTerburukTenggat[m];
    return {
      urutanTenggat: m,
      indeksHari: t.hari,
      tanggal: t.tanggal,
      batas: t.batas,
      slot: t.slot,
      indeksEfektif: em,
      jumlahTenggat: t.jumlah,
      kebutuhanKumulatif: Qm,
      kapasitasKumulatif: kapPotTenggat[m],
      siapNominal: sNom,
      siapTerburuk: sTerburuk,
      skenarioTerburuk: skenarioTerburukTenggat[m],
      marginNominal: sNom - Qm,
      marginTerburuk: sTerburuk - Qm,
      kekurangan: Math.max(0, Qm - sTerburuk),
      tahapPembatas: cariTahapPembatas(kapasitas, input.tahap, R, em),
    };
  });

  const kartuBukti = {
    baris,
    sidikJariInput: hitungSidikJariInput(input),
    cadanganPemulihanMaksTahap,
    cadanganPemulihanPerTahap,
    menungguJawabanPembeli: input.minimumWajib === null,
  };

  const siapLokalNominal = cariTanggalSemuaSiap(
    nominal.siap,
    targetLokal,
    input.stokJadi,
    input.hari,
    batasDiketahui,
  );
  const siapLokalTerburuk = cariTanggalSemuaSiap(
    siapTerburukHorizon,
    targetLokal,
    input.stokJadi,
    input.hari,
    batasDiketahui,
  );
  const tanggalSemuaSiapNominal =
    mitra && totalMitra > 0
      ? gabungTanggalSemuaSiapDenganMitra(
          siapLokalNominal,
          mitra.slotSiapTerakhir,
          input.hari,
        )
      : siapLokalNominal;
  const tanggalSemuaSiapTerburuk =
    mitra && totalMitra > 0
      ? gabungTanggalSemuaSiapDenganMitra(
          siapLokalTerburuk,
          mitra.slotSiapTerakhir,
          input.hari,
        )
      : siapLokalTerburuk;

  return {
    status,
    tenggat: tenggatTerurut,
    kartuBukti,
    reservasi,
    tanggalSemuaSiapNominal,
    tanggalSemuaSiapTerburuk,
    benturan,
    hariTanpaData,
  };
}

/**
 * FR-ENG-02 · Uji Hari Apes deterministik (Γ = 1) dengan Kartu Bukti Hitungan,
 * tanggal semua siap, dan jadwal reservasi kapasitas tangguh (§8.4, §8.4a).
 */
export function ujiJanji(input: InputMesin): HasilUjiJanji {
  pastikanValidInputMesin(input);
  return jalankanUjiJanjiTervalidasi(input);
}
