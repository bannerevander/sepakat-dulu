import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { Kapasitas } from "@/components/app/Kapasitas";

export const metadata: Metadata = { title: id.app.kapasitas.judul, robots: { index: false } };

export default function Halaman() {
  return <Kapasitas />;
}
