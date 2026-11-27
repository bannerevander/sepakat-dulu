"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BarChart3, CalendarDays, ClipboardList, Ellipsis, Handshake, House, LogIn, LogOut, Package, PackagePlus, RotateCcw, Settings } from "lucide-react";
import id from "@/i18n/id.json";
import { Merek } from "@/components/landing/Merek";
import { ubahDemo, useDemo } from "@/lib/demo/state";
import { mulaiDemo } from "@/lib/api";

const t = id.app;

/** Strip demo (design.md §9.12): label data, pengalih peran, reset. */
function StripDemo() {
  const demo = useDemo();
  const [pesan, setPesan] = useState("");
  // undefined = belum tahu; null = belum masuk (mode demo); string = email akun (D-16).
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    fetch("/api/akun/saya", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { email?: string | null }) => setEmail(j.email ?? null))
      .catch(() => setEmail(null));
  }, []);
  const tombolStrip = "inline-flex h-8 items-center gap-1.5 rounded-lg border border-jingga-200 bg-surface px-2.5 font-semibold text-foreground hover:bg-jingga-50";
  return (
    <div className="sticky top-0 z-[var(--z-guide)] border-b border-jingga-200 bg-accent-tint">
      <div className="mx-auto flex h-11 max-w-[1280px] items-center gap-2 px-3 text-[13px] sm:gap-3 sm:px-5">
        {email ? (
          <span className="min-w-0 truncate font-bold text-accent-fg">
            <span className="hidden sm:inline">{t.akun.masukSebagai}: </span>
            {email}
          </span>
        ) : (
          <>
            <span className="font-bold text-accent-fg">{t.strip.mode}</span>
            <span className="hidden text-accent-fg/80 sm:inline">· {t.strip.data}</span>
          </>
        )}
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
        {email ? (
          <button
            type="button"
            onClick={async () => {
              await fetch("/api/akun/keluar", { method: "POST" }).catch(() => null);
              ubahDemo(null);
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination
              window.location.assign("/masuk");
            }}
            className={tombolStrip}
          >
            <LogOut className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">{t.akun.keluar}</span>
            <span className="sr-only sm:hidden">{t.akun.keluar}</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={async () => {
                setPesan(t.strip.resetSelesai);
                // Salinan workspace demo baru untuk sesi ini (FR-DEMO-03); peran kembali ke Pemilik.
                const r = await fetch("/api/demo/reset", { method: "POST" }).catch(() => null);
                if (!r?.ok) await mulaiDemo().catch(() => {});
                ubahDemo(null);
                window.location.reload();
              }}
              className={tombolStrip}
            >
              <RotateCcw className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">{t.strip.reset}</span>
              <span className="sr-only sm:hidden">{t.strip.reset}</span>
            </button>
            {email === null && (
              <Link href="/masuk" className={tombolStrip}>
                <LogIn className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">{t.akun.masuk}</span>
                <span className="sr-only sm:hidden">{t.akun.masuk}</span>
              </Link>
            )}
          </>
        )}
        <span role="status" aria-live="polite" className="sr-only">{pesan}</span>
      </div>
    </div>
  );
}

// design.md §6.2: sidebar desktop lengkap; tab bar HP maksimal 4 per peran.
const SEMUA = {
  beranda: { href: "/beranda", label: t.nav.beranda, ikon: House },
  pesanan: { href: "/pesanan/baru", label: t.nav.pesanan, ikon: Package },
  kapasitas: { href: "/kapasitas", label: t.nav.kapasitas, ikon: CalendarDays },
  lapor: { href: "/lapor", label: t.nav.lapor, ikon: ClipboardList },
  dasbor: { href: "/dasbor", label: t.nav.dasbor, ikon: BarChart3 },
  mitra: { href: "/mitra", label: t.nav.mitra, ikon: Handshake },
  pengaturan: { href: "/pengaturan/produksi", label: t.nav.pengaturan, ikon: Settings },
  lainnya: { href: "/lainnya", label: t.nav.lainnya, ikon: Ellipsis },
};
const SIDEBAR = [SEMUA.beranda, SEMUA.pesanan, SEMUA.kapasitas, SEMUA.lapor, SEMUA.dasbor, SEMUA.mitra, SEMUA.pengaturan];
const TAB = {
  pemilik: [SEMUA.beranda, SEMUA.pesanan, SEMUA.kapasitas, SEMUA.lainnya],
  kepala: [SEMUA.beranda, SEMUA.kapasitas, { ...SEMUA.lapor, label: t.nav.laporPendek }, SEMUA.lainnya],
};
const LAINNYA = ["/lainnya", "/dasbor", "/mitra", "/pengaturan", "/mulai"];

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const demo = useDemo();
  const aktif = (href: string) => (href.startsWith("/pesanan") ? path.startsWith("/pesanan") : path.startsWith(href));
  // Halaman di bawah "Lainnya" menyalakan tab Lainnya di HP.
  const aktifTab = (href: string) => (href === "/lainnya" ? LAINNYA.some((h) => path.startsWith(h)) : aktif(href));
  const tab = TAB[demo.peran];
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
              {SIDEBAR.map(({ href, label, ikon: Ikon }) => (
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
            </nav>
            <Link href="/pesanan/baru" className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-[15px] font-semibold text-primary-fg hover:bg-primary-hover">
              <PackagePlus className="size-5" aria-hidden />
              {t.nav.catat}
            </Link>
          </div>
        </aside>
        <div className="min-w-0">
          <header className="flex h-14 items-center justify-between border-b border-line bg-surface px-4 lg:hidden">
            <Link href="/" aria-label={t.strip.keBeranda}>
              <Merek />
            </Link>
            <span className="text-[13px] text-muted">{demo.peran === "kepala" ? t.strip.kepala : t.strip.pemilik}</span>
          </header>
          <main id="isi" className="px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:py-10">
            {children}
          </main>
          <nav aria-label={t.nav.label} className="fixed inset-x-0 bottom-0 z-[var(--z-nav)] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
            <ul className="grid grid-cols-4">
              {tab.map(({ href, label, ikon: Ikon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={aktifTab(href) ? "page" : undefined}
                    className={`flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-semibold ${aktifTab(href) ? "text-primary" : "text-muted"}`}
                  >
                    <Ikon className="size-5" aria-hidden />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </div>
  );
}
