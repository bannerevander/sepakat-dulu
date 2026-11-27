import { PROFIL_YURISDIKSI_ID, type BarisKartuBukti, type HasilJalanAman, type HasilTanggalSemuaSiap, type OpsiJalanAman } from "@sepakat/engine";
import { z } from "zod";
import type { KodeGalatPenawaran, SlotTenggat } from "./kontrak";

const tanggal = z.iso.date().refine((nilai) => !nilai.startsWith("0000"));
const unit = z.number().int().min(0).max(2_147_483_647);
const label = z.string().trim().min(1).max(100);
const idTahap = z.uuid();
// D-24: satu peran UMKM per akun; bidang lama `peran` masih diterima dari klien lama tetapi diabaikan.
const peran = z.enum(["pemilik", "kepala_produksi"]).optional();
const jenisHari = z.enum(["kerja", "libur", "istirahat"]);
const batasSlot = z.enum(["sebelum_produksi", "setelah_produksi"]);
const batas = PROFIL_YURISDIKSI_ID.batasLembur;

const koordinat = z.strictObject({ idTahap, tanggal });
const selKapasitas = koordinat.extend({ jenisHari, kapasitasNormal: unit, cadangan: unit })
  .refine((sel) => sel.cadangan <= sel.kapasitasNormal &&
    (sel.jenisHari === "kerja" || sel.kapasitasNormal === 0));
const kebijakanLembur = z.strictObject({
  jamPerHari: unit.max(batas.hari ?? 4),
  jamPerMinggu: unit.max(batas.minggu ?? 18),
  unitPerJam: z.number().min(0).max(2_147_483_647),
  tarifJamPertama: unit,
  tarifJamBerikutnya: unit,
  aktif: z.boolean(),
}).refine((k) => !k.aktif || (k.unitPerJam > 0 && k.jamPerHari > 0 && k.jamPerMinggu > 0));

export const kueriKapasitas = z.strictObject({
  dari: tanggal,
  hari: z.string().regex(/^(?:[1-9]|[12][0-9]|3[01])$/).transform(Number).default(14),
});
const selUnik = (sel: z.infer<typeof koordinat>[]) =>
  new Set(sel.map(({ idTahap, tanggal }) => idTahap.toLowerCase() + "/" + tanggal)).size === sel.length;
export const ubahKapasitas = z.strictObject({ peran, sel: z.array(selKapasitas).min(1).max(50).refine(selUnik) });
export const sahkanKapasitas = z.strictObject({ peran, sel: z.array(koordinat).min(1).max(100).refine(selUnik) });
export const ubahPengaturanProduksi = z.strictObject({
  peran,
  tahap: z.array(z.strictObject({ idTahap, delta: unit, lembur: kebijakanLembur })).min(1).max(5)
    .refine((tahap) => new Set(tahap.map((t) => t.idTahap.toLowerCase())).size === tahap.length),
});
export const simpanLaporHarian = z.strictObject({
  peran, idTahap, tanggal, keluargaProduk: label, rencana: unit, aktualLolosQc: unit, menitLembur: unit,
});
export const kueriSaran = z.strictObject({ keluargaProduk: label.default("tas") });
export const kueriDasbor = z.strictObject({ rentang: z.enum(["7", "30"]).transform(Number).default(7) });
export const catatMitra = z.strictObject({
  peran, namaSamaran: label, jumlah: unit.min(1), tanggalSiap: tanggal, slotSiap: batasSlot,
  hargaPerUnit: unit, berlakuSampai: tanggal,
});
export const catatPesanan = z.strictObject({
  peran, labelPembeli: label, keluargaProduk: label, jumlahTotal: unit.min(1),
  // D-26: dicatat dari permintaan pembeli → pesanan terikat ke akun pembeli itu.
  idPermintaan: z.uuid().optional(),
  jumlahTerserah: unit.default(0), stokJadi: unit.default(0), prasyarat: tanggal,
  aturanSerah: z.enum(["bertahap", "wajib_lengkap"]),
  minimumWajib: unit.nullable().default(null), prasyaratBisaDimajukan: z.boolean().default(false),
  tenggat: z.array(z.strictObject({
    tanggal, batas: batasSlot, jumlah: unit.min(1), bolehDigeser: z.boolean().default(false),
  })).min(1).max(2),
}).superRefine((r, ctx) => {
  const [awal, akhir] = r.tenggat;
  if (r.jumlahTerserah > r.jumlahTotal || (r.minimumWajib ?? 0) > awal.jumlah ||
    (r.aturanSerah === "wajib_lengkap" && akhir) ||
    (akhir && (akhir.tanggal < awal.tanggal ||
      (akhir.tanggal === awal.tanggal && (awal.batas !== "sebelum_produksi" || akhir.batas !== "setelah_produksi"))))) {
    ctx.addIssue({ code: "custom", message: "INPUT_TIDAK_VALID" });
  }
});

