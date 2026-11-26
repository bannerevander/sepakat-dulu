import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { SetujuLembur } from "@/components/app/SetujuLembur";
import { TautanTidakBerlaku } from "@/components/app/HalamanTunggal";

// OG generik: rincian lembur tidak boleh tercetak di pratinjau tautan (design.md §13.3).
export const metadata: Metadata = { title: id.app.setuju.judul, robots: { index: false } };

export function generateStaticParams() {
  return [{ token: "demo" }];
}

export default async function HalamanSetuju({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // shortcut: hanya token demo; token sungguhan diperiksa di server (hash, kedaluwarsa) setelah API siap.
  return token === "demo" ? <SetujuLembur /> : <TautanTidakBerlaku />;
}
