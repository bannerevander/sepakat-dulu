import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { Papan } from "@/components/app/Papan";

export const metadata: Metadata = { title: id.app.papan.judul, robots: { index: false } };

export default function Halaman() {
  return <Papan />;
}
