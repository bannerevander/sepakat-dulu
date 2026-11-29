// Implementasi cariJalanAman (FR-ENG-03, FR-NET-00, requirement.md §8.5–§8.6):
// tuas L1–L4 & L6 (Mitra-lite), pencarian satu tuas dengan pencarian biner, penempatan L4 serakah-tangguh,
// dominasi per komponen sejenis, pengurutan deterministik, maks 3 opsi (maks 1 lembur),
// serta uji batas atas sebelum status `ditahan` (AT-06, AT-14, AT-15).
import { siapkanMatriksKapasitas } from "./hitungSiap";
import {
  bandingkanSlotTanggal,
  batasKeSlot,
  indeksEfektifTenggat,
  kunciBulan,
  kunciKuartal,
  kunciMingguSenin,
  kunciTahun,
  nilaiSlotLokal,
  normalisasiJenisHari,
} from "./kalender";
import {
  PROFIL_YURISDIKSI_ID,
  type BatasWaktuTenggat,
  type HasilJalanAman,
  type HasilUjiBatasAtas,
  type HasilUjiJanji,
  type InputMesin,
  type JenisHari,
  type KebijakanLembur,
  type KodeTuas,
  type KonfigTuasL1,
  type KonfigTuasL2,
  type KonfigTuasL3,
  type KonfigTuasL4,
  type OpsiJalanAman,
  type PemilikTindakan,
  type PenempatanLemburSel,
  type ProfilYurisdiksi,
  type RincianTuas,
  type TawaranMitraInput,
  type TenggatInput,
  type TenggatTerjadwal,
} from "./tipe";
import {
  hitungSiapTerburukPadaIndeks,
  jalankanUjiJanjiTervalidasi,
  urutkanTenggat,
  type AlokasiMitraInternal,
} from "./ujiJanji";
import { pastikanValidInputMesin } from "./validasi";

/** Peringkat urutan kode tuas sesuai §8.6: L1 < L2 < L3 < L5 < L6 < L4. */
const PERINGKAT_TUAS: Record<KodeTuas, number> = {
  L1: 1,
  L2: 2,
  L3: 3,
  L5: 4,
  L6: 5,
  L4: 6,
};

interface VektorDominasi {
  l1Unit: number;
  l2Hari: number;
  l3SlotT0: number;
  l3SlotT1: number;
  l6Unit: number;
  l4Jam: number;
  biaya: number;
}

interface KandidatInternal {
  tuas: RincianTuas[];
  pemilikTindakan: PemilikTindakan[];
  biaya: number;
  pakaiLembur: boolean;
  pakaiMitra: boolean;
  mulaiProduksi: number;
  hasilUji: HasilUjiJanji;
  vektor: VektorDominasi;
  kunciTahapUrut: string;
  indeksTenggatUrut: number;
  idMitraUrut: string;
  kunciMitraSekunder: string;
}

interface SaldoLemburTahap {
  indeksTahap: number;
  kunciTahap: string;
  namaTahap: string;
  unitPerJam: number;
  efektifJamPerHari: number;
  efektifJamPerMinggu: number;
  tarifJamPertama: number;
  tarifJamBerikutnya: number;
  sisaHari: number[];
  jamTerpakaiAwal: number[];
  sisaMinggu: Map<string, number>;
  sisaBulan: Map<string, number> | null;
  sisaKuartal: Map<string, number> | null;
  sisaTahun: Map<string, number> | null;
}

function minimumWajibTerpenuhi(
  tenggatTerurut: readonly TenggatTerjadwal[],
  minimumWajib: number | null,
): boolean {
  if (minimumWajib === null) return true;
  return tenggatTerurut[0].jumlah >= minimumWajib;
}

function buatOpsiDariHasil(
  input: InputMesin,
  mulaiProduksi: number,
  tuas: RincianTuas[],
  pemilikTindakan: PemilikTindakan[],
  biaya: number,
  pakaiLembur: boolean,
  pakaiMitra: boolean,
  hasilUji: HasilUjiJanji,
  urutan: number,
): OpsiJalanAman {
  return {
    urutan,
    tuas,
    pemilikTindakan,
    biaya,
    pakaiLembur,
    pakaiMitra,
    mulaiProduksi,
    tanggalMulaiProduksi: input.hari[mulaiProduksi],
    tenggat: hasilUji.tenggat,
    kartuBukti: hasilUji.kartuBukti!,
    reservasi: hasilUji.reservasi!,
    tanggalSemuaSiapNominal: hasilUji.tanggalSemuaSiapNominal,
    tanggalSemuaSiapTerburuk: hasilUji.tanggalSemuaSiapTerburuk,
  };
}

function bangunVektorDominasi(
  tuas: readonly RincianTuas[],
  biaya: number,
): VektorDominasi {
  const v: VektorDominasi = {
    l1Unit: 0,
    l2Hari: 0,
    l3SlotT0: 0,
    l3SlotT1: 0,
    l6Unit: 0,
    l4Jam: 0,
    biaya,
  };
  for (const t of tuas) {
    switch (t.kode) {
      case "L1":
        v.l1Unit += t.jumlahUnit;
        break;
      case "L2":
        v.l2Hari += t.majuHariKerja;
        break;
      case "L3":
        if (t.indeksTenggat === 0) v.l3SlotT0 += t.mundurSlot;
        else v.l3SlotT1 += t.mundurSlot;
        break;
      case "L6":
        v.l6Unit += t.jumlahUnit;
        break;
      case "L4":
        v.l4Jam += t.totalJam;
        break;
    }
  }
  return v;
}

/** A mendominasi B bila setiap komponen sejenis dan biaya <= B, dan ketat lebih baik pada minimal satu komponen (§8.6 langkah 5). */
function mendominasi(a: VektorDominasi, b: VektorDominasi): boolean {
  const semuaTakLebihBuruk =
    a.l1Unit <= b.l1Unit &&
    a.l2Hari <= b.l2Hari &&
    a.l3SlotT0 <= b.l3SlotT0 &&
    a.l3SlotT1 <= b.l3SlotT1 &&
    a.l6Unit <= b.l6Unit &&
    a.l4Jam <= b.l4Jam &&
    a.biaya <= b.biaya;
  if (!semuaTakLebihBuruk) return false;
  return (
    a.l1Unit < b.l1Unit ||
    a.l2Hari < b.l2Hari ||
    a.l3SlotT0 < b.l3SlotT0 ||
    a.l3SlotT1 < b.l3SlotT1 ||
    a.l6Unit < b.l6Unit ||
    a.l4Jam < b.l4Jam ||
    a.biaya < b.biaya
  );
}

function vektorSama(a: VektorDominasi, b: VektorDominasi): boolean {
  return (
    a.l1Unit === b.l1Unit &&
    a.l2Hari === b.l2Hari &&
    a.l3SlotT0 === b.l3SlotT0 &&
    a.l3SlotT1 === b.l3SlotT1 &&
    a.l6Unit === b.l6Unit &&
    a.l4Jam === b.l4Jam &&
    a.biaya === b.biaya
  );
}

function hitungSkorKekurangan(hasil: HasilUjiJanji): number {
  if (!hasil.kartuBukti) return Number.MAX_SAFE_INTEGER;
  let total = 0;
  for (const baris of hasil.kartuBukti.baris) {
    total += baris.kekurangan;
  }
  return total;
}

function pilihFallbackLebihBaik(
  sekarang: { tuas: RincianTuas[]; biaya: number; hasilUji: HasilUjiJanji } | null,
  baru: { tuas: RincianTuas[]; biaya: number; hasilUji: HasilUjiJanji },
): { tuas: RincianTuas[]; biaya: number; hasilUji: HasilUjiJanji } {
  if (!sekarang) return baru;
  const kurangSekarang = hitungSkorKekurangan(sekarang.hasilUji);
  const kurangBaru = hitungSkorKekurangan(baru.hasilUji);
  if (kurangBaru < kurangSekarang) return baru;
  if (kurangBaru > kurangSekarang) return sekarang;
  if (baru.biaya < sekarang.biaya) return baru;
  return sekarang;
}

