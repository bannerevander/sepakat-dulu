import type { Metadata } from "next";
import { notFound } from "next/navigation";
import id from "@/i18n/id.json";
import { CekBukti } from "@/components/app/CekBukti";
import { HASH_DEMO } from "@/lib/demo/data";

// OG generik: isi kesepakatan tidak boleh tercetak di cache pratinjau pihak ketiga (design.md §13.3).
export const metadata: Metadata = {
  title: id.app.cek.judul,
  robots: { index: false },
  openGraph: { title: `${id.meta.nama} — ${id.app.cek.judul}`, images: ["/og/og-cek.png"] },
};

export function generateStaticParams() {
  return [{ hash: HASH_DEMO }];
}

export default async function HalamanCek({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  if (hash.toLowerCase() !== HASH_DEMO) notFound();
  return <CekBukti />;
}
