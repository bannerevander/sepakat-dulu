import { ArrowUpRight } from "lucide-react";
import id from "@/i18n/id.json";
import { Judul } from "./Judul";
import { Reveal } from "./Reveal";

const t = id.masalah;

export function Masalah() {
  return (
    <section aria-labelledby="judul-masalah" className="mx-auto max-w-[1200px] px-4 pb-20 pt-8 md:px-6 lg:px-8 lg:pb-28 lg:pt-10">
      <Judul id="judul-masalah" eyebrow={t.eyebrow} judul={t.judul} sub={t.sub} />
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {t.kasus.map((k, i) => (
          <Reveal key={k.angka} delay={i * 80} className="h-full">
            <article className="flex h-full flex-col rounded-[var(--radius-lg)] border border-line bg-surface p-6">
              <p className="num font-display text-[44px] leading-none tracking-[-0.03em] text-navy">{k.angka}</p>
              <p className="mt-4 text-[15px] leading-[1.6] text-foreground">{k.kalimat}</p>
              <p className="mt-3 text-[13px] font-semibold text-muted">{k.tempat}</p>
              <a
                href={k.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-auto inline-flex items-center gap-1 pt-5 text-[13px] font-medium text-primary hover:underline"
              >
                {k.sumber}
                <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
                <span className="sr-only">({t.bukaSumber})</span>
              </a>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