/** Pencarian biner bilangan bulat terkecil x ∈ [lo, hi] yang memenuhi predikat monoton. */
function cariBinerMinimal<T>(
  lo: number,
  hi: number,
  evaluasi: (nilai: number) => { lolos: boolean; hasil: T },
): { nilai: number; hasil: T } | null {
  if (lo > hi) return null;
  let kiri = lo;
  let kanan = hi;
  let terbaik: { nilai: number; hasil: T } | null = null;

  while (kiri <= kanan) {
    const tengah = Math.floor((kiri + kanan) / 2);
    const ev = evaluasi(tengah);
    if (ev.lolos) {
      terbaik = { nilai: tengah, hasil: ev.hasil };
      kanan = tengah - 1;
    } else {
      kiri = tengah + 1;
    }
  }
  return terbaik;
}

/** Menghasilkan daftar pasangan (tenggat, jumlahBatch, jumlahUnit, tenggatKeduaBaru, biaya) valid untuk L1. */
function bangunDomainL1(
  input: InputMesin,
  tenggatTerurut: readonly TenggatTerjadwal[],
  konfig: KonfigTuasL1,
): {
  kMax: number;
  buatInput: (k: number) => {
    inputBaru: InputMesin;
    jumlahUnit: number;
    tenggatKeduaBaru: boolean;
    biaya: number;
  };
} | null {
  if (input.aturanSerah !== "bertahap") return null;

  const b = input.kelipatanBatch;
  const minWajib = Math.max(1, input.minimumWajib ?? 0);

  if (tenggatTerurut.length === 2) {
    const q1 = tenggatTerurut[0].jumlah;
    const q2 = tenggatTerurut[1].jumlah;
    // q1 sudah kelipatan b; jaga q1Baru >= max(b, minWajib) dan q1Baru > 0
    const batasBawah = Math.max(b, minWajib);
    const kMax = Math.floor((q1 - batasBawah) / b);
    if (kMax < 1) return null;

    return {
      kMax,
      buatInput: (k) => {
        const geser = k * b;
        const tenggatBaru: TenggatInput[] = [
          {
            hari: tenggatTerurut[0].hari,
            batas: tenggatTerurut[0].batas,
            jumlah: q1 - geser,
          },
          {
            hari: tenggatTerurut[1].hari,
            batas: tenggatTerurut[1].batas,
            jumlah: q2 + geser,
          },
        ];
        return {
          inputBaru: { ...input, tenggat: tenggatBaru },
          jumlahUnit: geser,
          tenggatKeduaBaru: false,
          biaya: 0,
        };
      },
    };
  }

  // Permintaan asli hanya 1 tenggat: butuh tenggatKedua yang disetujui pembeli dan berada setelah tenggat 1
  if (!konfig.tenggatKedua) return null;
  const t1 = tenggatTerurut[0];
  const t2 = konfig.tenggatKedua;
  if (nilaiSlotLokal(t2.hari, t2.batas) <= nilaiSlotLokal(t1.hari, t1.batas)) {
    return null;
  }

  // q1 baru wajib kelipatan batch b (AT-09 / INV-10), > 0, < N, dan >= minWajib
  const q1Maks =
    t1.jumlah % b === 0 ? t1.jumlah - b : Math.floor(t1.jumlah / b) * b;
  const q1MinKelipatan = Math.ceil(Math.max(b, minWajib) / b) * b;
  if (q1Maks < q1MinKelipatan) return null;

  const kMax = Math.floor((q1Maks - q1MinKelipatan) / b) + 1;
  const biaya = konfig.biayaSerahKedua ?? 0;

  return {
    kMax,
    buatInput: (k) => {
      const q1Baru = q1Maks - (k - 1) * b;
      const q2Baru = t1.jumlah - q1Baru;
      const tenggatBaru: TenggatInput[] = [
        { hari: t1.hari, batas: t1.batas, jumlah: q1Baru },
        { hari: t2.hari, batas: t2.batas, jumlah: q2Baru },
      ];
      return {
        inputBaru: { ...input, tenggat: tenggatBaru },
        jumlahUnit: q2Baru,
        tenggatKeduaBaru: true,
        biaya,
      };
    },
  };
}

/** Menghasilkan indeks hari kerja kandidat untuk memajukan prasyarat (L2). */
function bangunDomainL2(
  input: InputMesin,
  jenisHari: readonly JenisHari[],
  hariTanpaDataSet: ReadonlySet<number>,
  konfig: KonfigTuasL2,
): number[] {
  const batasAwal =
    konfig.batasTanggalPalingAwal && konfig.batasTanggalPalingAwal > input.hariIni
      ? konfig.batasTanggalPalingAwal
      : input.hariIni;

  const kandidat: number[] = [];
  for (let d = input.mulaiProduksi - 1; d >= 0; d--) {
    if (input.hari[d] < batasAwal) break;
    // Berhenti sebelum menembus hari tanpa data kalender
    if (hariTanpaDataSet.has(d)) break;
    if (jenisHari[d] === "kerja") {
      kandidat.push(d);
    }
  }
  return kandidat;
}

/** Menghasilkan daftar slot mundur valid (1 slot = setengah hari kerja) untuk L3. */
function bangunDomainL3(
  input: InputMesin,
  tenggatTerurut: readonly TenggatTerjadwal[],
  jenisHari: readonly JenisHari[],
  hariTanpaDataSet: ReadonlySet<number>,
  konfig: KonfigTuasL3,
): { hari: number; batas: BatasWaktuTenggat }[] {
  const idx = konfig.indeksTenggat;
  const asal = tenggatTerurut[idx];
  const batasSlotBerikutnya =
    idx + 1 < tenggatTerurut.length
      ? nilaiSlotLokal(tenggatTerurut[idx + 1].hari, tenggatTerurut[idx + 1].batas)
      : Infinity;
  const maksSlot = konfig.maksSlot ?? Number.MAX_SAFE_INTEGER;

  const kandidat: { hari: number; batas: BatasWaktuTenggat }[] = [];
  let hariSaatIni = asal.hari;
  let batasSaatIni: BatasWaktuTenggat = asal.batas;

  while (kandidat.length < maksSlot) {
    let hariBerikut = hariSaatIni;
    let batasBerikut: BatasWaktuTenggat;

    if (batasSaatIni === "sebelum_produksi") {
      batasBerikut = "setelah_produksi";
    } else {
      // Cari hari kerja berikutnya yang diketahui
      let dCari = hariSaatIni + 1;
      while (
        dCari < input.hari.length &&
        jenisHari[dCari] !== "kerja" &&
        !hariTanpaDataSet.has(dCari)
      ) {
        dCari++;
      }
      if (dCari >= input.hari.length || hariTanpaDataSet.has(dCari)) {
        break;
      }
      hariBerikut = dCari;
      batasBerikut = "sebelum_produksi";
    }

    const eBerikut = indeksEfektifTenggat(hariBerikut, batasBerikut);
    if (eBerikut >= 0 && hariTanpaDataSet.has(eBerikut)) {
      break;
    }

    // Jaga urutan tenggat tidak rusak (§8.5)
    if (nilaiSlotLokal(hariBerikut, batasBerikut) >= batasSlotBerikutnya) {
      break;
    }

    kandidat.push({ hari: hariBerikut, batas: batasBerikut });
    hariSaatIni = hariBerikut;
    batasSaatIni = batasBerikut;
  }

  return kandidat;
}

