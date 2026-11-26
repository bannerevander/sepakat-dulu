import type { Metadata } from "next";
import { Suspense } from "react";
import id from "@/i18n/id.json";
import { CekBukti } from "@/components/app/CekBukti";
import { TautanTidakBerlaku } from "@/components/app/HalamanTunggal";

// OG generik: isi kesepakatan tidak boleh tercetak di cache pratinjau pihak ketiga (design.md §13.3).
export const metadata: Metadata = {
  title: id.app.cek.judul,
  robots: { index: false },
  referrer: "no-referrer",
  openGraph: { title: `${id.meta.nama} — ${id.app.cek.judul}`, images: ["/og/og-cek.png"] },
};

async function Isi({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  return /^[0-9a-fA-F]{64}$/.test(hash) ? <CekBukti hash={hash.toLowerCase()} /> : <TautanTidakBerlaku />;
}

export default function HalamanCek({ params }: { params: Promise<{ hash: string }> }) {
  return (
    <Suspense>
      <Isi params={params} />
    </Suspense>
  );
}
