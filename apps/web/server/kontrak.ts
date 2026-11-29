import type { KodeGalatMesin, PemilikTindakan } from "@sepakat/engine";
import { z } from "zod";

const unit = z.number().int().nonnegative().max(2_147_483_647);
export const idPenawaran = z.uuid();
export const tokenPembeli = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
// Header Idempotency-Key wajib pada POST /api/penawaran/:id/konfirmasi dan POST /api/b/:token/respons.
export const kunciIdempoten = z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
export const minimumPembeli = z.strictObject({
  minimum: unit,
  bertahap: z.boolean(),
});
const sidikJari = z.string().regex(/^[a-f0-9]{64}$/);
export const responsPembeli = z.discriminatedUnion("jenis", [
  z.strictObject({ jenis: z.literal("pilih"), sidikJari, idOpsi: z.uuid() }),
  z.strictObject({
    jenis: z.literal("usul"),
    sidikJari,
    jumlahPertama: unit.positive(),
    indeksBaris: z.number().int().nonnegative(),
  }),
  z.strictObject({
    jenis: z.literal("tolak"),
    alasan: z.string().trim().min(1).max(280),
  }),
]);
export const konfirmasiPenawaran = z.strictObject({
  idRespons: z.uuid(),
  atestasi: z
    .strictObject({
      sebagaiKepalaProduksi: z.literal(true),
      persetujuanPekerja: z.literal(true),
      upah: z.literal(true),
      konsumsi: z.boolean(),
      jumlahPekerja: unit.positive(),
    })
    .optional(),
});

export type MinimumPembeli = z.infer<typeof minimumPembeli>;
export type ResponsPembeli = z.infer<typeof responsPembeli>;
export type KonfirmasiPenawaran = z.infer<typeof konfirmasiPenawaran>;
export type SlotTenggat = {
  tanggal: string;
  batas: "sebelum_produksi" | "setelah_produksi";
};
export type OpsiPembeli = {
  idOpsi: string;
  tenggat: (SlotTenggat & { jumlah: number })[];
  prasyarat: string;
  biaya: number;
  pakaiLembur: boolean;
  pemilikTindakan: PemilikTindakan[];
};
export type BarisKelayakan = {
  prasyarat: string;
  slotTenggat: SlotTenggat[];
  siapNominal: number[];
  siapTerburuk: number[];
};
export type TabelPembeli = {
  sidikJari: string;
  minimumWajib: number;
  kelipatanBatch: number;
  jumlah: number;
  bertahap: boolean;
  opsi: OpsiPembeli[];
  baris: BarisKelayakan[];
};
export type TautanTerbit = { token: string; kedaluwarsaPada: string };
export type HasilRespons = { idRespons: string };
export type HasilKonfirmasi = { idKesepakatan: string; idPenawaran: string };
export type RingkasBukti = { hash: string; sidikJari8: string };
// Respons publik /api/bukti/:hash/verifikasi (FR-PROOF-03): tanpa hashSebelumnya, id, pembeli, atau kontak.
export type HasilVerifikasiBukti = {
  status: "utuh" | "berubah";
  hashCocok: boolean;
  tandaPemasokSah: boolean;
  rantaiUtuh: boolean;
  tandaPembeli: "tidak_ada";
  sidikJari8: string;
  ringkasan: { namaUsaha: string; satuan: string; tenggat: (SlotTenggat & { jumlah: number })[]; diterbitkanPada: string };
  demo: boolean;
};
export type HasilSimpan = { tersimpan: true };
export type KodeGalatPenawaran =
  | "INPUT_TIDAK_VALID"
  | "TAUTAN_TIDAK_BERLAKU"
  | "AKSES_DITOLAK"
  | "MASUK_DIPERLUKAN"
  | "SEKTOR_TERKUNCI"
  | "HARI_KERJA_TERKUNCI"
  | "PERMINTAAN_PENUH"
  | "CHAT_PENUH"
  | "PERCAKAPAN_TIDAK_ADA"
  | "KAPASITAS_DI_BAWAH_JANJI"
  | "KHUSUS_PEMBELI"
  | "KHUSUS_UMKM"
  | "TAUTAN_MILIK_AKUN_LAIN"
  | "PENAWARAN_TIDAK_AKTIF"
  | "MINIMUM_DIPERLUKAN"
  | "DATA_BERUBAH"
  | "DATA_BELUM_SAH"
  | "ATESTASI_DIPERLUKAN"
  | "KUNCI_BERBEDA_ISI"
  | "TERLALU_SERING"
  | "BUKTI_TIDAK_DITEMUKAN"
  | "EMAIL_TERPAKAI"
  | "MASUK_GAGAL"
  | "LAYANAN_TIDAK_TERSEDIA";
export type GalatPenawaran = { kode: KodeGalatPenawaran; opsi?: OpsiPembeli[]; mesin?: KodeGalatMesin[] };
export type RingkasanPembeli = {
  namaUsaha: string;
  produk: string;
  satuan: string;
  jumlah: number;
  tenggatDiminta: (SlotTenggat & { jumlah: number })[];
  bolehBertahap: boolean;
  berlakuSampai: string;
  minimumTercatat: number | null;
  status: "menunggu_jawaban" | "pilihan_diterima" | "terkunci" | "ditolak";
  pilihan?: OpsiPembeli;
  bukti?: RingkasBukti | null;
};
export type RingkasanPenawaran = {
  idPenawaran: string;
  status:
    | "draf"
    | "menunggu_pengesahan"
    | "dibagikan"
    | "diusulkan_pembeli"
    | "disepakati"
    | "ditolak"
    | "kedaluwarsa";
  opsi: OpsiPembeli[];
  minimumTercatat: number | null;
  perluAtestasi: boolean;
  respons: {
    idRespons: string;
    jenis: ResponsPembeli["jenis"];
    pilihan?: OpsiPembeli;
    usulan?: Extract<ResponsPembeli, { jenis: "usul" }>;
    /** Hanya untuk usulan: false bila usulan tidak lolos Uji Hari Apes dengan kapasitas saat ini. */
    usulanAman?: boolean;
    alasan?: string;
  } | null;
  kesepakatan: (HasilKonfirmasi & { bukti: RingkasBukti | null; status?: "aktif" | "selesai"; tenggat?: (SlotTenggat & { jumlah: number })[] }) | null;
  /** FR-REAL-01: serah terima yang sudah dicatat per tenggat (urutan 1/2). */
  realisasi?: RealisasiTenggat[];
};
export type RealisasiTenggat = SlotTenggat & { urutan: number; jumlah: number; alasan: string | null };