/** Menyiapkan saldo lembur efektif tiap tahap dengan menjepit terhadap batas keras profil yurisdiksi (H-03, INV-6, INV-12). */
function siapkanSaldoLembur(
  input: InputMesin,
  jenisHari: readonly JenisHari[],
  konfig: KonfigTuasL4,
  profil: ProfilYurisdiksi,
): SaldoLemburTahap[] {
  const H = input.hari.length;
  const petaIndeksTahap = new Map<string, number>();
  input.tahap.forEach((t, idx) => petaIndeksTahap.set(t.kunci, idx));

  const batasHariKeras = profil.batasLembur.hari ?? Number.MAX_SAFE_INTEGER;
  const batasMingguKeras = profil.batasLembur.minggu ?? Number.MAX_SAFE_INTEGER;
  const batasBulanKeras = profil.batasLembur.bulan;
  const batasKuartalKeras = profil.batasLembur.kuartal;
  const batasTahunKeras = profil.batasLembur.tahun;

  const hasil: SaldoLemburTahap[] = [];
  const tahapSudahAda = new Set<number>();

  for (const keb of konfig.kebijakan) {
    if (keb.aktif === false) continue;
    const s = petaIndeksTahap.get(keb.kunciTahap);
    if (s === undefined || tahapSudahAda.has(s)) continue;
    if (keb.unitPerJam <= 0) continue;

    const efektifJamPerHari = Math.min(keb.jamPerHari, batasHariKeras);
    const efektifJamPerMinggu = Math.min(keb.jamPerMinggu, batasMingguKeras);
    if (efektifJamPerHari <= 0 || efektifJamPerMinggu <= 0) continue;

    tahapSudahAda.add(s);

    const sisaHari = new Array<number>(H).fill(0);
    const jamTerpakaiAwal = new Array<number>(H).fill(0);
    const sisaMinggu = new Map<string, number>();
    const sisaBulan = batasBulanKeras !== null ? new Map<string, number>() : null;
    const sisaKuartal =
      batasKuartalKeras !== null ? new Map<string, number>() : null;
    const sisaTahun = batasTahunKeras !== null ? new Map<string, number>() : null;

    for (let d = 0; d < H; d++) {
      // Tidak pernah menempatkan lembur pada hari libur/istirahat/tidak diketahui (§12.1, H-03)
      if (jenisHari[d] === "kerja") {
        const sisaH = Math.max(0, Math.min(keb.sisaJamHari[d], efektifJamPerHari));
        sisaHari[d] = sisaH;
        jamTerpakaiAwal[d] = keb.jamTerpakaiHari
          ? keb.jamTerpakaiHari[d]
          : Math.max(0, efektifJamPerHari - sisaH);
      }

      const km = kunciMingguSenin(input.hari[d]);
      const sisaM = Math.max(0, Math.min(keb.sisaJamMinggu[d], efektifJamPerMinggu));
      const lamaM = sisaMinggu.get(km);
      sisaMinggu.set(km, lamaM === undefined ? sisaM : Math.min(lamaM, sisaM));

      if (sisaBulan && batasBulanKeras !== null) {
        const kb = kunciBulan(input.hari[d]);
        const sumber = keb.sisaJamBulan ? keb.sisaJamBulan[d] : batasBulanKeras;
        const sisaB = Math.max(0, Math.min(sumber, batasBulanKeras));
        const lamaB = sisaBulan.get(kb);
        sisaBulan.set(kb, lamaB === undefined ? sisaB : Math.min(lamaB, sisaB));
      }

      if (sisaKuartal && batasKuartalKeras !== null) {
        const kq = kunciKuartal(input.hari[d]);
        const sumber = keb.sisaJamKuartal
          ? keb.sisaJamKuartal[d]
          : batasKuartalKeras;
        const sisaQ = Math.max(0, Math.min(sumber, batasKuartalKeras));
        const lamaQ = sisaKuartal.get(kq);
        sisaKuartal.set(kq, lamaQ === undefined ? sisaQ : Math.min(lamaQ, sisaQ));
      }

      if (sisaTahun && batasTahunKeras !== null) {
        const kt = kunciTahun(input.hari[d]);
        const sumber = keb.sisaJamTahun ? keb.sisaJamTahun[d] : batasTahunKeras;
        const sisaT = Math.max(0, Math.min(sumber, batasTahunKeras));
        const lamaT = sisaTahun.get(kt);
        sisaTahun.set(kt, lamaT === undefined ? sisaT : Math.min(lamaT, sisaT));
      }
    }

    hasil.push({
      indeksTahap: s,
      kunciTahap: keb.kunciTahap,
      namaTahap: input.tahap[s].nama,
      unitPerJam: keb.unitPerJam,
      efektifJamPerHari,
      efektifJamPerMinggu,
      tarifJamPertama: keb.tarifJamPertama,
      tarifJamBerikutnya: keb.tarifJamBerikutnya,
      sisaHari,
      jamTerpakaiAwal,
      sisaMinggu,
      sisaBulan,
      sisaKuartal,
      sisaTahun,
    });
  }

  // Urutkan berdasarkan indeks tahap hulu -> hilir agar iterasi deterministik
  hasil.sort((a, b) => a.indeksTahap - b.indeksTahap);
  return hasil;
}

/** Biaya inkremental bertingkat per hari berdasarkan saldo lembur hari itu (§8.5 L4, PP 35/2021 Pasal 31). */
function hitungBiayaLemburSel(
  jamTambahan: number,
  jamTerpakaiAwal: number,
  tarifJamPertama: number,
  tarifJamBerikutnya: number,
): number {
  if (jamTambahan <= 0) return 0;
  if (jamTerpakaiAwal === 0) {
    return tarifJamPertama + (jamTambahan - 1) * tarifJamBerikutnya;
  }
  return jamTambahan * tarifJamBerikutnya;
}

