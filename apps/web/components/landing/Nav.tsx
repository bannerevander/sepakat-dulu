"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import id from "@/i18n/id.json";
import { Merek } from "./Merek";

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
      <nav aria-label={t.label} className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-6 px-4 md:px-6 lg:px-8">
        <Link href="/" aria-label={t.beranda} className="rounded-lg">
          <Merek />
        </Link>
        <ul className="hidden items-center gap-1 md:flex">
          {TAUTAN.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="rounded-lg px-3 py-2 text-[15px] font-medium text-muted transition-colors hover:text-foreground">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
        <a href="/masuk" className="rounded-lg px-3 py-2 text-[15px] font-semibold text-muted transition-colors hover:text-foreground">
          {t.masuk}
        </a>
        <a
          href="/beranda"
          className="group inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-[15px] font-semibold text-primary-fg transition-colors hover:bg-primary-hover"
        >
          {t.cta}
          <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
        </a>
        </div>
      </nav>
    </header>
  );
}
