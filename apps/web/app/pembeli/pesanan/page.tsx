import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { PesananSaya } from "@/components/app/PesananSaya";

export const metadata: Metadata = { title: id.app.saya.judul, robots: { index: false } };

export default function HalamanPesananPembeli() {
  return <PesananSaya />;
}
