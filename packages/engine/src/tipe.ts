// Kontrak tipe mesin hitung Sepakat Dulu (requirement §8, §12.1, NFR-I-04).
// FILE KONTRAK: perubahan antarmuka publik memerlukan persetujuan project lead.

/** Tanggal lokal workspace berformat "YYYY-MM-DD" (tanpa zona waktu). */
export type TanggalLokal = string;

/** Slot waktu dalam satu hari kerja untuk tampilan dan pergeseran L3. */
export type SlotHari = "pagi" | "sore";

/**
 * Batas waktu tenggat:
 * - "sebelum_produksi" = pagi (dihitung sampai sore hari sebelumnya, e_m = D_m - 1)
 * - "setelah_produksi" = sore (dihitung sampai sore hari itu, e_m = D_m)
 */
export type BatasWaktuTenggat = "sebelum_produksi" | "setelah_produksi";

/** Jenis hari pada kalender kapasitas (§9 kapasitas_harian). */
export type JenisHari = "kerja" | "libur" | "istirahat" | "tidak_diketahui";

/** Aturan penyerahan pesanan (§8.2). */
export type AturanSerah = "bertahap" | "wajib_lengkap";

/** Status hasil Uji Hari Apes (FR-ENG-02, §8.3, §8.4). */
export type StatusUjiJanji =
  | "aman"
  | "rapuh"
  | "tidak_layak"
  | "butuh_data_kalender";

/** Status hasil pencarian Jalan Aman (FR-ENG-03, §8.6). */
export type StatusJalanAman = "aman" | "ditahan" | "butuh_data_kalender";

/** Alasan penahanan setelah uji batas atas (§8.6 langkah 8). */
export type AlasanDitahan = "tidak_mungkin" | "belum_ditemukan";

/** Kode tuas perubahan (§8.5). P0 memakai L1–L4; L5–L6 disiapkan untuk urutan P1/P2. */
export type KodeTuas = "L1" | "L2" | "L3" | "L4" | "L5" | "L6";

/** Pemilik tindakan untuk setiap perubahan (§8.5). */
export type PemilikTindakan =
  | "pembeli"
  | "kepala_produksi"
  | "pemasok"
  | "mitra";

/** Kode galat validasi deterministik untuk dipetakan ke kamus i18n. */
export type KodeGalatMesin =
  | "HORIZON_KOSONG"
  | "HORIZON_TERLALU_PANJANG"
  | "TANGGAL_TIDAK_VALID"
  | "TANGGAL_TIDAK_URUT"
  | "JENIS_HARI_TIDAK_COCOK"
  | "TAHAP_TIDAK_VALID"
  | "TAHAP_DUPLIKAT"
  | "LAG_TAHAP_PERTAMA_BUKAN_NOL"
  | "LAG_TIDAK_VALID"
  | "DIMENSI_BEBAS_TIDAK_COCOK"
  | "DIMENSI_EKSTRA_TIDAK_COCOK"
  | "JUMLAH_NEGATIF"
  | "JUMLAH_PECAHAN"
  | "STOK_MELEBIHI_SISA_SERAH"
  | "BATCH_TIDAK_VALID"
  | "MULAI_PRODUKSI_TIDAK_VALID"
  | "TENGGAT_KOSONG"
  | "TENGGAT_TERLALU_BANYAK"
  | "TENGGAT_HARI_TIDAK_VALID"
  | "TENGGAT_JUMLAH_TIDAK_POSITIF"
  | "TENGGAT_SLOT_SAMA"
  | "TOTAL_TENGGAT_TIDAK_COCOK"
  | "TENGGAT_BUKAN_KELIPATAN_BATCH"
  | "MINIMUM_WAJIB_TIDAK_VALID"
  | "DELTA_TIDAK_VALID"
  | "GAMMA_TIDAK_VALID"
  | "KEBIJAKAN_LEMBUR_TIDAK_VALID"
  | "TUAS_TIDAK_VALID"
  | "TAWARAN_MITRA_TIDAK_VALID"
  | "PROFIL_YURISDIKSI_TIDAK_VALID";

