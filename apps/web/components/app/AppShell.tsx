"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CalendarDays, House, Package, RotateCcw, Settings } from "lucide-react";
import id from "@/i18n/id.json";
import { Merek } from "@/components/landing/Merek";
import { ubahDemo, useDemo } from "@/lib/demo/state";

const t = id.app;

/** Strip demo (design.md §9.12): label data, pengalih peran, reset. */
function StripDemo() {
  const demo = useDemo();
  const [pesan, setPesan] = useState("");
  return (
    <div className="sticky top-0 z-[var(--z-guide)] border-b border-jingga-200 bg-accent-tint">
      <div className="mx-auto flex h-11 max-w-[1280px] items-center gap-2 px-3 text-[13px] sm:gap-3 sm:px-5">
        <span className="font-bold text-accent-fg">{t.strip.mode}</span>
        <span className="hidden text-accent-fg/80 sm:inline">· {t.strip.data}</span>
        <label className="ml-auto inline-flex items-center gap-1.5 text-accent-fg">
          <span className="hidden sm:inline">{t.strip.peran}</span>
          <select
            value={demo.peran}
            onChange={(e) => ubahDemo({ peran: e.target.value as "pemilik" | "kepala" })}
            className="h-8 rounded-lg border border-jingga-200 bg-surface px-2 font-semibold text-foreground"
          >
            <option value="pemilik">{t.strip.pemilik}</option>
            <option value="kepala">{t.strip.kepala}</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            ubahDemo(null);
            setPesan(t.strip.resetSelesai);
            setTimeout(() => setPesan(""), 3000);
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-jingga-200 bg-surface px-2.5 font-semibold text-foreground hover:bg-jingga-50"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          <span className="hidden sm:inline">{t.strip.reset}</span>
          <span className="sr-only sm:hidden">{t.strip.reset}</span>
        </button>
        <span role="status" aria-live="polite" className="sr-only">{pesan}</span>
      </div>
    </div>
  );
}

const MENU = [
  { href: "/beranda", label: t.nav.beranda, ikon: House },
  { href: "/pesanan/k-demo", label: t.nav.pesanan, ikon: Package },
];
const SEGERA = [
  { label: t.nav.kapasitas, ikon: CalendarDays },
  { label: t.nav.lainnya, ikon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const demo = useDemo();
  const aktif = (href: string) => (href === "/beranda" ? path === "/beranda" : path.startsWith("/pesanan"));
  return (
    <div className="min-h-dvh bg-background">
      <StripDemo />
      <div className="mx-auto max-w-[1280px] lg:grid lg:grid-cols-[232px_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-11 flex h-[calc(100dvh-44px)] flex-col border-r border-line px-4 py-5">
            <Link href="/" aria-label={t.strip.keBeranda} className="rounded-lg px-2">
              <Merek />
            </Link>
            <p className="mt-4 px-2 text-[13px] text-muted">
              {t.usaha} · {demo.peran === "kepala" ? t.strip.kepala : t.strip.pemilik}
            </p>
            <nav aria-label={t.nav.label} className="mt-5 grid gap-1">
              {MENU.map(({ href, label, ikon: Ikon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={aktif(href) ? "page" : undefined}
                  className={`flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors ${
                    aktif(href) ? "bg-tint text-tint-fg" : "text-muted hover:bg-surface hover:text-foreground"
                  }`}
                >
                  <Ikon className="size-5" aria-hidden />
                  {label}
                </Link>
              ))}
              {SEGERA.map(({ label, ikon: Ikon }) => (
                <span key={label} className="flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-disabled" aria-disabled="true">
                  <Ikon className="size-5" aria-hidden />
                  {label}
                  <span className="ml-auto whitespace-nowrap rounded-md bg-sunken px-1.5 text-[11px] font-semibold">{t.nav.segera}</span>
                </span>
              ))}
            </nav>
          </div>
        </aside>
        <div className="min-w-0">
          <header className="flex h-14 items-center justify-between border-b border-line bg-surface px-4 lg:hidden">
            <Link href="/" aria-label={t.strip.keBeranda}>
              <Merek />
            </Link>
            <span className="text-[13px] text-muted">{demo.peran === "kepala" ? t.strip.kepala : t.strip.pemilik}</span>
          </header>
          <main id="isi" className="px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
