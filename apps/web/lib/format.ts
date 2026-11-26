// Pemformat tunggal (design.md §5.3). Mengikuti EYD V: "Rp150.000" tanpa spasi, jam dengan titik.
const angka = new Intl.NumberFormat("id-ID");

export const formatAngka = (n: number) => angka.format(n);
export const formatRupiah = (n: number) => `Rp${angka.format(n)}`;
export const formatJumlah = (n: number, satuan: string) => `${angka.format(n)} ${satuan}`;
