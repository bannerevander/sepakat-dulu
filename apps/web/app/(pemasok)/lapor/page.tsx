import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { LaporHarian } from "@/components/app/LaporHarian";

export const metadata: Metadata = { title: id.app.lapor.judul, robots: { index: false } };

export default function Halaman() {
  return <LaporHarian />;
}
