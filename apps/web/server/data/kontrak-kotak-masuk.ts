export interface DataKotakMasuk {
  pesanan: {
    id: string;
    kode: string;
    label: string;
    produk: string;
    jumlah: number;
    status: string;
    statusPenawaran: string | null;
    /** Jumlah pesan pembeli yang belum dibaca (D-22). */
    pesanBaru: number;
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
    /** Nomor WA pembeli (format 62…), hanya untuk bengkel penerima permintaan. */
    kontak: string | null;
  }[];
}