/** Pencarian tuas L4: penempatan serakah-tangguh satu langkah (1 jam) demi satu langkah (§8.5). */
function cariTuasL4(
  input: InputMesin,
  jenisHari: readonly JenisHari[],
  tenggatTerurut: readonly TenggatTerjadwal[],
  konfig: KonfigTuasL4,
  profil: ProfilYurisdiksi,
): {
  kandidatAman: KandidatInternal | null;
  fallback: { tuas: RincianTuas[]; biaya: number; hasilUji: HasilUjiJanji } | null;
} {
  const saldo = siapkanSaldoLembur(input, jenisHari, konfig, profil);
  if (saldo.length === 0) return { kandidatAman: null, fallback: null };

  const S = input.tahap.length;
  const H = input.hari.length;
  const R = input.mulaiProduksi;
  const eTerakhir = indeksEfektifTenggat(
    tenggatTerurut[tenggatTerurut.length - 1].hari,
    tenggatTerurut[tenggatTerurut.length - 1].batas,
  );
  if (eTerakhir < R) return { kandidatAman: null, fallback: null };

  const ekstraAwal: number[][] = input.ekstra
    ? input.ekstra.map((b) => b.slice())
    : Array.from({ length: S }, () => new Array<number>(H).fill(0));

  // Cek batas atas cepat khusus L4 (relaksasi batas mingguan): bila lembur maks harian pun gagal, lewati loop serakah.
  const ekstraMaks: number[][] = ekstraAwal.map((b) => b.slice());
  for (const st of saldo) {
    for (let d = R; d <= eTerakhir; d++) {
      if (st.sisaHari[d] > 0) {
        ekstraMaks[st.indeksTahap][d] += Math.floor(st.sisaHari[d] * st.unitPerJam);
      }
    }
  }
  const ujiMaksL4 = jalankanUjiJanjiTervalidasi({ ...input, ekstra: ekstraMaks });
  if (ujiMaksL4.status !== "aman") {
    return { kandidatAman: null, fallback: null };
  }

  // Bangun urutan prefiks penempatan serakah-tangguh (§8.5)
  const { kapasitas: kapDasar } = siapkanMatriksKapasitas(
    input.hari,
    jenisHari,
    input.tahap,
    input.bebas,
    ekstraAwal,
  );
  const kapKerja: number[][] = kapDasar.map((b) => b.slice());
  const ekstraKerja: number[][] = ekstraAwal.map((b) => b.slice());
  const jamTerpasang: number[][] = Array.from({ length: S }, () =>
    new Array<number>(H).fill(0),
  );

  // Salin saldo untuk simulasi bertahap
  const sisaHariKerja = saldo.map((st) => st.sisaHari.slice());
  const sisaMingguKerja = saldo.map((st) => new Map(st.sisaMinggu));
  const sisaBulanKerja = saldo.map((st) =>
    st.sisaBulan ? new Map(st.sisaBulan) : null,
  );
  const sisaKuartalKerja = saldo.map((st) =>
    st.sisaKuartal ? new Map(st.sisaKuartal) : null,
  );
  const sisaTahunKerja = saldo.map((st) =>
    st.sisaTahun ? new Map(st.sisaTahun) : null,
  );

  const mingguPerHari = input.hari.map((tgl) => kunciMingguSenin(tgl));
  const bulanPerHari = input.hari.map((tgl) => kunciBulan(tgl));
  const kuartalPerHari = input.hari.map((tgl) => kunciKuartal(tgl));
  const tahunPerHari = input.hari.map((tgl) => kunciTahun(tgl));
  const bufA = new Float64Array(H);
  const bufB = new Float64Array(H);

  let hasilSekarang = jalankanUjiJanjiTervalidasi(input);
  let totalJam = 0;

  while (hasilSekarang.status !== "aman") {
    // Temukan tenggat pertama yang gagal (siapTerburuk < kebutuhanKumulatif)
    const barisGagal = hasilSekarang.kartuBukti?.baris.find(
      (b) => b.siapTerburuk < b.kebutuhanKumulatif,
    );
    if (!barisGagal) break;

    const eGagal = barisGagal.indeksEfektif;
    const siapTerburukAwal = barisGagal.siapTerburuk;

    let terbaikIdxSaldo = -1;
    let terbaikHari = -1;
    let terbaikKenaikan = -Infinity;

    // Urutan iterasi: hari paling awal, lalu tahap paling hulu (§8.5 tie-break dengan > ketat).
    for (let d = R; d <= eGagal; d++) {
      if (jenisHari[d] !== "kerja") continue;
      const km = mingguPerHari[d];
      const kb = bulanPerHari[d];
      const kq = kuartalPerHari[d];
      const kt = tahunPerHari[d];

      for (let idxS = 0; idxS < saldo.length; idxS++) {
        if (sisaHariKerja[idxS][d] < 1) continue;
        if ((sisaMingguKerja[idxS].get(km) ?? 0) < 1) continue;
        if (sisaBulanKerja[idxS] && (sisaBulanKerja[idxS]!.get(kb) ?? 0) < 1)
          continue;
        if (
          sisaKuartalKerja[idxS] &&
          (sisaKuartalKerja[idxS]!.get(kq) ?? 0) < 1
        )
          continue;
        if (sisaTahunKerja[idxS] && (sisaTahunKerja[idxS]!.get(kt) ?? 0) < 1)
          continue;

        const st = saldo[idxS];
        const s = st.indeksTahap;
        const jamLama = jamTerpasang[s][d];
        const unitLama = Math.floor(jamLama * st.unitPerJam);
        const unitBaru = Math.floor((jamLama + 1) * st.unitPerJam);
        const deltaUnit = unitBaru - unitLama;

        const kapLama = kapKerja[s][d];
        kapKerja[s][d] = kapLama + deltaUnit;
        const siapTerburukBaru = hitungSiapTerburukPadaIndeks(
          kapKerja,
          input,
          eGagal,
          kapKerja,
          bufA,
          bufB,
        );
        kapKerja[s][d] = kapLama;

        const kenaikan = siapTerburukBaru - siapTerburukAwal;
        if (kenaikan > terbaikKenaikan) {
          terbaikKenaikan = kenaikan;
          terbaikIdxSaldo = idxS;
          terbaikHari = d;
        }
      }
    }

    if (terbaikIdxSaldo === -1) {
      break;
    }

    // Terapkan 1 jam pada sel pemenang
    const st = saldo[terbaikIdxSaldo];
    const s = st.indeksTahap;
    const d = terbaikHari;
    const jamLama = jamTerpasang[s][d];
    const jamBaru = jamLama + 1;
    const tambahanDelta =
      Math.floor(jamBaru * st.unitPerJam) - Math.floor(jamLama * st.unitPerJam);

    jamTerpasang[s][d] = jamBaru;
    kapKerja[s][d] += tambahanDelta;
    ekstraKerja[s][d] += tambahanDelta;
    sisaHariKerja[terbaikIdxSaldo][d] -= 1;

    const km = mingguPerHari[d];
    sisaMingguKerja[terbaikIdxSaldo].set(
      km,
      (sisaMingguKerja[terbaikIdxSaldo].get(km) ?? 0) - 1,
    );
    if (sisaBulanKerja[terbaikIdxSaldo]) {
      const kb = bulanPerHari[d];
      sisaBulanKerja[terbaikIdxSaldo]!.set(
        kb,
        (sisaBulanKerja[terbaikIdxSaldo]!.get(kb) ?? 0) - 1,
      );
    }
    if (sisaKuartalKerja[terbaikIdxSaldo]) {
      const kq = kuartalPerHari[d];
      sisaKuartalKerja[terbaikIdxSaldo]!.set(
        kq,
        (sisaKuartalKerja[terbaikIdxSaldo]!.get(kq) ?? 0) - 1,
      );
    }
    if (sisaTahunKerja[terbaikIdxSaldo]) {
      const kt = tahunPerHari[d];
      sisaTahunKerja[terbaikIdxSaldo]!.set(
        kt,
        (sisaTahunKerja[terbaikIdxSaldo]!.get(kt) ?? 0) - 1,
      );
    }

    totalJam += 1;
    hasilSekarang = jalankanUjiJanjiTervalidasi({ ...input, ekstra: ekstraKerja });
  }

  // Susun rincian penempatan L4 (terurut hari lalu tahap)
  const penempatan: PenempatanLemburSel[] = [];
  let totalBiaya = 0;
  let perluKonsumsi = false;
  const ambangKonsumsi = profil.ambangKonsumsiJam;

  for (let d = 0; d < H; d++) {
    for (const st of saldo) {
      const jam = jamTerpasang[st.indeksTahap][d];
      if (jam <= 0) continue;
      const biayaSel = hitungBiayaLemburSel(
        jam,
        st.jamTerpakaiAwal[d],
        st.tarifJamPertama,
        st.tarifJamBerikutnya,
      );
      const totalJamHariIni = st.jamTerpakaiAwal[d] + jam;
      const konsumsiSel =
        ambangKonsumsi !== null && totalJamHariIni >= ambangKonsumsi;
      if (konsumsiSel) perluKonsumsi = true;
      totalBiaya += biayaSel;
      penempatan.push({
        indeksTahap: st.indeksTahap,
        kunciTahap: st.kunciTahap,
        namaTahap: st.namaTahap,
        indeksHari: d,
        tanggal: input.hari[d],
        jam,
        tambahanUnit: Math.floor(jam * st.unitPerJam),
        biaya: biayaSel,
        perluPengingatKonsumsi: konsumsiSel,
      });
    }
  }

  const rincian: RincianTuas = {
    kode: "L4",
    pemilik: "kepala_produksi",
    totalJam,
    penempatan,
    biaya: totalBiaya,
    perluPengingatKonsumsi: perluKonsumsi,
  };

  if (hasilSekarang.status === "aman") {
    const kunciTahapUrut = Array.from(
      new Set(penempatan.map((p) => p.kunciTahap)),
    )
      .sort()
      .join(",");
    return {
      kandidatAman: {
        tuas: [rincian],
        pemilikTindakan: ["kepala_produksi"],
        biaya: totalBiaya,
        pakaiLembur: true,
        pakaiMitra: false,
        mulaiProduksi: input.mulaiProduksi,
        hasilUji: hasilSekarang,
        vektor: bangunVektorDominasi([rincian], totalBiaya),
        kunciTahapUrut,
        indeksTenggatUrut: -1,
        idMitraUrut: "",
        kunciMitraSekunder: "",
      },
      fallback: null,
    };
  }

  return {
    kandidatAman: null,
    fallback:
      totalJam > 0
        ? { tuas: [rincian], biaya: totalBiaya, hasilUji: hasilSekarang }
        : null,
  };
}

