// Data contoh K-DEMO (requirement §13.3, §14.1). Semua berlabel Data simulasi di layar.
export type StatusBaris = "permintaan" | "rapuh" | "perkiraan" | "menungguPembeli" | "terkunci" | "diterima" | "belumDiuji" | "aman";
export type Menunggu = "anda" | "kepala" | "pembeli" | null;

export interface PesananDemo {
  id: string;
  pembeli: string;
  jumlah: number;
  satuan: string;
  ringkas: string;
  status: StatusBaris;
  menunggu: Menunggu;
  aksi: string;
  href?: string;
}

export const PESANAN: PesananDemo[] = [
  { id: "k-demo", pembeli: "Panitia Pameran UMKM", jumlah: 500, satuan: "tas", ringkas: "400 Kamis + 100 Jumat", status: "belumDiuji", menunggu: "anda", aksi: "uji lalu pilih cara supaya aman" },
  { id: "sma-cendana", pembeli: "SMA Cendana", jumlah: 120, satuan: "kaos", ringkas: "120 Rabu, 2 Des", status: "perkiraan", menunggu: "kepala", aksi: "sahkan kapasitas Rabu" },
  { id: "desa-sunggal", pembeli: "Kantor Desa Sunggal", jumlah: 80, satuan: "seragam", ringkas: "80 Senin, 7 Des", status: "menungguPembeli", menunggu: "pembeli", aksi: "belum menjawab tautan" },
  { id: "toko-pelita", pembeli: "Toko Buku Pelita", jumlah: 200, satuan: "buku", ringkas: "200 Jumat, 4 Des", status: "terkunci", menunggu: null, aksi: "janji terkunci" },
];

export const HASH_DEMO = "7f3a9c21";