/** Detail galat validasi terstruktur (tanpa ketergantungan i18n di dalam mesin). */
export interface InfoGalatMesin {
  kode: KodeGalatMesin;
  field: string;
  pesan: string;
  detail?: Record<string, number | string>;
}

/** Error yang dilempar saat input melanggar prasyarat keras (AT-09, INV-1, INV-10). */
export class GalatValidasiMesin extends Error {
  readonly kode: KodeGalatMesin;
  readonly field: string;
  readonly detail?: Record<string, number | string>;
  readonly semuaGalat: readonly InfoGalatMesin[];

  constructor(galat: readonly InfoGalatMesin[]) {
    const utama = galat[0] ?? {
      kode: "TUAS_TIDAK_VALID" as KodeGalatMesin,
      field: "input",
      pesan: "Input mesin tidak valid.",
    };
    super(utama.pesan);
    this.name = "GalatValidasiMesin";
    this.kode = utama.kode;
    this.field = utama.field;
    this.detail = utama.detail;
    this.semuaGalat = galat;
  }
}

/** Hasil pemeriksaan validasi non-throwing. */
export type HasilValidasi =
  | { valid: true }
  | { valid: false; galat: InfoGalatMesin[] };

/** Profil batas lembur yurisdiksi (NFR-I-04, §12.1). Kolom null = tidak berlaku. */
export interface BatasLemburYurisdiksi {
  hari: number | null;
  minggu: number | null;
  bulan: number | null;
  kuartal: number | null;
  tahun: number | null;
}

/** Profil yurisdiksi terpisah dari kode UJI/CARI (NFR-I-04). */
export interface ProfilYurisdiksi {
  kode: string;
  batasLembur: BatasLemburYurisdiksi;
  /** Ambang jam lembur harian yang memicu pengingat konsumsi (PP 35/2021 Pasal 29: 4 jam). */
  ambangKonsumsiJam: number | null;
}

/** Profil default Indonesia sesuai PP No. 35 Tahun 2021 Pasal 26 & 29 (batas keras). */
export const PROFIL_YURISDIKSI_ID: Readonly<ProfilYurisdiksi> = Object.freeze({
  kode: "ID",
  batasLembur: Object.freeze({
    hari: 4,
    minggu: 18,
    bulan: null,
    kuartal: null,
    tahun: null,
  }),
  ambangKonsumsiJam: 4,
});

/** Tahap produksi linear (§8.2). Laju lembur hanya berasal dari KebijakanLembur. */
export interface Tahap {
  kunci: string;
  nama: string;
  lagHari: 0 | 1;
}

/** Kebijakan dan saldo lembur untuk satu tahap (§8.2, FR-WS-04, §12.1). */
export interface KebijakanLembur {
  kunciTahap: string;
  /** Laju tambahan unit per jam lembur; konversi per sel dibulatkan ke bawah. */
  unitPerJam: number;
  /** Batas bengkel (jam/hari); mesin tetap memotong pada batas keras profil yurisdiksi. */
  jamPerHari: number;
  /** Batas bengkel (jam/minggu); mesin tetap memotong pada batas keras profil yurisdiksi. */
  jamPerMinggu: number;
  /** Sisa jatah lembur harian (panjang = hari.length) setelah komitmen aktif lain. */
  sisaJamHari: number[];
  /** Sisa jatah lembur mingguan Senin–Minggu (panjang = hari.length, untuk minggu yang memuat hari[d]). */
  sisaJamMinggu: number[];
  /** Tarif rupiah (bilangan bulat) untuk jam lembur pertama pada suatu hari. */
  tarifJamPertama: number;
  /** Tarif rupiah (bilangan bulat) untuk jam lembur kedua dst. pada suatu hari. */
  tarifJamBerikutnya: number;
  /** Opsional: bila false, lembur tahap ini dinonaktifkan (default true). */
  aktif?: boolean;
  /** Opsional: jam lembur yang sudah terpakai pesanan lain pada hari[d] untuk hitung tarif bertingkat. */
  jamTerpakaiHari?: number[];
  /** Opsional: sisa jatah bulanan/kuartalan/tahunan untuk profil yurisdiksi non-ID (NFR-I-04). */
  sisaJamBulan?: number[];
  sisaJamKuartal?: number[];
  sisaJamTahun?: number[];
}

