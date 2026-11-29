"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BarChart3, CalendarDays, ClipboardList, Ellipsis, Handshake, House, LogOut, Megaphone, MessageCircle, PackagePlus, Search, Settings, ShoppingBag } from "lucide-react";
import id from "@/i18n/id.json";
import { Merek } from "@/components/landing/Merek";
import { useAkun } from "@/lib/akun";

const t = id.app;

async function keluar() {
  // UX-15: tombol keluar dekat tombol lain di HP; minta konfirmasi agar tidak keluar tanpa sengaja.
  if (!window.confirm(t.akun.keluarYakin)) return;
  await fetch("/api/akun/keluar", { method: "POST" }).catch(() => null);
  window.location.replace("/masuk");
}

/** Bilah akun desktop: usaha + email, keluar. Satu peran UMKM per akun (D-24). HP memakai satu header saja. */
function BilahAkun({ email, nama }: { email: string; nama: string }) {
  const tombol = "inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 font-semibold text-foreground hover:bg-background";
  return (
    <div className="sticky top-0 z-[var(--z-guide)] hidden border-b border-line bg-sunken/95 backdrop-blur lg:block lg:px-10 xl:px-12">
      <div className="mx-auto flex h-12 max-w-[1320px] items-center gap-2 px-3 text-[13px] sm:gap-3 sm:px-5 lg:px-0 lg:text-[14px]">
        <span className="min-w-0 truncate font-bold">
          {nama}
          <span className="hidden font-normal text-muted sm:inline"> · {email}</span>
        </span>
        <button
          type="button"
          onClick={keluar}
          className={`ml-auto ${tombol}`}
        >
          <LogOut className="size-3.5" aria-hidden />
          <span className="hidden sm:inline">{t.akun.keluar}</span>
          <span className="sr-only sm:hidden">{t.akun.keluar}</span>
        </button>
      </div>
    </div>
  );
}

// design.md §6.2: sidebar desktop lengkap; tab bar HP maksimal 4.
const SEMUA = {
  beranda: { href: "/beranda", label: t.nav.beranda, ikon: House },
  catat: { href: "/pesanan/baru", label: t.nav.catatPendek, ikon: PackagePlus },
  kapasitas: { href: "/kapasitas", label: t.nav.kapasitas, ikon: CalendarDays },
  lapor: { href: "/lapor", label: t.nav.lapor, ikon: ClipboardList },
  dasbor: { href: "/dasbor", label: t.nav.dasbor, ikon: BarChart3 },
  papan: { href: "/papan", label: t.nav.papan, ikon: Megaphone },
  mitra: { href: "/mitra", label: t.nav.mitra, ikon: Handshake },
  pengaturan: { href: "/pengaturan", label: t.nav.pengaturan, ikon: Settings },
  lainnya: { href: "/lainnya", label: t.nav.lainnya, ikon: Ellipsis },
  chat: { href: "/chat", label: t.nav.chat, ikon: MessageCircle },
};
// D-28: akun pembeli punya shell sendiri: beranda, cari, pesanan, chat.
const PEMBELI = {
  beranda: { href: "/pembeli", label: t.nav.berandaPembeli, ikon: House },
  cari: { href: "/cari", label: t.nav.cariPendek, ikon: Search },
  pesanan: { href: "/pembeli/pesanan", label: t.nav.pesananPembeli, ikon: ShoppingBag },
  chat: { href: "/pembeli/chat", label: t.nav.chat, ikon: MessageCircle },
};
export const NAV_PEMBELI = [PEMBELI.beranda, PEMBELI.cari, PEMBELI.pesanan, PEMBELI.chat];
// "Catat pesanan" sudah jadi tombol utama di bawah sidebar, jadi tidak diulang sebagai item.
const SIDEBAR = [SEMUA.beranda, SEMUA.chat, SEMUA.papan, SEMUA.kapasitas, SEMUA.lapor, SEMUA.dasbor, SEMUA.mitra, SEMUA.pengaturan];
const TAB = [SEMUA.beranda, SEMUA.catat, SEMUA.kapasitas, SEMUA.lainnya];
const LAINNYA = ["/lainnya", "/dasbor", "/mitra", "/pengaturan", "/mulai", "/papan", "/lapor"];

/** Jumlah chat belum dibaca untuk lencana navigasi; sekalian menjaga "terakhir online" tetap segar. */
export function useBelumDibaca(aktif: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!aktif) return;
    const muat = () =>
      fetch("/api/chat", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<{ belumDibaca: number }>) : null))
        .then((j) => j && setN(j.belumDibaca), () => null);
    muat();
    const i = window.setInterval(() => document.visibilityState === "visible" && muat(), 15000);
    window.addEventListener("chat-dibaca", muat);
    return () => {
      window.clearInterval(i);
      window.removeEventListener("chat-dibaca", muat);
    };
  }, [aktif]);
  return n;
}

export function LencanaChat({ n, kecil, teks = true }: { n: number; kecil?: boolean; teks?: boolean }) {
  if (!n) return null;
  return (
    <span className={`num grid min-w-5 place-items-center rounded-full bg-primary px-1.5 font-bold text-primary-fg ${kecil ? "absolute -right-2 -top-1.5 h-[18px] text-[10px]" : "ml-auto h-5 text-[11px]"}`}>
      <span aria-hidden>{n > 99 ? "99+" : n}</span>
      {teks && <span className="sr-only">{id.app.ruangChat.baru.replace("{n}", String(n))}</span>}
    </span>
  );
}

