import type { Metadata } from "next";
import { notFound } from "next/navigation";
import id from "@/i18n/id.json";
import { BuktiSepakat } from "@/components/app/BuktiSepakat";

export const metadata: Metadata = { title: id.app.bukti.judul, robots: { index: false } };

export function generateStaticParams() {
  return [{ id: "k-demo" }];
}

export default async function HalamanBukti({ params }: { params: Promise<{ id: string }> }) {
  const { id: pid } = await params;
  if (pid !== "k-demo") notFound();
  return <BuktiSepakat />;
}
