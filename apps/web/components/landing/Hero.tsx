import { ArrowRight, Check } from "lucide-react";
import id from "@/i18n/id.json";
import { HeroVisual } from "@/components/hero/HeroVisual";

const t = id.hero;

export function Hero() {
  return (
    <section aria-labelledby="judul-hero" className="relative isolate overflow-hidden">
      <div aria-hidden className="latar-hero absolute inset-0 -z-20" />
      <div aria-hidden className="titik-hero absolute inset-0 -z-10" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-24 bg-gradient-to-b from-transparent to-background" />

      <div className="mx-auto grid max-w-[1200px] items-center gap-5 px-4 pb-16 pt-4 sm:gap-10 sm:pt-10 md:px-6 md:pt-14 lg:grid-cols-[1.02fr_1fr] lg:gap-6 lg:px-8 lg:pb-24 lg:pt-16">
        <div className="max-w-[600px]">
          <p className="anim-naik inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 py-1.5 pl-2.5 pr-3.5 text-[13px] font-semibold text-muted shadow-sm">
            <span className="relative grid size-2.5 place-items-center">
              <span className="absolute size-2.5 rounded-full bg-jingga-300" />
            </span>
            {t.eyebrow}
          </p>

          <h1
            id="judul-hero"
            className="mt-6 font-display text-[clamp(2.9rem,7.2vw,5.4rem)] leading-[0.95] tracking-[-0.04em] text-balance"
          >
            <span className="anim-naik block text-navy [animation-delay:80ms]">{t.judul1}</span>
            <span className="anim-naik block text-primary [animation-delay:160ms]">{t.judul2}</span>
          </h1>

          <p className="anim-naik mt-6 max-w-[34rem] text-[17px] leading-[1.65] text-muted [animation-delay:240ms] md:text-lg">
            {t.sub}
          </p>

          <div className="anim-naik mt-8 flex flex-wrap items-center gap-3 [animation-delay:300ms]">
            <a
              href="/daftar"
              className="group inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-5 text-base font-semibold text-primary-fg shadow-[0_1px_0_rgb(255_255_255/0.2)_inset,0_6px_16px_-6px_rgb(53_74_172/0.6)] transition-colors hover:bg-primary-hover"
            >
              {t.ctaUtama}
              <ArrowRight className="size-[18px] transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
            </a>
            <a
              href="#cara-kerja"
              className="inline-flex h-12 items-center rounded-xl border border-line-strong bg-surface px-5 text-base font-semibold text-foreground transition-colors hover:border-input"
            >
              {t.ctaKedua}
            </a>
          </div>
          <a href="/cari" className="anim-naik mt-4 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-primary hover:underline [animation-delay:330ms]">
            {t.ctaPembeli}
            <ArrowRight className="size-4" aria-hidden />
          </a>

          <ul className="anim-naik mt-8 flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-muted [animation-delay:360ms]">
            {[t.bukti1, t.bukti2, t.bukti3].map((b) => (
              <li key={b} className="inline-flex items-center gap-1.5">
                <Check className="size-4 text-aman-icon" aria-hidden />
                {b}
              </li>
            ))}
          </ul>
        </div>

        <HeroVisual />
      </div>
    </section>
  );
}
