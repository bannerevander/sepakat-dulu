"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import id from "@/i18n/id.json";
import { Merek } from "./Merek";
import { useAkun } from "@/lib/akun";

const t = id.nav;
const TAUTAN = [
  { href: "#cara-kerja", label: t.caraKerja },
  { href: "#coba", label: t.coba },
  { href: "#fitur", label: t.fitur },
  { href: "#untuk-siapa", label: t.untukSiapa },
  { href: "/cari", label: t.cari },
];

export function Nav() {
  const [tergulir, setTergulir] = useState(false);
  const akun = useAkun();
  // Sudah masuk: satu tombol ke ruang akun (D-26) menggantikan Masuk + Daftar.
  const ruang = akun.status === "pembeli" ? ["/pembeli", t.saya] : akun.status === "ada" ? ["/beranda", t.kotakMasuk] : null;
  useEffect(() => {
    const cek = () => setTergulir(window.scrollY > 8);
    cek();
    window.addEventListener("scroll", cek, { passive: true });
    return () => window.removeEventListener("scroll", cek);
  }, []);

  return (
    <header
      className={`sticky top-0 z-[var(--z-nav)] transition-[background-color,border-color,box-shadow] duration-300 ${
        tergulir ? "border-b border-line bg-surface/90 shadow-[0_1px_0_rgb(26_30_41/0.02)] backdrop-blur-md" : "border-b border-transparent"
      }`}
    >
      <nav aria-label={t.label} className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:gap-6 md:px-6 lg:px-8">
        <Link href="/" aria-label={t.beranda} className="shrink-0 rounded-lg">
          <Merek ringkasHp />
        </Link>
        <ul className="hidden items-center gap-1 lg:flex">
          {TAUTAN.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="whitespace-nowrap rounded-lg px-3 py-2 text-[15px] font-medium text-muted transition-colors hover:text-foreground">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {ruang ? (
          <Link href={ruang[0]} className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl bg-primary px-3.5 text-[15px] font-semibold text-primary-fg hover:bg-primary-hover sm:px-4">
            {ruang[1]}
            <ArrowRight className="hidden size-4 sm:block" aria-hidden />
          </Link>
        ) : (
        <>
        <a href="/masuk" className="whitespace-nowrap rounded-lg px-2.5 py-2 sm:px-3 text-[15px] font-semibold text-muted transition-colors hover:text-foreground">
          {t.masuk}
        </a>
        <a
          href="/daftar"
          className="group inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl bg-primary px-3.5 text-[15px] sm:px-4 font-semibold text-primary-fg transition-colors hover:bg-primary-hover"
        >
          {/* HP: label pendek agar tombol tidak terlipat dua baris. */}
          <span className="sm:hidden">{t.ctaPendek}</span>
          <span className="hidden sm:inline">{t.cta}</span>
          <ArrowRight className="hidden size-4 transition-transform sm:block duration-200 group-hover:translate-x-0.5" aria-hidden />
        </a>
        </>
        )}
        </div>
      </nav>
    </header>
  );
}