/** Urutan deterministik daftar tawaran mitra agar hasil tidak bergantung urutan array input (INV-7). */
function urutkanTawaranMitra(
  tawaranMitra: readonly TawaranMitraInput[],
): TawaranMitraInput[] {
  return tawaranMitra.slice().sort((a, b) => {
    if (a.id !== b.id) return a.id < b.id ? -1 : 1;
    const slotCmp = bandingkanSlotTanggal(
      a.tanggalSiap,
      a.batasSiap,
      b.tanggalSiap,
      b.batasSiap,
    );
    if (slotCmp !== 0) return slotCmp;
    if (a.hargaPerUnit !== b.hargaPerUnit) return a.hargaPerUnit - b.hargaPerUnit;
    if (a.jumlah !== b.jumlah) return b.jumlah - a.jumlah;
    return a.nama < b.nama ? -1 : a.nama > b.nama ? 1 : 0;
  });
}

/**
 * Pencarian tuas L6 (Mitra-lite, FR-NET-00, §8.5):
 * Untuk setiap tawaran mitra, cari kelipatan batch terkecil x = b, 2b, ... <= min(kuota, P, Q_terlayani)
 * yang membuat ujiJanji aman. Unit mitra hanya mengurangi kebutuhan lokal pada tenggat dengan slot >= slot siap mitra.
 */
function cariTuasL6(
  input: InputMesin,
  tenggatTerurut: readonly TenggatTerjadwal[],
  tawaranMitra: readonly TawaranMitraInput[],
): {
  kandidatAman: KandidatInternal[];
  fallback: { tuas: RincianTuas[]; biaya: number; hasilUji: HasilUjiJanji } | null;
} {
  const kandidatAman: KandidatInternal[] = [];
  let fallback: { tuas: RincianTuas[]; biaya: number; hasilUji: HasilUjiJanji } | null =
    null;

  const P = input.sisaSerah - input.stokJadi;
  const b = input.kelipatanBatch;
  const daftar = urutkanTawaranMitra(tawaranMitra);

  for (const tawaran of daftar) {
    if (tawaran.jumlah < b || P < b) continue;

    // Cari tenggat paling awal yang slotnya >= slot siap mitra (§8.5)
    let mPertama = -1;
    for (let m = 0; m < tenggatTerurut.length; m++) {
      if (
        bandingkanSlotTanggal(
          tenggatTerurut[m].tanggal,
          tenggatTerurut[m].batas,
          tawaran.tanggalSiap,
          tawaran.batasSiap,
        ) >= 0
      ) {
        mPertama = m;
        break;
      }
    }
    if (mPertama === -1) continue;

    // Batasi x <= total kebutuhan tenggat yang benar-benar bisa dilayani mitra agar tenggat sebelumnya tidak kekurangan pasokan lokal
    let qTerlayani = 0;
    for (let m = mPertama; m < tenggatTerurut.length; m++) {
      qTerlayani += tenggatTerurut[m].jumlah;
    }

    const xMax = Math.min(tawaran.jumlah, P, qTerlayani);
    const kMax = Math.floor(xMax / b);
    if (kMax < 1) continue;

    const evaluasiK = (k: number) => {
      const x = k * b;
      const kontribusiPerTenggat = tenggatTerurut.map((_, m) =>
        m >= mPertama ? x : 0,
      );
      const uji = jalankanUjiJanjiTervalidasi(input, {
        totalUnit: x,
        kontribusiPerTenggat,
        slotSiapTerakhir: {
          tanggal: tawaran.tanggalSiap,
          batas: tawaran.batasSiap,
        },
      });
      const lolos =
        uji.status === "aman" &&
        minimumWajibTerpenuhi(uji.tenggat, input.minimumWajib);
      return { lolos, hasil: { x, uji } };
    };

    const buatRincianL6 = (x: number): RincianTuas => ({
      kode: "L6",
      pemilik: "pemasok",
      idMitra: tawaran.id,
      namaMitra: tawaran.nama,
      jumlahUnit: x,
      tanggalSiap: tawaran.tanggalSiap,
      batasSiap: tawaran.batasSiap,
      hargaPerUnit: tawaran.hargaPerUnit,
      biaya: x * tawaran.hargaPerUnit,
    });

    // Uji batas atas tawaran lebih dulu agar tawaran yang pasti kurang tidak membuang iterasi pencarian biner
    const evMax = evaluasiK(kMax);
    if (!evMax.lolos) {
      const rincianMaks = buatRincianL6(evMax.hasil.x);
      fallback = pilihFallbackLebihBaik(fallback, {
        tuas: [rincianMaks],
        biaya: rincianMaks.biaya,
        hasilUji: evMax.hasil.uji,
      });
      continue;
    }

    const lebihKecil =
      kMax > 1 ? cariBinerMinimal(1, kMax - 1, evaluasiK) : null;
    const terpilih = lebihKecil ? lebihKecil.hasil : evMax.hasil;
    const rincian = buatRincianL6(terpilih.x);

    kandidatAman.push({
      tuas: [rincian],
      pemilikTindakan: ["pemasok", "mitra"],
      biaya: rincian.biaya,
      pakaiLembur: false,
      pakaiMitra: true,
      mulaiProduksi: input.mulaiProduksi,
      hasilUji: terpilih.uji,
      vektor: bangunVektorDominasi([rincian], rincian.biaya),
      kunciTahapUrut: "",
      indeksTenggatUrut: mPertama,
      idMitraUrut: tawaran.id,
      kunciMitraSekunder: `${tawaran.tanggalSiap}|${tawaran.batasSiap}|${tawaran.nama}`,
    });
  }

  return { kandidatAman, fallback };
}

