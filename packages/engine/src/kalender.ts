// Utilitas kalender murni berbasis aritmetika bilangan bulat (tanpa Date / zona waktu).
import type {
  BatasWaktuTenggat,
  JenisHari,
  SlotHari,
  TanggalLokal,
} from "./tipe";

const POLA_TANGGAL = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface KomponenTanggal {
  tahun: number;
  bulan: number;
  tanggal: number;
  hariEpoch: number;
}

function adalahTahunKabisat(tahun: number): boolean {
  return (tahun % 4 === 0 && tahun % 100 !== 0) || tahun % 400 === 0;
}

function jumlahHariDalamBulan(tahun: number, bulan: number): number {
  switch (bulan) {
    case 2:
      return adalahTahunKabisat(tahun) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

/** Konversi Gregorian ke hari sejak 1970-01-01 (algoritma Howard Hinnant). */
function hariDariSipil(tahun: number, bulan: number, tanggal: number): number {
  const yr = bulan <= 2 ? tahun - 1 : tahun;
  const era = Math.floor(yr / 400);
  const yoe = yr - era * 400;
  const doy =
    Math.floor((153 * (bulan + (bulan > 2 ? -3 : 9)) + 2) / 5) + tanggal - 1;
  const doe =
    yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function sipilDariHari(hariEpoch: number): TanggalLokal {
  const z = hariEpoch + 719468;
  const era = Math.floor((z >= 0 ? z : z - 146096) / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) /
      365,
  );
  const yr = yoe + era * 400;
  const doy =
    doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  const y = m <= 2 ? yr + 1 : yr;
  return (
    String(y).padStart(4, "0") +
    "-" +
    String(m).padStart(2, "0") +
    "-" +
    String(d).padStart(2, "0")
  );
}

/** Mem-parsing dan memvalidasi tanggal "YYYY-MM-DD" secara murni. */
export function parseTanggalLokal(str: TanggalLokal): KomponenTanggal | null {
  if (typeof str !== "string") return null;
  const cocok = POLA_TANGGAL.exec(str);
  if (!cocok) return null;

  const tahun = Number(cocok[1]);
  const bulan = Number(cocok[2]);
  const tanggal = Number(cocok[3]);

  if (bulan < 1 || bulan > 12) return null;
  if (tanggal < 1 || tanggal > jumlahHariDalamBulan(tahun, bulan)) return null;

  return {
    tahun,
    bulan,
    tanggal,
    hariEpoch: hariDariSipil(tahun, bulan, tanggal),
  };
}

/** Mengembalikan tanggal Senin dari minggu (Senin–Minggu, §5) yang memuat `tgl`. */
export function kunciMingguSenin(tgl: TanggalLokal): TanggalLokal {
  const parsed = parseTanggalLokal(tgl);
  if (!parsed) {
    throw new Error(`Tanggal tidak valid: ${tgl}`);
  }
  // 1970-01-01 adalah Kamis (indeks 4 dengan Minggu=0, Senin=1, ..., Sabtu=6)
  const hariDalamMinggu = (((parsed.hariEpoch + 4) % 7) + 7) % 7;
  const offsetDariSenin = (hariDalamMinggu + 6) % 7;
  return sipilDariHari(parsed.hariEpoch - offsetDariSenin);
}

export function kunciBulan(tgl: TanggalLokal): string {
  return tgl.slice(0, 7);
}

export function kunciKuartal(tgl: TanggalLokal): string {
  const bulan = Number(tgl.slice(5, 7));
  const kuartal = Math.floor((bulan - 1) / 3) + 1;
  return `${tgl.slice(0, 4)}-Q${kuartal}`;
}

export function kunciTahun(tgl: TanggalLokal): string {
  return tgl.slice(0, 4);
}

export function batasKeSlot(batas: BatasWaktuTenggat): SlotHari {
  return batas === "sebelum_produksi" ? "pagi" : "sore";
}

/** e_m = D_m untuk setelah_produksi, D_m - 1 untuk sebelum_produksi (§8.3). */
export function indeksEfektifTenggat(
  indeksHari: number,
  batas: BatasWaktuTenggat,
): number {
  return batas === "setelah_produksi" ? indeksHari : indeksHari - 1;
}

/** Nilai urutan slot lokal: hari * 2 + (pagi ? 0 : 1). */
export function nilaiSlotLokal(
  indeksHari: number,
  batas: BatasWaktuTenggat,
): number {
  return indeksHari * 2 + (batas === "sebelum_produksi" ? 0 : 1);
}

/**
 * Membandingkan dua slot tanggal lokal (YYYY-MM-DD, lalu sebelum_produksi < setelah_produksi).
 * Mengembalikan < 0 bila A lebih awal dari B, 0 bila sama, > 0 bila A lebih akhir dari B.
 */
export function bandingkanSlotTanggal(
  tanggalA: TanggalLokal,
  batasA: BatasWaktuTenggat,
  tanggalB: TanggalLokal,
  batasB: BatasWaktuTenggat,
): number {
  if (tanggalA !== tanggalB) {
    return tanggalA < tanggalB ? -1 : 1;
  }
  const nilaiA = batasA === "sebelum_produksi" ? 0 : 1;
  const nilaiB = batasB === "sebelum_produksi" ? 0 : 1;
  return nilaiA - nilaiB;
}

export function normalisasiJenisHari(
  jumlahHari: number,
  jenisHari?: JenisHari[],
): JenisHari[] {
  if (!jenisHari) {
    return Array.from({ length: jumlahHari }, () => "kerja" as const);
  }
  return jenisHari.slice();
}
