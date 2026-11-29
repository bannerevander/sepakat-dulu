import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import id from "@/i18n/id.json";
import { CariBengkel } from "@/components/app/CariBengkel";
import { semuaProfil } from "@/server/data/profil-publik";

export const metadata: Metadata = {
  title: id.app.cari.judul,
  description: id.app.cari.sub,
  openGraph: { title: `${id.app.cari.judul} · ${id.meta.nama}`, description: id.app.cari.sub },
};

// Pilihan tanggal memakai jam sungguhan (D-18), jadi dirender per kunjungan, bukan saat prerender.
export default function HalamanCari() {
  return (
    <Suspense>
      <Isi />
    </Suspense>
  );
}

// Direktori bengkel dibaca per kunjungan (profil bisa berubah kapan saja), hanya kolom publik (H-06).
async function Isi() {
  await connection();
  return <CariBengkel daftar={await semuaProfil()} />;
}
