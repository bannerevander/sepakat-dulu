import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { WizardMulai } from "@/components/app/WizardMulai";

export const metadata: Metadata = { title: id.app.mulai.judul, robots: { index: false } };

export default function Halaman() {
  return <WizardMulai />;
}
