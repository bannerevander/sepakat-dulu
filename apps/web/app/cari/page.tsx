import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { CariBengkel } from "@/components/app/CariBengkel";

export const metadata: Metadata = {
  title: id.app.cari.judul,
  description: id.app.cari.sub,
  openGraph: { title: `${id.app.cari.judul} · ${id.meta.nama}`, description: id.app.cari.sub },
};

export default function HalamanCari() {
  return <CariBengkel />;
}
