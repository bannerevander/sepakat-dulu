import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { Dasbor } from "@/components/app/Dasbor";

export const metadata: Metadata = { title: id.app.dasbor.judul, robots: { index: false } };

export default function Halaman() {
  return <Dasbor />;
}