/** Tenggat penyerahan masukan (§8.2). */
export interface TenggatInput {
  /** Indeks ke array `hari` (0..hari.length-1). */
  hari: number;
  batas: BatasWaktuTenggat;
  /** Bilangan bulat > 0. Tenggat selain terakhir wajib kelipatan batch (AT-09). */
  jumlah: number;
}

/** Tenggat hasil yang dilengkapi tanggal dan slot tampilan. */
export interface TenggatTerjadwal extends TenggatInput {
  tanggal: TanggalLokal;
  slot: SlotHari;
}

/** Konfigurasi tuas L1: geser k batch dari tenggat 1 ke tenggat 2 (§8.5). */
export interface KonfigTuasL1 {
  kode: "L1";
  /** Biaya serah kedua (rupiah, bilangan bulat >= 0) bila tenggat 2 baru ditambahkan. */
  biayaSerahKedua?: number;
  /** Wajib bila permintaan asli hanya 1 tenggat dan pembeli sudah menyetujui slot tenggat 2. */
  tenggatKedua?: {
    hari: number;
    batas: BatasWaktuTenggat;
  };
}

/** Konfigurasi tuas L2: majukan prasyarat j hari kerja (§8.5). */
export interface KonfigTuasL2 {
  kode: "L2";
  /** Opsional: tanggal paling awal prasyarat boleh dimajukan (tidak pernah sebelum hariIni). */
  batasTanggalPalingAwal?: TanggalLokal;
}

/** Konfigurasi tuas L3: mundurkan satu tenggat sebanyak j slot (§8.5). */
export interface KonfigTuasL3 {
  kode: "L3";
  /** Indeks tenggat (pada daftar tenggat terurut slot) yang boleh digeser. */
  indeksTenggat: number;
  /** Opsional: batas maksimum slot pergeseran. */
  maksSlot?: number;
}

/** Konfigurasi tuas L4: lembur total h jam dengan penempatan serakah-tangguh (§8.5). */
export interface KonfigTuasL4 {
  kode: "L4";
  kebijakan: KebijakanLembur[];
}

/** Konfigurasi tuas yang diizinkan pada P0 (L1–L4). */
export type KonfigTuas =
  | KonfigTuasL1
  | KonfigTuasL2
  | KonfigTuasL3
  | KonfigTuasL4;

/** Tawaran kapasitas bengkel mitra untuk tuas L6 (FR-NET-00 Mitra-lite, §8.5). */
export interface TawaranMitraInput {
  id: string;
  nama: string;
  /** Sisa kuota yang masih bisa dipakai (sudah dikurangi terpakai, bilangan bulat >= 0). */
  jumlah: number;
  tanggalSiap: TanggalLokal;
  batasSiap: BatasWaktuTenggat;
  /** Harga per unit dalam rupiah (bilangan bulat >= 0). */
  hargaPerUnit: number;
}

