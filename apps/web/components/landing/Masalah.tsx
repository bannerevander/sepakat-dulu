import { ArrowUpRight } from "lucide-react";
import id from "@/i18n/id.json";
import { Judul } from "./Judul";
import { Reveal } from "./Reveal";

const t = id.masalah;

export function Masalah() {
  return (
    <section aria-labelledby="judul-masalah" className="relative overflow-hidden bg-indigo-900 text-white">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_80%_at_85%_0%,rgb(77_102_204/0.35),transparent_70%)]" />
      <div className="relative mx-auto max-w-[1200px] px-4 py-20 md:px-6 lg:px-8 lg:py-28">
      <Judul id="judul-masalah" eyebrow={t.eyebrow} judul={t.judul} sub={t.sub} gelap />
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {t.kasus.map((k, i) => (
          <Reveal key={k.angka} delay={i * 80} className="h-full">
            <article className="flex h-full flex-col rounded-[var(--radius-lg)] border border-white/10 bg-white/[0.04] p-6 transition-colors hover:bg-white/[0.07]">
              <p className="num font-display text-[44px] leading-none tracking-[-0.03em] text-jingga-300">{k.angka}</p>
              <p className="mt-4 text-[15px] leading-[1.6] text-indigo-50">{k.kalimat}</p>
              <p className="mt-3 text-[13px] font-semibold text-indigo-200">{k.tempat}</p>
              <a
                href={k.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-auto inline-flex items-center gap-1 pt-5 text-[13px] font-medium text-indigo-200 underline-offset-2 hover:text-white hover:underline"
              >
                {k.sumber}
                <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
                <span className="sr-only">({t.bukaSumber})</span>
              </a>
            </article>
          </Reveal>
        ))}
      </div>
      </div>
    </section>
  );
}