export function AppShell({ children, sisi = "pemasok" }: { children: ReactNode; sisi?: "pemasok" | "pembeli" }) {
  const path = usePathname();
  const router = useRouter();
  const akun = useAkun();
  const pembeli = sisi === "pembeli";
  const siap = akun.status === (pembeli ? "pembeli" : "ada");
  const belum = useBelumDibaca(siap);
  // Halaman wajib login (D-16, D-18); akun pembeli dan UMKM masing-masing punya shell sendiri (D-26, D-28).
  useEffect(() => {
    if (akun.status === "tidak") router.replace((pembeli ? "/masuk?sebagai=pembeli&ke=" : "/masuk?ke=") + encodeURIComponent(path));
    if (akun.status === "pembeli" && !pembeli) router.replace("/pembeli");
    if (akun.status === "ada" && pembeli) router.replace("/beranda");
  }, [akun.status, path, router, pembeli]);
  if (!siap || (akun.status !== "ada" && akun.status !== "pembeli")) {
    return <div role="status" aria-live="polite" className="grid min-h-dvh place-items-center bg-background text-[15px] text-muted">{t.akun.memuat}</div>;
  }
  const nama = akun.status === "ada" ? akun.usaha.nama : (akun.nama ?? akun.email);
  const peran = pembeli ? t.strip.pembeli : t.strip.umkm;
  const sidebar = pembeli ? NAV_PEMBELI : SIDEBAR;
  const tab = pembeli ? NAV_PEMBELI : TAB;
  const chatHref = pembeli ? PEMBELI.chat.href : SEMUA.chat.href;
  // Detail pesanan termasuk Kotak Masuk; "Catat" hanya menyala di formulir pesanan baru.
  const aktif = (href: string) =>
    href === "/pembeli" ? path === "/pembeli" : href === "/cari" ? path.startsWith("/cari") || path.startsWith("/bengkel/") : href === "/beranda" ? path.startsWith("/beranda") || (path.startsWith("/pesanan/") && path !== "/pesanan/baru") : path.startsWith(href);
  // Halaman di bawah "Lainnya" menyalakan tab Lainnya di HP.
  const aktifTab = (href: string) => (href === "/lainnya" ? LAINNYA.some((h) => path.startsWith(h)) : aktif(href));
  return (
    <div className="min-h-dvh bg-background">
      {/* Desktop: sidebar menempel penuh di tepi kiri layar; konten memakai sisa lebar (maks. 1320 px). */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-[var(--z-nav)] lg:flex lg:w-[264px] lg:flex-col lg:overflow-y-auto lg:border-r lg:border-line lg:bg-surface lg:px-4 lg:py-6">
            <Link href="/" aria-label={t.strip.keBeranda} className="rounded-lg px-3">
              <Merek />
            </Link>
            <p className="mt-5 truncate px-3 text-[13px] text-muted">
              {nama} · {peran}
            </p>
            <nav aria-label={t.nav.label} className="mt-4 grid gap-1">
              {sidebar.map(({ href, label, ikon: Ikon }) => (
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
                  {href === chatHref && <LencanaChat n={belum} />}
                </Link>
              ))}
            </nav>
            <Link href={pembeli ? "/cari" : "/pesanan/baru"} className="mt-auto inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-[15px] font-semibold text-primary-fg hover:bg-primary-hover">
              {pembeli ? <Search className="size-5" aria-hidden /> : <PackagePlus className="size-5" aria-hidden />}
              {pembeli ? t.nav.cari : t.nav.catat}
            </Link>
      </aside>
      <div className="min-w-0 lg:pl-[264px]">
          <BilahAkun email={akun.email} nama={pembeli ? peran : nama} />
          <header className="sticky top-0 z-[var(--z-guide)] flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
            <Link href={pembeli ? "/pembeli" : "/beranda"} aria-label={t.strip.keBeranda} className="shrink-0 rounded-lg">
              <Image src="/brand/logo.png" alt="" width={32} height={32} className="size-8" priority />
            </Link>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[15px] font-bold">{nama}</span>
              <span className="block text-[12px] text-muted">{peran}</span>
            </span>
            {!pembeli && (
              <Link href={chatHref} aria-label={t.nav.chat} className="relative grid size-11 shrink-0 place-items-center rounded-xl border border-line-strong text-foreground hover:bg-background">
                <MessageCircle className="size-5" aria-hidden />
                <LencanaChat n={belum} kecil />
              </Link>
            )}
            <button type="button" onClick={keluar} aria-label={t.akun.keluar} className="grid size-11 shrink-0 place-items-center rounded-xl border border-line-strong text-foreground hover:bg-background">
              <LogOut className="size-4" aria-hidden />
            </button>
          </header>
          <main id="isi" className="px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:py-10 xl:px-12">
            <div className="mx-auto w-full max-w-[1320px]">{children}</div>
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
                    <span className="relative">
                      <Ikon className="size-5" aria-hidden />
                      {href === chatHref && <LencanaChat n={belum} kecil teks={false} />}
                    </span>
                    {label}
                    {href === chatHref && !!belum && <span className="sr-only">, {id.app.ruangChat.baru.replace("{n}", String(belum))}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
      </div>
    </div>
  );
}
