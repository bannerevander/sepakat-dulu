import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { AlurPembeli } from "@/components/app/AlurPembeli";
import { TautanTidakBerlaku } from "@/components/app/HalamanTunggal";

// OG generik tanpa data pesanan (NFR-S-09, design.md §13.3).
export const metadata: Metadata = {
  title: id.app.pembeli.untukAnda,
  robots: { index: false },
  openGraph: { title: `${id.meta.nama} — Pilihan jadwal pesanan`, images: ["/og/og-tautan.png"] },
};

export function generateStaticParams() {
  return [{ token: "demo" }];
}

export default async function HalamanPembeli({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // shortcut: hanya token demo; token sungguhan diperiksa di server (hash, kedaluwarsa, cabut) setelah API siap.
  return token === "demo" ? <AlurPembeli /> : <TautanTidakBerlaku />;
}
