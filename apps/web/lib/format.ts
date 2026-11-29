// Pemformat tunggal (design.md §5.3). Mengikuti EYD V: "Rp150.000" tanpa spasi, jam dengan titik.
const angka = new Intl.NumberFormat("id-ID");
// Tanggal lokal "YYYY-MM-DD" dibaca sebagai UTC supaya hari tidak bergeser oleh zona waktu perangkat.
const tgl = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const tglPendek = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export const formatAngka = (n: number) => angka.format(n);
export const formatRupiah = (n: number) => `Rp${angka.format(n)}`;
export const formatJumlah = (n: number, satuan: string) => `${angka.format(n)} ${satuan}`;
export const formatTanggal = (iso: string, pendek = false) => (pendek ? tglPendek : tgl).format(new Date(`${iso}T00:00:00Z`));
const tglTahun = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** Tanggal lengkap dengan tahun untuk kuitansi/bukti (UX-19), mis. "Kam, 3 Des 2026". */
export const formatTanggalTahun = (iso: string) => tglTahun.format(new Date(`${iso}T00:00:00Z`));
