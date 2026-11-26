import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { KotakMasuk } from "@/components/app/KotakMasuk";

export const metadata: Metadata = { title: id.app.kotak.judul, robots: { index: false } };

export default function HalamanBeranda() {
  return <KotakMasuk />;
}