/** Masukan lengkap mesin hitung (§8.2). */
export interface InputMesin {
  /** Tanggal lokal hari ini untuk batas L2 (tanpa Date.now()). */
  hariIni: TanggalLokal;
  /** Daftar tanggal lokal berurutan naik dalam horizon (1 <= H <= 31). */
  hari: TanggalLokal[];
  /** Opsional: jenis tiap hari (panjang = hari.length). Default semua "kerja". */
  jenisHari?: JenisHari[];
  /** Tahap produksi berurutan linear (1 <= S <= 5, lagHari tahap pertama = 0). */
  tahap: Tahap[];
  /**
   * Kapasitas bebas [s][d] untuk pesanan ini.
   * - `null` berarti hari tanpa data kalender ("tidak_diketahui", bukan 0).
   * - nilai negatif menandakan benturan lama (dideteksi lalu dijepit ke 0).
   */
  bebas: (number | null)[][];
  /** Opsional: kapasitas tambahan per sel [s][d] (mis. unit lembur L4) untuk evaluasi langsung. */
  ekstra?: number[][];
  /** Sisa serah total yang harus dipenuhi (N = jumlahTotal - jumlahTerserah). */
  sisaSerah: number;
  /** Stok jadi khusus pesanan yang sudah lolos definisi siap (F <= N). */
  stokJadi: number;
  /** Indeks hari prasyarat terpenuhi (R, 0..H-1). */
  mulaiProduksi: number;
  /** Daftar tenggat yang diminta (1..2). */
  tenggat: TenggatInput[];
  aturanSerah: AturanSerah;
  /** Kelipatan batch b >= 1. */
  kelipatanBatch: number;
  /** Minimum wajib tenggat 1; null -> pratinjau pemasok memakai 0 berlabel menunggu jawaban pembeli. */
  minimumWajib: number | null;
  /** Besar penurunan kapasitas Δ hari apes per kunci tahap (default 0). */
  delta: Record<string, number>;
  /** Jumlah hari apes yang diuji (MVP = 1). */
  gamma: 1;
  /** Daftar tuas yang boleh dicoba oleh cariJalanAman. */
  tuasDiizinkan: KonfigTuas[];
  /** Opsional: tawaran kapasitas bengkel mitra (Mitra-lite) yang boleh dipakai tuas L6 (§8.5, FR-NET-00). */
  tawaranMitra?: TawaranMitraInput[];
  /** Opsional: profil yurisdiksi untuk batas keras lembur (default PROFIL_YURISDIKSI_ID). */
  profilYurisdiksi?: ProfilYurisdiksi;
}

/** Masukan minimal untuk `hitungSiap` (§8.3). */
export interface InputHitungSiap {
  hari: TanggalLokal[];
  jenisHari?: JenisHari[];
  tahap: Tahap[];
  bebas: (number | null)[][];
  ekstra?: number[][];
  sisaSerah: number;
  stokJadi: number;
  mulaiProduksi: number;
}

/** Laporan benturan kapasitas lama (kapasitas bebas < 0 sebelum dijepit ke 0). */
export interface InfoBenturan {
  indeksTahap: number;
  kunciTahap: string;
  namaTahap: string;
  indeksHari: number;
  tanggal: TanggalLokal;
  kekurangan: number;
}

/** Info tahap pembatas pada suatu indeks hari efektif (§8.3). */
export interface InfoTahapPembatas {
  indeksTahap: number;
  kunciTahap: string;
  namaTahap: string;
  kapasitasPotensialTahap: number;
}

/** Keluaran `hitungSiap` (FR-ENG-01, §8.3). */
export interface HasilHitungSiap {
  sisaSerah: number;
  stokJadi: number;
  produksiDibutuhkan: number;
  /** Jumlah siap kumulatif pada sore setiap hari d (otomatis <= sisaSerah). */
  siap: number[];
  /** Siap sebelum hari ke-0 (= stokJadi). */
  siapSebelumHorizon: number;
  /** Kapasitas potensial kumulatif pada sore setiap hari d (pasokan hulu tidak dibatasi P). */
  kapasitasPotensial: number[];
  /** Kumulatif selesai per tahap dan hari C_s(d). */
  kumulatifTahap: number[][];
  /** Produksi per tahap dan hari produksi_s(d) = C_s(d) - C_s(d-1). */
  produksi: number[][];
  /** Benturan kapasitas lama yang terdeteksi sebelum bebas dijepit ke 0. */
  benturan: InfoBenturan[];
  /** Indeks hari yang memuat data kalender tidak diketahui. */
  hariTanpaData: TanggalLokal[];
}

/** Detail skenario hari apes yang menghasilkan siap terburuk pada satu tenggat. */
export interface SkenarioHariApes {
  indeksHari: number;
  tanggal: TanggalLokal;
  indeksTahap: number;
  kunciTahap: string;
  namaTahap: string;
  delta: number;
}