/** Uji batas atas (§8.6 langkah 8): pasang semua tuas diizinkan pada besaran maksimum sekaligus, relaksasi batas mingguan. */
function jalankanUjiBatasAtas(
  input: InputMesin,
  hasilAsli: HasilUjiJanji,
  jenisHari: readonly JenisHari[],
  hariTanpaDataSet: ReadonlySet<number>,
  tenggatTerurut: readonly TenggatTerjadwal[],
  profil: ProfilYurisdiksi,
  kandidatTerbaik: {
    tuas: RincianTuas[];
    biaya: number;
    hasilUji: HasilUjiJanji;
  } | null,
): HasilUjiBatasAtas {
  let mulaiMax = input.mulaiProduksi;
  let tenggatMax: TenggatInput[] = tenggatTerurut.map((t) => ({
    hari: t.hari,
    batas: t.batas,
    jumlah: t.jumlah,
  }));

  // 1. L2 pada besaran maksimum
  for (const tuas of input.tuasDiizinkan) {
    if (tuas.kode === "L2") {
      const dom = bangunDomainL2(input, jenisHari, hariTanpaDataSet, tuas);
      if (dom.length > 0) {
        mulaiMax = Math.min(mulaiMax, dom[dom.length - 1]);
      }
    }
  }

  // 2. L1 pada besaran maksimum (sebelum L3 agar jumlah tenggat 1 minimal)
  for (const tuas of input.tuasDiizinkan) {
    if (tuas.kode === "L1") {
      const dom = bangunDomainL1(input, tenggatTerurut, tuas);
      if (dom) {
        tenggatMax = dom.buatInput(dom.kMax).inputBaru.tenggat;
      }
    }
  }

  // 3. L3 pada besaran maksimum (dari tenggat paling akhir ke awal agar slot terjauh dibuka lebih dulu)
  const l3Konfigs = input.tuasDiizinkan
    .filter((t): t is KonfigTuasL3 => t.kode === "L3")
    .sort((a, b) => b.indeksTenggat - a.indeksTenggat);

  for (const tuas of l3Konfigs) {
    if (tuas.indeksTenggat >= tenggatMax.length) continue;
    const sementaraTerurut = urutkanTenggat(tenggatMax, input.hari);
    const dom = bangunDomainL3(
      input,
      sementaraTerurut,
      jenisHari,
      hariTanpaDataSet,
      tuas,
    );
    if (dom.length > 0) {
      const terjauh = dom[dom.length - 1];
      tenggatMax = sementaraTerurut.map((t, idx) =>
        idx === tuas.indeksTenggat
          ? { hari: terjauh.hari, batas: terjauh.batas, jumlah: t.jumlah }
          : { hari: t.hari, batas: t.batas, jumlah: t.jumlah },
      );
    }
  }

  // 4. L4 pada besaran harian maksimum dengan batas mingguan dilonggarkan (§8.6 langkah 8)
  const S = input.tahap.length;
  const H = input.hari.length;
  const ekstraMax: number[][] = input.ekstra
    ? input.ekstra.map((b) => b.slice())
    : Array.from({ length: S }, () => new Array<number>(H).fill(0));

  const terurutMax = urutkanTenggat(tenggatMax, input.hari);
  const eTerakhirMax = indeksEfektifTenggat(
    terurutMax[terurutMax.length - 1].hari,
    terurutMax[terurutMax.length - 1].batas,
  );

  const tambahanMaksPerSel: number[][] = Array.from({ length: S }, () =>
    new Array<number>(H).fill(0),
  );
  for (const tuas of input.tuasDiizinkan) {
    if (tuas.kode !== "L4") continue;
    const saldo = siapkanSaldoLembur(input, jenisHari, tuas, profil);
    for (const st of saldo) {
      for (let d = mulaiMax; d <= eTerakhirMax; d++) {
        if (d < 0 || d >= H || jenisHari[d] !== "kerja") continue;
        // Batas mingguan dilonggarkan, batas harian tetap patuh batas bengkel <= batas keras yurisdiksi
        const tambahan = Math.floor(st.sisaHari[d] * st.unitPerJam);
        if (tambahan > tambahanMaksPerSel[st.indeksTahap][d]) {
          tambahanMaksPerSel[st.indeksTahap][d] = tambahan;
        }
      }
    }
  }
  for (let s = 0; s < S; s++) {
    for (let d = 0; d < H; d++) {
      ekstraMax[s][d] += tambahanMaksPerSel[s][d];
    }
  }

  // 5. L6 pada besaran maksimum gabungan tawaran mitra yang siap tepat waktu (§8.5, §8.6 langkah 8)
  let mitraBatasAtas: AlokasiMitraInternal | undefined;
  if (input.tawaranMitra && input.tawaranMitra.length > 0) {
    const b = input.kelipatanBatch;
    const P = input.sisaSerah - input.stokJadi;
    let kapT0 = 0;
    let kapT1Hanya = 0;
    let slotTerakhirT0: { tanggal: string; batas: BatasWaktuTenggat } | null =
      null;
    let slotTerakhirT1: { tanggal: string; batas: BatasWaktuTenggat } | null =
      null;

    const idTawaranTerhitung = new Set<string>();
    for (const tawaran of urutkanTawaranMitra(input.tawaranMitra)) {
      if (idTawaranTerhitung.has(tawaran.id)) continue;
      idTawaranTerhitung.add(tawaran.id);
      const maksBatchTawaran = Math.floor(tawaran.jumlah / b) * b;
      if (maksBatchTawaran <= 0) continue;
      if (
        bandingkanSlotTanggal(
          terurutMax[0].tanggal,
          terurutMax[0].batas,
          tawaran.tanggalSiap,
          tawaran.batasSiap,
        ) >= 0
      ) {
        kapT0 += maksBatchTawaran;
        if (
          !slotTerakhirT0 ||
          bandingkanSlotTanggal(
            tawaran.tanggalSiap,
            tawaran.batasSiap,
            slotTerakhirT0.tanggal,
            slotTerakhirT0.batas,
          ) > 0
        ) {
          slotTerakhirT0 = {
            tanggal: tawaran.tanggalSiap,
            batas: tawaran.batasSiap,
          };
        }
      } else if (
        terurutMax.length === 2 &&
        bandingkanSlotTanggal(
          terurutMax[1].tanggal,
          terurutMax[1].batas,
          tawaran.tanggalSiap,
          tawaran.batasSiap,
        ) >= 0
      ) {
        kapT1Hanya += maksBatchTawaran;
        if (
          !slotTerakhirT1 ||
          bandingkanSlotTanggal(
            tawaran.tanggalSiap,
            tawaran.batasSiap,
            slotTerakhirT1.tanggal,
            slotTerakhirT1.batas,
          ) > 0
        ) {
          slotTerakhirT1 = {
            tanggal: tawaran.tanggalSiap,
            batas: tawaran.batasSiap,
          };
        }
      }
    }

    const pakaiT0 = Math.floor(Math.min(kapT0, P) / b) * b;
    const pakaiT1 =
      terurutMax.length === 2
        ? Math.floor(
            Math.min(kapT1Hanya, P - pakaiT0, terurutMax[1].jumlah) / b,
          ) * b
        : 0;
    const totalMitra = pakaiT0 + pakaiT1;

    if (totalMitra > 0) {
      const slotSiapTerakhir =
        pakaiT1 > 0 && slotTerakhirT1 ? slotTerakhirT1 : slotTerakhirT0!;
      mitraBatasAtas = {
        totalUnit: totalMitra,
        kontribusiPerTenggat:
          terurutMax.length === 2 ? [pakaiT0, totalMitra] : [pakaiT0],
        slotSiapTerakhir,
      };
    }
  }

  const hasilBatasAtas = jalankanUjiJanjiTervalidasi(
    {
      ...input,
      mulaiProduksi: mulaiMax,
      tenggat: tenggatMax,
      ekstra: ekstraMax,
    },
    mitraBatasAtas,
  );

  const batasAtasLolos =
    hasilBatasAtas.status === "aman" &&
    minimumWajibTerpenuhi(hasilBatasAtas.tenggat, input.minimumWajib);

  const barisBatas = hasilBatasAtas.kartuBukti?.baris ?? [];
  const siapTerburukPerTenggat = barisBatas.map((b) => b.siapTerburuk);
  const siapTerburukMaksimum = siapTerburukPerTenggat[0] ?? input.stokJadi;

  const targetMinT1 =
    input.minimumWajib !== null
      ? input.minimumWajib
      : input.aturanSerah === "wajib_lengkap"
        ? tenggatTerurut[0].jumlah
        : 0;
  const kekuranganTerhadapMinimum = Math.max(
    0,
    targetMinT1 - siapTerburukMaksimum,
  );
  const kekuranganPerTenggat = barisBatas.map((b) => b.kekurangan);

  return {
    alasan: batasAtasLolos ? "belum_ditemukan" : "tidak_mungkin",
    kekuranganTerhadapMinimum,
    kekuranganPerTenggat,
    siapTerburukMaksimum,
    siapTerburukPerTenggat,
    tanggalSemuaSiapNominal: hasilAsli.tanggalSemuaSiapNominal,
    tanggalSemuaSiapTerburuk: hasilAsli.tanggalSemuaSiapTerburuk,
    kandidatTerbaik: batasAtasLolos ? kandidatTerbaik : null,
  };
}

function kelompokOpsi(k: KandidatInternal): number {
  if (!k.pakaiLembur && !k.pakaiMitra) return 1;
  if (k.pakaiMitra) return 2;
  return 3;
}

function peringkatTuasUtama(k: KandidatInternal): number {
  if (k.tuas.length === 0) return 0;
  return PERINGKAT_TUAS[k.tuas[0].kode];
}

