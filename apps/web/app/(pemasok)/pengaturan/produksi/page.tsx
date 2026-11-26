import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { PengaturanProduksi } from "@/components/app/PengaturanProduksi";

export const metadata: Metadata = { title: id.app.pengaturan.judul, robots: { index: false } };

export default function Halaman() {
  return <PengaturanProduksi />;
}