/** Satu baris Kartu Bukti Hitungan per tenggat (FR-ENG-04). */
export interface BarisKartuBukti {
  urutanTenggat: number;
  indeksHari: number;
  tanggal: TanggalLokal;
  batas: BatasWaktuTenggat;
  slot: SlotHari;
  indeksEfektif: number;
  jumlahTenggat: number;
  kebutuhanKumulatif: number;
  kapasitasKumulatif: number;
  siapNominal: number;
  siapTerburuk: number;
  skenarioTerburuk: SkenarioHariApes | null;
  marginNominal: number;
  marginTerburuk: number;
  kekurangan: number;
  tahapPembatas: InfoTahapPembatas;
}

/** Reservasi kapasitas tangguh untuk satu tahap (§8.4a). */
export interface ReservasiTahap {
  indeksTahap: number;
  kunciTahap: string;
  namaTahap: string;
  /** Reservasi harian per hari d: max_σ produksi_σ,s(d). */
  harian: number[];
  /** Produksi nominal harian: produksi_σ0,s(d). */
  nominalHarian: number[];
  /** Cadangan pemulihan harian: reservasi - nominal (>= 0). */
  cadanganPemulihanHarian: number[];
  totalReservasi: number;
  totalNominal: number;
  totalCadanganPemulihan: number;
}

/** Jadwal reservasi kapasitas tangguh lengkap (§8.4a, AT-23, INV-11). */
export interface JadwalReservasi {
  /** Matriks reservasi[s][d] = max_σ produksi_σ,s(d). */
  reservasi: number[][];
  /** Matriks produksiNominal[s][d] = produksi_σ0,s(d). */
  produksiNominal: number[][];
  /** Matriks cadanganPemulihan[s][d] = reservasi[s][d] - produksiNominal[s][d]. */
  cadanganPemulihan: number[][];
  /** Rincian per kunci tahap. */
  perTahap: Record<string, ReservasiTahap>;
  /** Cadangan pemulihan maksimum di antara seluruh tahap (unit produk). */
  cadanganPemulihanMaksTahap: number;
  /** Jumlah cadangan pemulihan di semua sel tahap-hari. */
  totalSelCadanganPemulihan: number;
}

/** Kartu Bukti Hitungan lengkap (FR-ENG-04). */
export interface KartuBuktiHitungan {
  baris: BarisKartuBukti[];
  sidikJariInput: string;
  cadanganPemulihanMaksTahap: number;
  cadanganPemulihanPerTahap: Record<string, number>;
  menungguJawabanPembeli: boolean;
}

/** Tanggal paling awal seluruh sisa serah siap (FR-ENG-05). */
export type HasilTanggalSemuaSiap =
  | {
      status: "siap";
      indeksHari: number;
      tanggal: TanggalLokal;
      batas: BatasWaktuTenggat;
      slot: SlotHari;
    }
  | {
      status: "butuh_data_kalender";
      tanggalTerakhirDiketahui: TanggalLokal | null;
    };

/** Keluaran `ujiJanji` (FR-ENG-02, FR-ENG-04, FR-ENG-05, §8.4, §8.4a). */
export interface HasilUjiJanji {
  status: StatusUjiJanji;
  tenggat: TenggatTerjadwal[];
  kartuBukti: KartuBuktiHitungan | null;
  reservasi: JadwalReservasi | null;
  tanggalSemuaSiapNominal: HasilTanggalSemuaSiap;
  tanggalSemuaSiapTerburuk: HasilTanggalSemuaSiap;
  benturan: InfoBenturan[];
  hariTanpaData: TanggalLokal[];
}

/** Rincian satu sel penempatan lembur L4. */
export interface PenempatanLemburSel {
  indeksTahap: number;
  kunciTahap: string;
  namaTahap: string;
  indeksHari: number;
  tanggal: TanggalLokal;
  jam: number;
  tambahanUnit: number;
  biaya: number;
  /** True bila total lembur hari ini (lama + baru) mencapai ambang konsumsi yurisdiksi. */
  perluPengingatKonsumsi: boolean;
}

