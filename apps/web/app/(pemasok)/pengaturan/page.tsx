import { redirect } from "next/navigation";

// Pengaturan = satu halaman bertab; tab pertama adalah produksi.
export default function Halaman() {
  redirect("/pengaturan/produksi");
}
