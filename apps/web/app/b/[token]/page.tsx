import type { Metadata } from "next";
import { Suspense } from "react";
import id from "@/i18n/id.json";
import { AlurPembeli } from "@/components/app/AlurPembeli";
import { TautanTidakBerlaku } from "@/components/app/HalamanTunggal";

// OG generik tanpa data pesanan (NFR-S-09, design.md §13.3).
export const metadata: Metadata = {
  title: id.app.pembeli.untukAnda,
  robots: { index: false },
  referrer: "no-referrer",
  openGraph: { title: `${id.meta.nama} — Pilihan jadwal pesanan`, images: ["/og/og-tautan.png"] },
};

// Token hanya diketahui saat diminta (Cache Components): baca params di dalam Suspense.
async function Isi({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Token diperiksa ulang di server pada setiap aksi (H-05); di sini hanya bentuknya.
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? <AlurPembeli token={token} /> : <TautanTidakBerlaku />;
}

export default function HalamanPembeli({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense>
      <Isi params={params} />
    </Suspense>
  );
}
