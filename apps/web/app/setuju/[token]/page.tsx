import type { Metadata } from "next";
import { Suspense } from "react";
import id from "@/i18n/id.json";
import { SetujuLembur } from "@/components/app/SetujuLembur";
import { TautanTidakBerlaku } from "@/components/app/HalamanTunggal";

// OG generik: rincian lembur tidak boleh tercetak di pratinjau tautan (design.md §13.3).
export const metadata: Metadata = { title: id.app.setuju.judul, robots: { index: false }, referrer: "no-referrer" };

// Token hanya diketahui saat diminta (Cache Components): baca params di dalam Suspense.
async function Isi({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Token diperiksa server di /api/setuju/[token] (hash, kedaluwarsa); di sini hanya bentuknya.
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? <SetujuLembur token={token} /> : <TautanTidakBerlaku />;
}

export default function HalamanSetuju({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense>
      <Isi params={params} />
    </Suspense>
  );
}