/** Rincian tuas yang diterapkan pada satu opsi Jalan Aman. */
export type RincianTuas =
  | {
      kode: "L1";
      pemilik: "pembeli";
      jumlahBatch: number;
      jumlahUnit: number;
      tenggatKeduaBaru: boolean;
      biaya: number;
    }
  | {
      kode: "L2";
      pemilik: "pembeli";
      majuHariKerja: number;
      mulaiProduksiAwal: number;
      tanggalAwal: TanggalLokal;
      mulaiProduksiBaru: number;
      tanggalBaru: TanggalLokal;
      biaya: 0;
    }
  | {
      kode: "L3";
      pemilik: "pembeli";
      indeksTenggat: number;
      mundurSlot: number;
      hariAwal: number;
      tanggalAwal: TanggalLokal;
      batasAwal: BatasWaktuTenggat;
      slotAwal: SlotHari;
      hariBaru: number;
      tanggalBaru: TanggalLokal;
      batasBaru: BatasWaktuTenggat;
      slotBaru: SlotHari;
      biaya: 0;
    }
  | {
      kode: "L4";
      pemilik: "kepala_produksi";
      totalJam: number;
      penempatan: PenempatanLemburSel[];
      biaya: number;
      perluPengingatKonsumsi: boolean;
    }
  | {
      kode: "L6";
      pemilik: "pemasok";
      idMitra: string;
      namaMitra: string;
      jumlahUnit: number;
      tanggalSiap: TanggalLokal;
      batasSiap: BatasWaktuTenggat;
      hargaPerUnit: number;
      biaya: number;
    };

/** Satu opsi Jalan Aman yang lolos `ujiJanji` (§8.6). */
export interface OpsiJalanAman {
  urutan: number;
  tuas: RincianTuas[];
  pemilikTindakan: PemilikTindakan[];
  biaya: number;
  pakaiLembur: boolean;
  pakaiMitra: boolean;
  mulaiProduksi: number;
  tanggalMulaiProduksi: TanggalLokal;
  tenggat: TenggatTerjadwal[];
  kartuBukti: KartuBuktiHitungan;
  reservasi: JadwalReservasi;
  tanggalSemuaSiapNominal: HasilTanggalSemuaSiap;
  tanggalSemuaSiapTerburuk: HasilTanggalSemuaSiap;
}

/** Ringkasan uji batas atas saat status `ditahan` (§8.6 langkah 8, AT-06). */
export interface HasilUjiBatasAtas {
  alasan: AlasanDitahan;
  kekuranganTerhadapMinimum: number;
  kekuranganPerTenggat: number[];
  siapTerburukMaksimum: number;
  siapTerburukPerTenggat: number[];
  tanggalSemuaSiapNominal: HasilTanggalSemuaSiap;
  tanggalSemuaSiapTerburuk: HasilTanggalSemuaSiap;
  kandidatTerbaik: {
    tuas: RincianTuas[];
    biaya: number;
    hasilUji: HasilUjiJanji;
  } | null;
}

/** Keluaran `cariJalanAman` (FR-ENG-03, §8.6). */
export interface HasilJalanAman {
  status: StatusJalanAman;
  statusAsli: StatusUjiJanji;
  perluPerubahan: boolean;
  hasilAsli: HasilUjiJanji;
  /** 1 opsi bila permintaan asli sudah aman; 1..3 opsi bila Jalan Aman ditemukan; [] bila ditahan/butuh data. */
  opsi: OpsiJalanAman[];
  /** Terisi hanya saat status === "ditahan". */
  ditahan: HasilUjiBatasAtas | null;
  hariTanpaData: TanggalLokal[];
}

/** Jumlah hari kerja minimum agar saran Δ diterbitkan (FR-LEARN-01, §8.8). */
export const MINIMUM_HARI_SARAN_DELTA = 10 as const;

/** Persentil metode nearest-rank untuk saran Δ (§8.8, ADR-7). */
export const PERSENTIL_SARAN_DELTA = 80 as const;

/** Status hasil perhitungan saran Δ (§8.8, FR-LEARN-01). */
export type StatusSaranDelta = "ada_saran" | "data_kurang";

/** Rentang tanggal lokal terhitung dari awal sampai akhir (§8.8, FR-LEARN-01). */
export interface RentangTanggal {
  mulai: TanggalLokal;
  akhir: TanggalLokal;
}

