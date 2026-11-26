import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { Mitra } from "@/components/app/Mitra";

export const metadata: Metadata = { title: id.app.mitra.judul, robots: { index: false } };

export default function Halaman() {
  return <Mitra />;
}
