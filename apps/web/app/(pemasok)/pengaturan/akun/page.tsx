import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { AkunData } from "@/components/app/AkunData";

export const metadata: Metadata = { title: `${id.app.nav.pengaturan} · ${id.app.akunData.judul}`, robots: { index: false } };

export default function Halaman() {
  return <AkunData pemasok />;
}
