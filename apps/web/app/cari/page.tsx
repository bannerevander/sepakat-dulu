import type { Metadata } from "next";
import { Suspense } from "react";
import id from "@/i18n/id.json";
import { CariBengkel } from "@/components/app/CariBengkel";

export const metadata: Metadata = {
  title: id.app.cari.judul,
  description: id.app.cari.sub,
  openGraph: { title: `${id.app.cari.judul} · ${id.meta.nama}`, description: id.app.cari.sub },
};

// Pilihan tanggal memakai jam sungguhan (D-18), jadi dirender per kunjungan, bukan saat prerender.
export default function HalamanCari() {
  return (
    <Suspense>
      <CariBengkel />
    </Suspense>
  );
}
