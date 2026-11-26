import { ArrowRight, Armchair, BadgeCheck, Cake, ClockPlus, Factory, Printer, ReceiptText, Shirt, Wrench } from "lucide-react";
import id from "@/i18n/id.json";
import { Judul } from "./Judul";
import { Merek } from "./Merek";
import { Reveal } from "./Reveal";

const SEKTOR_IKON = [Shirt, Printer, Armchair, Wrench, Cake];
const BATAS_IKON = [BadgeCheck, ClockPlus, ReceiptText];

export function UntukSiapa() {
  const t = id.untukSiapa;
  return (
    <section id="untuk-siapa" aria-labelledby="judul-siapa" className="scroll-mt-20 bg-surface">
    <div className="mx-auto max-w-[1200px] px-4 py-20 md:px-6 lg:px-8 lg:py-28">
      <Judul id="judul-siapa" eyebrow={t.eyebrow} judul={t.judul} />
      <Reveal delay={80}>
        <ul className="mt-10 flex flex-wrap gap-2.5">
          {t.sektor.map((s, i) => {
            const Ikon = SEKTOR_IKON[i] ?? Factory;
            return (
              <li key={s} className="inline-flex items-center gap-2 rounded-full border border-line bg-background px-4 py-2.5 text-[15px] font-semibold">
                <Ikon className="size-[18px] text-primary" aria-hidden />
                {s}
              </li>
            );
          })}
        </ul>
      </Reveal>
      <h3 className="mt-14 text-[13px] font-bold tracking-[0.08em] text-muted uppercase">{t.peranJudul}</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {t.peran.map((p, i) => (
          <Reveal key={p.nama} delay={i * 70} className="h-full">
            <div className="h-full rounded-[var(--radius-lg)] border border-line bg-background p-5">
              <p className="text-[17px] font-bold">{p.nama}</p>
              <p className="mt-1.5 text-[15px] leading-[1.6] text-muted">{p.isi}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </div>
    </section>
  );
}

export function Batas() {
  const t = id.batas;
  return (
    <section aria-labelledby="judul-batas" className="border-y border-indigo-100 bg-indigo-50">
      <div className="mx-auto max-w-[1200px] px-4 py-20 md:px-6 lg:px-8 lg:py-24">
        <Judul id="judul-batas" eyebrow={t.eyebrow} judul={t.judul} />
        <div className="mt-10 grid gap-8 md:grid-cols-3">
          {t.item.map((b, i) => {
            const Ikon = BATAS_IKON[i];
            return (
              <Reveal key={b.nama} delay={i * 80}>
                <Ikon className="size-6 text-primary" aria-hidden />
                <p className="mt-4 text-[17px] font-bold">{b.nama}</p>
                <p className="mt-2 text-[15px] leading-[1.6] text-muted">{b.isi}</p>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function CincinDetak({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="-100 -100 200 200" aria-hidden className={className}>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return (
          <line
            key={i}
            x1={(Math.sin(a) * 70).toFixed(2)}
            y1={(-Math.cos(a) * 70).toFixed(2)}
            x2={(Math.sin(a) * 88).toFixed(2)}
            y2={(-Math.cos(a) * 88).toFixed(2)}
            stroke="currentColor"
            strokeWidth="7"
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}

export function CtaAkhir() {
  const t = id.ctaAkhir;
  return (
    <section aria-labelledby="judul-cta" className="bg-surface px-4 py-20 md:px-6 lg:px-8">
      <Reveal>
        <div className="relative mx-auto max-w-[1200px] overflow-hidden rounded-[28px] bg-indigo-900 px-6 py-16 text-center sm:px-12 lg:py-20">
          <CincinDetak className="absolute -left-24 -top-24 size-[360px] text-indigo-700" />
          <CincinDetak className="absolute -bottom-28 -right-20 size-[420px] text-indigo-800" />
          <div className="relative">
            <h2 id="judul-cta" className="mx-auto max-w-[38rem] font-display text-[clamp(2rem,4.6vw,3.4rem)] leading-[1.02] tracking-[-0.035em] text-balance text-white">
              {t.judul}
            </h2>
            <p className="mt-4 text-[17px] text-indigo-200">{t.sub}</p>
            <a
              href="/beranda"
              className="group mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-base font-semibold text-navy transition-colors hover:bg-indigo-50"
            >
              {t.tombol}
              <ArrowRight className="size-[18px] transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
            </a>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

export function Kaki() {
  const t = id.kaki;
  const n = id.nav;
  return (
    <footer className="border-t border-line bg-background">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-14 md:grid-cols-[1.4fr_1fr_1fr] md:px-6 lg:px-8">
        <div>
          <Merek />
          <p className="mt-3 text-[15px] text-muted">{t.tagline}</p>
          <p className="mt-6 max-w-[28rem] text-[13px] leading-[1.6] text-muted">{t.catatan}</p>
        </div>
        <div>
          <p className="text-[13px] font-bold">{t.produk}</p>
          <ul className="mt-3 grid gap-2 text-[15px] text-muted">
            <li><a href="#cara-kerja" className="hover:text-foreground">{n.caraKerja}</a></li>
            <li><a href="#coba" className="hover:text-foreground">{n.coba}</a></li>
            <li><a href="#fitur" className="hover:text-foreground">{n.fitur}</a></li>
          </ul>
        </div>
        <div>
          <p className="text-[13px] font-bold">{t.proyek}</p>
          <ul className="mt-3 grid gap-2 text-[15px] text-muted">
            <li>{t.lomba}</li>
            <li>{t.sdg}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-[1200px] px-4 py-5 text-[13px] text-muted md:px-6 lg:px-8">{t.hak}</p>
      </div>
    </footer>
  );
}
