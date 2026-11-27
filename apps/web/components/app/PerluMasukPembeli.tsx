"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { LogIn, UserRound } from "lucide-react";
import id from "@/i18n/id.json";
import type { Akun } from "@/lib/akun";
import { tombolGaris, tombolUtama } from "@/components/ui/dasar";

const t = id.app.perluMasuk;

/** D-26: ajakan masuk/daftar sebagai pembeli sebelum berinteraksi dengan UMKM. Kosong bila sudah pembeli. */
export function PerluMasukPembeli({ akun, ke }: { akun: Akun; ke?: string }) {
  const path = usePathname();
  const cari = useSyncExternalStore(() => () => {}, () => window.location.search, () => "");
  if (akun.status === "pembeli" || akun.status === "memuat") return null;
  // Kembali ke halaman yang sama (termasuk isian pencarian) setelah masuk.
  const kembali = encodeURIComponent(ke ?? path + cari);
  return (
    <div className="grid gap-3 rounded-[var(--radius-lg)] border border-indigo-200 bg-tint p-4">
      <p className="flex items-start gap-2 text-[15px] font-bold text-foreground">
        <UserRound className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        {t.judul}
      </p>
      <p className="text-[14px] text-muted">{akun.status === "ada" ? t.umkm : t.isi}</p>
      {akun.status === "ada" ? (
        <button
          type="button"
          onClick={async () => {
            await fetch("/api/akun/keluar", { method: "POST" }).catch(() => null);
            // Muat ulang penuh agar status akun UMKM di memori hilang.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.assign(`/masuk?sebagai=pembeli&ke=${kembali}`);
          }}
          className={`${tombolUtama} h-11 w-fit text-[15px]`}
        >
          <LogIn className="size-4" aria-hidden />
          {t.keluarMasuk}
        </button>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Link href={`/daftar?sebagai=pembeli&ke=${kembali}`} className={`${tombolUtama} h-11 text-[15px]`}>{t.daftar}</Link>
          <Link href={`/masuk?sebagai=pembeli&ke=${kembali}`} className={`${tombolGaris} h-11 text-[15px]`}>{t.masuk}</Link>
        </div>
      )}
    </div>
  );
}
