"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import id from "@/i18n/id.json";
import { LencanaChat, NAV_PEMBELI, useBelumDibaca } from "./AppShell";
import { TautanAkun } from "./TautanAkun";
import { useAkun } from "@/lib/akun";

// UX-08: di halaman publik (Cari, profil bengkel), pembeli yang sudah masuk tetap punya menu pembeli. Menu dipasang
// di header dan sebagai tab bawah (sibling isi halaman), sehingga isi halaman tidak dirakit ulang saat status akun terbaca.
const aktifDi = (path: string, href: string) =>
  href === "/pembeli" ? path === "/pembeli" : href === "/cari" ? path.startsWith("/cari") || path.startsWith("/bengkel/") : path.startsWith(href);

export function NavPembeliAtas() {
  const akun = useAkun();
  const path = usePathname();
  const pembeli = akun.status === "pembeli";
  const belum = useBelumDibaca(pembeli);
  if (!pembeli) return <TautanAkun />;
  return (
    <>
    <NavPembeliBawah belum={belum} path={path} />
    <nav aria-label={id.app.nav.label} className="ml-auto hidden items-center gap-1 lg:flex">
      {NAV_PEMBELI.map(({ href, label, ikon: Ikon }) => (
        <Link key={href} href={href} aria-current={aktifDi(path, href) ? "page" : undefined}
          className={`relative inline-flex h-10 items-center gap-2 rounded-xl px-3 text-[14px] font-semibold ${aktifDi(path, href) ? "bg-tint text-tint-fg" : "text-muted hover:text-foreground"}`}>
          <Ikon className="size-4" aria-hidden />
          {label}
          {href === "/pembeli/chat" && <LencanaChat n={belum} />}
        </Link>
      ))}
    </nav>
    </>
  );
}

function NavPembeliBawah({ belum, path }: { belum: number; path: string }) {
  return (
    <nav aria-label={id.app.nav.label} className="fixed inset-x-0 bottom-0 z-[var(--z-nav)] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid grid-cols-4">
        {NAV_PEMBELI.map(({ href, label, ikon: Ikon }) => (
          <li key={href}>
            <Link href={href} aria-current={aktifDi(path, href) ? "page" : undefined}
              className={`flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-semibold ${aktifDi(path, href) ? "text-primary" : "text-muted"}`}>
              <span className="relative">
                <Ikon className="size-5" aria-hidden />
                {href === "/pembeli/chat" && <LencanaChat n={belum} kecil teks={false} />}
              </span>
              {label}
              {href === "/pembeli/chat" && !!belum && <span className="sr-only">, {id.app.ruangChat.baru.replace("{n}", String(belum))}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