export type UbahKapasitas = z.input<typeof ubahKapasitas>;
export type SahkanKapasitas = z.input<typeof sahkanKapasitas>;
export type UbahPengaturanProduksi = z.input<typeof ubahPengaturanProduksi>;
export type SimpanLaporHarian = z.input<typeof simpanLaporHarian>;
export type CatatMitra = z.input<typeof catatMitra>;
export type CatatPesanan = z.input<typeof catatPesanan>;
export type KodeGalatPemasok = KodeGalatPenawaran;
export type HasilSesiDemo = { idWorkspace: string; kedaluwarsaPada: string };
export type HasilCatatPesanan = { idPesanan: string; idPenawaran: string };
export type HasilSimpanPemasok = { tersimpan: true };
export type HasilUjiPenawaran = Pick<HasilJalanAman, "statusAsli" | "status" | "perluPerubahan" | "hariTanpaData"> & {
  inputSah: boolean;
  tenggatDiminta: (SlotTenggat & { jumlah: number })[];
  tenggat: (Pick<BarisKartuBukti, "tanggal" | "batas" | "siapNominal" | "siapTerburuk" | "kekurangan" | "tahapPembatas"> & {
    dibutuhkan: number;
    skenarioTerburuk: Pick<NonNullable<BarisKartuBukti["skenarioTerburuk"]>, "tanggal" | "namaTahap" | "delta"> | null;
  })[];
  delta: Record<string, number>;
  cadanganPemulihanMaksTahap: number | null;
  tanggalSemuaSiapTerburuk: HasilTanggalSemuaSiap;
  sidikJari: string;
  opsi: Pick<OpsiJalanAman, "urutan" | "tuas" | "tenggat" | "biaya" | "pemilikTindakan" | "pakaiLembur" | "tanggalMulaiProduksi">[];
};

export type InfoTahap = { idTahap: string; kunci: string; nama: string; satuan: string };
export type HasilKapasitas = {
  tahap: (InfoTahap & {
    sel: {
      tanggal: string;
      jenisHari: z.infer<typeof jenisHari> | "tidak_diketahui";
      kapasitasNormal: number | null;
      cadangan: number | null;
      disahkanPada: string | null;
      status: "sah" | "perkiraan" | "tidak_diketahui";
      terpakai: number;
    }[];
  })[];
};

export type HasilPengaturanProduksi = {
  tahap: (InfoTahap & {
    delta: number;
    deltaDisahkanPada: string | null;
    lembur: z.infer<typeof kebijakanLembur> & { disahkanPada: string | null };
  })[];
};

export type HasilSaran = {
  keluargaProduk: string;
  tahap: (InfoTahap & {
    n: number;
    dari: string | null;
    sampai: string | null;
    deltaSaatIni: number;
    saran: number | null;
  })[];
};

export type TawaranMitra = {
  id: string;
  namaSamaran: string;
  jumlah: number;
  tanggalSiap: string;
  slotSiap: SlotTenggat["batas"];
  hargaPerUnit: number;
  berlakuSampai: string;
  terpakai: number;
};
export type HasilMitra = { tawaran: TawaranMitra[] };

type Rasio = { pembilang: number; penyebut: number };
export type HasilDasbor = {
  dari: string;
  sampai: string;
  ditepati: Rasio | null;
  ditahan: number;
  lembur: { menitPengecualian: number; menitRealisasi: number; batasMenitMingguan: number } | null;
  unitMitra: number;
  pesananLainAman: Rasio | null;
  akurasi: (InfoTahap & { nilai: number | null })[];
};