function bandingkanKandidat(a: KandidatInternal, b: KandidatInternal): number {
  const grpA = kelompokOpsi(a);
  const grpB = kelompokOpsi(b);
  if (grpA !== grpB) return grpA - grpB;

  if (a.biaya !== b.biaya) return a.biaya - b.biaya;
  if (a.pemilikTindakan.length !== b.pemilikTindakan.length) {
    return a.pemilikTindakan.length - b.pemilikTindakan.length;
  }

  const rankA = peringkatTuasUtama(a);
  const rankB = peringkatTuasUtama(b);
  if (rankA !== rankB) return rankA - rankB;

  // Besaran per jenis secara leksikografis (§8.6 langkah 6: L1, L2, L3, L5, L6, L4)
  if (a.vektor.l1Unit !== b.vektor.l1Unit) return a.vektor.l1Unit - b.vektor.l1Unit;
  if (a.vektor.l2Hari !== b.vektor.l2Hari) return a.vektor.l2Hari - b.vektor.l2Hari;
  const l3A = a.vektor.l3SlotT0 + a.vektor.l3SlotT1;
  const l3B = b.vektor.l3SlotT0 + b.vektor.l3SlotT1;
  if (l3A !== l3B) return l3A - l3B;
  if (a.vektor.l6Unit !== b.vektor.l6Unit) return a.vektor.l6Unit - b.vektor.l6Unit;
  if (a.vektor.l4Jam !== b.vektor.l4Jam) return a.vektor.l4Jam - b.vektor.l4Jam;

  if (a.kunciTahapUrut !== b.kunciTahapUrut) {
    return a.kunciTahapUrut < b.kunciTahapUrut ? -1 : 1;
  }
  if (a.indeksTenggatUrut !== b.indeksTenggatUrut) {
    return a.indeksTenggatUrut - b.indeksTenggatUrut;
  }
  if (a.idMitraUrut !== b.idMitraUrut) {
    return a.idMitraUrut < b.idMitraUrut ? -1 : 1;
  }
  if (a.kunciMitraSekunder !== b.kunciMitraSekunder) {
    return a.kunciMitraSekunder < b.kunciMitraSekunder ? -1 : 1;
  }
  return 0;
}

/**
 * FR-ENG-03 · Mencari maksimal 3 opsi Jalan Aman memakai tuas yang diizinkan (L1–L4 & L6 satu tuas),
 * atau mengembalikan `ditahan` setelah uji batas atas (§8.5–§8.6).
 */
