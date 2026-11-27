import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { SetujuLembur } from "@/components/app/SetujuLembur";

// OG generik: rincian lembur tidak boleh tercetak di pratinjau tautan (design.md §13.3).
export const metadata: Metadata = { title: id.app.setuju.judul, robots: { index: false } };

export default async function HalamanSetuju({ params }: { params: Promise<{ token: string }> }) {
  // Token diperiksa server di /api/setuju/[token] (hash, kedaluwarsa); halaman ini hanya kerangka.
  return <SetujuLembur token={(await params).token} />;
}
