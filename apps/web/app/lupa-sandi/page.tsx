import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { LupaSandi } from "@/components/app/LupaSandi";

export const metadata: Metadata = { title: id.app.lupaSandi.mintaJudul, robots: { index: false } };

export default function Halaman() {
  return <LupaSandi mode="minta" />;
}
