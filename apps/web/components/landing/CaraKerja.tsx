import { ClipboardPen, CloudLightning, Lock, Route } from "lucide-react";
import id from "@/i18n/id.json";
import { Judul } from "./Judul";
import { Reveal } from "./Reveal";

const t = id.caraKerja;
const IKON = [CloudLightning, Route, Lock, ClipboardPen];

export function CaraKerja() {
  return (
    <section id="cara-kerja" aria-labelledby="judul-cara" className="scroll-mt-20 border-y border-line bg-surface">
      <div className="mx-auto max-w-[1200px] px-4 py-20 md:px-6 lg:px-8 lg:py-28">
        <Judul id="judul-cara" eyebrow={t.eyebrow} judul={t.judul} sub={t.sub} />
        <ol className="relative mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <span aria-hidden className="absolute left-0 right-0 top-[27px] hidden h-px bg-[linear-gradient(90deg,transparent,var(--indigo-200)_12%,var(--indigo-200)_88%,transparent)] lg:block" />
          {t.langkah.map((l, i) => {
            const Ikon = IKON[i];
            return (
              <li key={l.kode} className="relative">
                <Reveal delay={i * 90} className="h-full">
                  <div className="group flex h-full flex-col rounded-[var(--radius-lg)] border border-line bg-background p-5 transition-[border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-indigo-200">
                    <div className="flex items-center gap-3">
                      <span className="relative grid size-14 place-items-center rounded-2xl border border-indigo-100 bg-surface text-primary shadow-[0_6px_18px_-10px_rgb(53_74_172/0.5)] transition-colors group-hover:bg-tint">
                        <Ikon className="size-6" aria-hidden />
                      </span>
                      <span className="text-[12px] font-bold tracking-[0.1em] text-jingga-700">
                        {String(i + 1).padStart(2, "0")} · {l.kode}
                      </span>
                    </div>
                    <h3 className="mt-5 text-[19px] font-bold tracking-[-0.01em] text-foreground">{l.nama}</h3>
                    <p className="mt-2 text-[15px] leading-[1.6] text-muted">{l.isi}</p>
                    <p className="num mt-auto pt-5">
                      <span className="block rounded-xl bg-sunken px-3 py-2.5 text-[13px] font-medium text-foreground">{l.contoh}</span>
                    </p>
                  </div>
                </Reveal>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