export function cariJalanAman(input: InputMesin): HasilJalanAman {
  pastikanValidInputMesin(input);

  const hasilAsli = jalankanUjiJanjiTervalidasi(input);
  if (hasilAsli.status === "butuh_data_kalender") {
    return {
      status: "butuh_data_kalender",
      statusAsli: "butuh_data_kalender",
      perluPerubahan: false,
      hasilAsli,
      opsi: [],
      ditahan: null,
      hariTanpaData: hasilAsli.hariTanpaData,
    };
  }

  const tenggatTerurut = hasilAsli.tenggat;

  // Langkah 1 (§8.6): permintaan asli sudah aman dan memenuhi minimum wajib
  if (
    hasilAsli.status === "aman" &&
    minimumWajibTerpenuhi(tenggatTerurut, input.minimumWajib)
  ) {
    const opsiTunggal = buatOpsiDariHasil(
      input,
      input.mulaiProduksi,
      [],
      [],
      0,
      false,
      false,
      hasilAsli,
      1,
    );
    return {
      status: "aman",
      statusAsli: "aman",
      perluPerubahan: false,
      hasilAsli,
      opsi: [opsiTunggal],
      ditahan: null,
      hariTanpaData: [],
    };
  }

  const jenisHari = normalisasiJenisHari(input.hari.length, input.jenisHari);
  const { hariTanpaDataIndeks } = siapkanMatriksKapasitas(
    input.hari,
    jenisHari,
    input.tahap,
    input.bebas,
    input.ekstra,
  );
  const hariTanpaDataSet = new Set<number>(hariTanpaDataIndeks);
  const profil = input.profilYurisdiksi ?? PROFIL_YURISDIKSI_ID;

  const kandidatAman: KandidatInternal[] = [];
  let fallbackTerbaik: {
    tuas: RincianTuas[];
    biaya: number;
    hasilUji: HasilUjiJanji;
  } | null = null;

  // Langkah 2 (§8.6): pencarian satu tuas dengan pencarian biner
  for (const konfig of input.tuasDiizinkan) {
    if (konfig.kode === "L1") {
      const dom = bangunDomainL1(input, tenggatTerurut, konfig);
      if (!dom) continue;

      const terbaik = cariBinerMinimal(1, dom.kMax, (k) => {
        const paket = dom.buatInput(k);
        const uji = jalankanUjiJanjiTervalidasi(paket.inputBaru);
        const lolos =
          uji.status === "aman" &&
          minimumWajibTerpenuhi(uji.tenggat, input.minimumWajib);
        return { lolos, hasil: { ...paket, uji } };
      });

      if (terbaik) {
        const { jumlahUnit, tenggatKeduaBaru, biaya, uji } = terbaik.hasil;
        const rincian: RincianTuas = {
          kode: "L1",
          pemilik: "pembeli",
          jumlahBatch: Math.ceil(jumlahUnit / input.kelipatanBatch),
          jumlahUnit,
          tenggatKeduaBaru,
          biaya,
        };
        kandidatAman.push({
          tuas: [rincian],
          pemilikTindakan: ["pembeli"],
          biaya,
          pakaiLembur: false,
          pakaiMitra: false,
          mulaiProduksi: input.mulaiProduksi,
          hasilUji: uji,
          vektor: bangunVektorDominasi([rincian], biaya),
          kunciTahapUrut: "",
          indeksTenggatUrut: 0,
          idMitraUrut: "",
          kunciMitraSekunder: "",
        });
      } else {
        const maks = dom.buatInput(dom.kMax);
        const ujiMaks = jalankanUjiJanjiTervalidasi(maks.inputBaru);
        const rincian: RincianTuas = {
          kode: "L1",
          pemilik: "pembeli",
          jumlahBatch: Math.ceil(maks.jumlahUnit / input.kelipatanBatch),
          jumlahUnit: maks.jumlahUnit,
          tenggatKeduaBaru: maks.tenggatKeduaBaru,
          biaya: maks.biaya,
        };
        fallbackTerbaik = pilihFallbackLebihBaik(fallbackTerbaik, {
          tuas: [rincian],
          biaya: maks.biaya,
          hasilUji: ujiMaks,
        });
      }
    } else if (konfig.kode === "L2") {
      const dom = bangunDomainL2(input, jenisHari, hariTanpaDataSet, konfig);
      if (dom.length === 0) continue;

      const terbaik = cariBinerMinimal(1, dom.length, (j) => {
        const mulaiBaru = dom[j - 1];
        const uji = jalankanUjiJanjiTervalidasi({
          ...input,
          mulaiProduksi: mulaiBaru,
        });
        const lolos =
          uji.status === "aman" &&
          minimumWajibTerpenuhi(uji.tenggat, input.minimumWajib);
        return { lolos, hasil: { mulaiBaru, uji } };
      });

      if (terbaik) {
        const { mulaiBaru, uji } = terbaik.hasil;
        const rincian: RincianTuas = {
          kode: "L2",
          pemilik: "pembeli",
          majuHariKerja: terbaik.nilai,
          mulaiProduksiAwal: input.mulaiProduksi,
          tanggalAwal: input.hari[input.mulaiProduksi],
          mulaiProduksiBaru: mulaiBaru,
          tanggalBaru: input.hari[mulaiBaru],
          biaya: 0,
        };
        kandidatAman.push({
          tuas: [rincian],
          pemilikTindakan: ["pembeli"],
          biaya: 0,
          pakaiLembur: false,
          pakaiMitra: false,
          mulaiProduksi: mulaiBaru,
          hasilUji: uji,
          vektor: bangunVektorDominasi([rincian], 0),
          kunciTahapUrut: "",
          indeksTenggatUrut: -1,
          idMitraUrut: "",
          kunciMitraSekunder: "",
        });
      } else {
        const mulaiMaks = dom[dom.length - 1];
        const ujiMaks = jalankanUjiJanjiTervalidasi({
          ...input,
          mulaiProduksi: mulaiMaks,
        });
        const rincian: RincianTuas = {
          kode: "L2",
          pemilik: "pembeli",
          majuHariKerja: dom.length,
          mulaiProduksiAwal: input.mulaiProduksi,
          tanggalAwal: input.hari[input.mulaiProduksi],
          mulaiProduksiBaru: mulaiMaks,
          tanggalBaru: input.hari[mulaiMaks],
          biaya: 0,
        };
        fallbackTerbaik = pilihFallbackLebihBaik(fallbackTerbaik, {
          tuas: [rincian],
          biaya: 0,
          hasilUji: ujiMaks,
        });
      }
    } else if (konfig.kode === "L3") {
      const dom = bangunDomainL3(
        input,
        tenggatTerurut,
        jenisHari,
        hariTanpaDataSet,
        konfig,
      );
      if (dom.length === 0) continue;

      const idx = konfig.indeksTenggat;
      const asal = tenggatTerurut[idx];

      const terbaik = cariBinerMinimal(1, dom.length, (j) => {
        const slotBaru = dom[j - 1];
        const tenggatBaru: TenggatInput[] = tenggatTerurut.map((t, m) =>
          m === idx
            ? { hari: slotBaru.hari, batas: slotBaru.batas, jumlah: t.jumlah }
            : { hari: t.hari, batas: t.batas, jumlah: t.jumlah },
        );
        const uji = jalankanUjiJanjiTervalidasi({ ...input, tenggat: tenggatBaru });
        const lolos =
          uji.status === "aman" &&
          minimumWajibTerpenuhi(uji.tenggat, input.minimumWajib);
        return { lolos, hasil: { slotBaru, uji } };
      });

      if (terbaik) {
        const { slotBaru, uji } = terbaik.hasil;
        const rincian: RincianTuas = {
          kode: "L3",
          pemilik: "pembeli",
          indeksTenggat: idx,
          mundurSlot: terbaik.nilai,
          hariAwal: asal.hari,
          tanggalAwal: asal.tanggal,
          batasAwal: asal.batas,
          slotAwal: asal.slot,
          hariBaru: slotBaru.hari,
          tanggalBaru: input.hari[slotBaru.hari],
          batasBaru: slotBaru.batas,
          slotBaru: batasKeSlot(slotBaru.batas),
          biaya: 0,
        };
        kandidatAman.push({
          tuas: [rincian],
          pemilikTindakan: ["pembeli"],
          biaya: 0,
          pakaiLembur: false,
          pakaiMitra: false,
          mulaiProduksi: input.mulaiProduksi,
          hasilUji: uji,
          vektor: bangunVektorDominasi([rincian], 0),
          kunciTahapUrut: "",
          indeksTenggatUrut: idx,
          idMitraUrut: "",
          kunciMitraSekunder: "",
        });
      } else {
        const slotMaks = dom[dom.length - 1];
        const tenggatMaks: TenggatInput[] = tenggatTerurut.map((t, m) =>
          m === idx
            ? { hari: slotMaks.hari, batas: slotMaks.batas, jumlah: t.jumlah }
            : { hari: t.hari, batas: t.batas, jumlah: t.jumlah },
        );
        const ujiMaks = jalankanUjiJanjiTervalidasi({
          ...input,
          tenggat: tenggatMaks,
        });
        const rincian: RincianTuas = {
          kode: "L3",
          pemilik: "pembeli",
          indeksTenggat: idx,
          mundurSlot: dom.length,
          hariAwal: asal.hari,
          tanggalAwal: asal.tanggal,
          batasAwal: asal.batas,
          slotAwal: asal.slot,
          hariBaru: slotMaks.hari,
          tanggalBaru: input.hari[slotMaks.hari],
          batasBaru: slotMaks.batas,
          slotBaru: batasKeSlot(slotMaks.batas),
          biaya: 0,
        };
        fallbackTerbaik = pilihFallbackLebihBaik(fallbackTerbaik, {
          tuas: [rincian],
          biaya: 0,
          hasilUji: ujiMaks,
        });
      }
    } else if (konfig.kode === "L4") {
      // L4 hanya bisa menghasilkan opsi aman bila tenggat 1 asli sudah memenuhi minimum wajib
      if (!minimumWajibTerpenuhi(tenggatTerurut, input.minimumWajib)) {
        continue;
      }
      const { kandidatAman: l4Aman, fallback: l4Fallback } = cariTuasL4(
        input,
        jenisHari,
        tenggatTerurut,
        konfig,
        profil,
      );
      if (l4Aman) {
        kandidatAman.push(l4Aman);
      } else if (l4Fallback) {
        fallbackTerbaik = pilihFallbackLebihBaik(fallbackTerbaik, l4Fallback);
      }
    }
  }

  // Tuas L6 (Mitra-lite, FR-NET-00, §8.5): ikut pencarian satu tuas bila tawaranMitra tersedia
  if (
    input.tawaranMitra &&
    input.tawaranMitra.length > 0 &&
    minimumWajibTerpenuhi(tenggatTerurut, input.minimumWajib)
  ) {
    const { kandidatAman: l6Aman, fallback: l6Fallback } = cariTuasL6(
      input,
      tenggatTerurut,
      input.tawaranMitra,
    );
    kandidatAman.push(...l6Aman);
    if (l6Fallback) {
      fallbackTerbaik = pilihFallbackLebihBaik(fallbackTerbaik, l6Fallback);
    }
  }

  // Langkah 5 (§8.6): buang duplikat & opsi terdominasi (hanya bandingkan komponen sejenis)
  const takTerdominasi: KandidatInternal[] = [];
  for (let i = 0; i < kandidatAman.length; i++) {
    const b = kandidatAman[i];
    let dibuang = false;
    for (let j = 0; j < kandidatAman.length; j++) {
      if (i === j) continue;
      const a = kandidatAman[j];
      if (mendominasi(a.vektor, b.vektor)) {
        dibuang = true;
        break;
      }
      if (j < i && vektorSama(a.vektor, b.vektor) && bandingkanKandidat(a, b) === 0) {
        dibuang = true;
        break;
      }
    }
    if (!dibuang) {
      takTerdominasi.push(b);
    }
  }

  // Langkah 6 (§8.6): urutkan per kelompok dan batasi opsi lembur maksimal 1
  takTerdominasi.sort(bandingkanKandidat);

  const terseleksi: KandidatInternal[] = [];
  let sudahAdaLembur = false;
  for (const k of takTerdominasi) {
    if (k.pakaiLembur) {
      if (sudahAdaLembur) continue;
      sudahAdaLembur = true;
    }
    terseleksi.push(k);
    if (terseleksi.length === 3) break;
  }

  // Langkah 7 (§8.6): kembalikan maksimal 3 opsi
  if (terseleksi.length > 0) {
    const opsi = terseleksi.map((k, idx) =>
      buatOpsiDariHasil(
        input,
        k.mulaiProduksi,
        k.tuas,
        k.pemilikTindakan,
        k.biaya,
        k.pakaiLembur,
        k.pakaiMitra,
        k.hasilUji,
        idx + 1,
      ),
    );
    return {
      status: "aman",
      statusAsli: hasilAsli.status,
      perluPerubahan: true,
      hasilAsli,
      opsi,
      ditahan: null,
      hariTanpaData: [],
    };
  }

  // Langkah 8 (§8.6): uji batas atas sebelum menyatakan ditahan
  const ditahan = jalankanUjiBatasAtas(
    input,
    hasilAsli,
    jenisHari,
    hariTanpaDataSet,
    tenggatTerurut,
    profil,
    fallbackTerbaik,
  );

  return {
    status: "ditahan",
    statusAsli: hasilAsli.status,
    perluPerubahan: true,
    hasilAsli,
    opsi: [],
    ditahan,
    hariTanpaData: [],
  };
}
