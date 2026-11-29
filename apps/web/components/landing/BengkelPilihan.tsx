import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight } from "lucide-react";
import id from "@/i18n/id.json";
import { KartuBengkel } from "@/components/app/KartuBengkel";
import { tombolGaris } from "@/components/ui/dasar";
import { semuaProfil } from "@/server/data/profil-publik";
import { Judul } from "./Judul";

const d = id.app.direktori;

/** D-27: rekomendasi bengkel di halaman depan untuk pembeli (profil publik saja, H-06). */
export async function BengkelPilihan() {
  await connection();
  const daftar = (await semuaProfil()).slice(0, 6);
  if (!daftar.length) return null;
  return (
    <section id="bengkel" aria-labelledby="judul-bengkel" className="scroll-mt-20 bg-background">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-16 md:px-6 lg:px-8 lg:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Judul id="judul-bengkel" eyebrow={d.pilihanEyebrow} judul={d.pilihanJudul} sub={d.pilihanSub} />
          <Link href="/cari" className={`${tombolGaris} h-11 text-[15px]`}>
            {d.pilihanSemua}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {daftar.map((b) => <KartuBengkel key={b.slug} b={b} href={`/bengkel/${b.slug}`} />)}
        </ul>
      </div>
    </section>
  );
}
