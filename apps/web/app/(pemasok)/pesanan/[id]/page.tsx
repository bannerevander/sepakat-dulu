import type { Metadata } from "next";
import { Suspense } from "react";
import id from "@/i18n/id.json";
import { DetailPesanan } from "@/components/app/DetailPesanan";

export const metadata: Metadata = { title: id.app.nav.pesanan, robots: { index: false } };

// ID penawaran milik sesi demo diketahui saat diminta (Cache Components): baca params di dalam Suspense.
async function Isi({ params }: { params: Promise<{ id: string }> }) {
  const { id: pid } = await params;
  return <DetailPesanan id={pid} />;
}

export default function HalamanPesanan({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <Isi params={params} />
    </Suspense>
  );
}
