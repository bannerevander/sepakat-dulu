export interface KotakMasukDemo {
  pesanan: {
    id: string;
    kode: string;
    label: string;
    produk: string;
    jumlah: number;
    status: string;
    statusPenawaran: string | null;
    idPenawaran: string | null;
    tanggalWajib: string | null;
  }[];
  permintaan: {
    id: string;
    label: string;
    produk: string;
    jumlah: number;
    tanggalWajib: string;
    catatan: string | null;
  }[];
}

export type ResponsKotakMasuk =
  | { ok: true; hasil: KotakMasukDemo }
  | { ok: false; kode: "WORKSPACE_TIDAK_DIIZINKAN" | "KOTAK_MASUK_TIDAK_TERSEDIA" | "SESI_DEMO_DIPERLUKAN" | "AKSES_DITOLAK" };