/** Satu catatan Lapor Harian untuk perhitungan saran Δ (§8.8, §9 lapor_harian). */
export interface CatatanLaporHarian {
  /** Tanggal lokal laporan berformat "YYYY-MM-DD". */
  tanggal: TanggalLokal;
  /** Rencana produksi harian (unit, bilangan bulat >= 0), atau null/undefined bila hari tanpa data. */
  rencana?: number | null;
  /** Aktual lolos QC harian (unit, bilangan bulat >= 0), atau null/undefined bila hari tanpa data. */
  aktual?: number | null;
  /** Opsional: jenis hari kalender (default "kerja"). Selain "kerja" diabaikan. */
  jenisHari?: JenisHari;
  /** Opsional: bila diisi dan tidak sama dengan input.kunciTahap, catatan diabaikan. */
  kunciTahap?: string;
  /** Opsional: bila diisi dan tidak sama dengan input.keluargaProduk, catatan diabaikan. */
  keluargaProduk?: string;
}

/** Masukan `sarankanDelta` (FR-LEARN-01, FR-LEARN-02, §8.8). */
export interface InputSarankanDelta {
  /** Kunci tahap produksi yang dihitung saran Δ-nya (mis. "jahit"). */
  kunciTahap: string;
  /** Keluarga produk yang sebanding (mis. "tas"). */
  keluargaProduk: string;
  /** Opsional: nilai Δ saat ini pada tahap tersebut (default 0, bilangan bulat >= 0). */
  deltaSaatIni?: number;
  /** Daftar catatan Lapor Harian (urutan tidak memengaruhi hasil). */
  laporan: readonly CatatanLaporHarian[];
  /** Opsional: peta jenis hari per tanggal untuk menyaring hari libur/istirahat/tidak_diketahui. */
  kalenderHari?: Readonly<Record<TanggalLokal, JenisHari>>;
}

/** Bidang bersama keluaran `sarankanDelta` (§8.8). */
export interface DasarHasilSarankanDelta {
  kunciTahap: string;
  keluargaProduk: string;
  /** Jumlah hari kerja sebanding dengan data lengkap yang dihitung (n). */
  n: number;
  /** Jumlah hari kerja minimum agar saran diterbitkan (10, FR-LEARN-01). */
  minimumHari: typeof MINIMUM_HARI_SARAN_DELTA;
  /** Jumlah catatan masukan yang diabaikan (libur, istirahat, tanpa data, tahap/produk lain). */
  jumlahDiabaikan: number;
  /** Rentang tanggal paling awal sampai paling akhir dari n hari terhitung, atau null bila n === 0. */
  rentangTanggal: RentangTanggal | null;
  /** Nilai Δ saat ini (tidak pernah diubah otomatis oleh mesin, FR-LEARN-02). */
  deltaSaatIni: number;
  /** Daftar kekurangan harian terurut menaik: max(0, rencana - aktual), panjang = n. */
  kekuranganTerurut: number[];
  /** Penerapan saran selalu memerlukan persetujuan kepala produksi (FR-LEARN-02). */
  butuhPersetujuanKepalaProduksi: true;
}

/** Keluaran `sarankanDelta` (FR-LEARN-01, FR-LEARN-02, §8.8). */
export type HasilSarankanDelta =
  | (DasarHasilSarankanDelta & {
      status: "ada_saran";
      rentangTanggal: RentangTanggal;
      /** Saran Δ = persentil ke-80 metode nearest-rank (elemen ke-⌈0,8 · n⌉). */
      deltaSaran: number;
      /** Persentil metode nearest-rank yang dipakai (80). */
      persentil: typeof PERSENTIL_SARAN_DELTA;
      /** Peringkat 1-indexed yang diambil: ⌈0,8 · n⌉. */
      peringkatTerpilih: number;
      /** Selisih deltaSaran - deltaSaatIni. */
      selisihDariSaatIni: number;
    })
  | (DasarHasilSarankanDelta & {
      status: "data_kurang";
      /** Tidak ada saran saat n < 10; Δ manual tetap dipakai. */
      deltaSaran: null;
      /** Tambahan hari kerja sebanding yang masih dibutuhkan (10 - n). */
      kurangHari: number;
    });
