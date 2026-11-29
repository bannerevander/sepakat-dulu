"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAkun } from "@/lib/akun";
import id from "@/i18n/id.json";

/** Tautan akun di header halaman publik: Masuk, Pesanan saya (pembeli), atau Kotak Masuk (UMKM). */
export function TautanAkun() {
  const akun = useAkun();
  const path = usePathname();
  if (akun.status === "memuat") return null;
  const [href, teks] =
    akun.status === "pembeli" ? ["/pembeli", id.nav.berandaSaya] : akun.status === "ada" ? ["/beranda", id.nav.kotakMasuk] : [`/masuk?ke=${encodeURIComponent(path)}&sebagai=pembeli`, id.nav.masuk];
  return (
    <Link href={href} className="ml-auto inline-flex h-10 shrink-0 items-center rounded-xl border border-line-strong px-3.5 text-[14px] font-semibold hover:bg-background">
      {teks}
    </Link>
  );
}
