import { redirect } from "next/navigation";

// D-28: Pesanan saya pindah ke shell pembeli; tautan lama tetap berfungsi.
export default function Halaman() {
  redirect("/pembeli/pesanan");
}
