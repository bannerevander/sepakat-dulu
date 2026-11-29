import { Suspense } from "react";
import id from "@/i18n/id.json";
import { BengkelPilihan } from "@/components/landing/BengkelPilihan";
import { Nav } from "@/components/landing/Nav";
import { AlihkanAkun } from "@/components/landing/AlihkanAkun";
import { Hero } from "@/components/landing/Hero";
import { Masalah } from "@/components/landing/Masalah";
import { CaraKerja } from "@/components/landing/CaraKerja";
import { CobaSendiri } from "@/components/landing/CobaSendiri";
import { Fitur } from "@/components/landing/Fitur";
import { Batas, CtaAkhir, Kaki, UntukSiapa } from "@/components/landing/Penutup";

export default function Beranda() {
  return (
    <>
      <a href="#isi" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow">
        {id.umum.lewatiKeIsi}
      </a>
      <AlihkanAkun />
      <Nav />
      <main id="isi">
        <Hero />
        <Masalah />
        <CaraKerja />
        {/* Rekomendasi bengkel untuk pembeli (D-27), dibaca per kunjungan; setelah cerita inti (UX-18). */}
        <Suspense>
          <BengkelPilihan />
        </Suspense>
        <CobaSendiri />
        <Fitur />
        <UntukSiapa />
        <Batas />
        <CtaAkhir />
      </main>
      <Kaki />
    </>
  );
}
