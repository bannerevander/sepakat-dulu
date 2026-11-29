import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { CirclePause } from "lucide-react";
import id from "@/i18n/id.json";
import { TombolKembali } from "./TombolKembali";
import { NavPembeliAtas } from "./NavPembeli";

/** Kerangka halaman tanpa akun (pembeli, pekerja, galat): satu kolom 480 px di tengah (design.md §6.1). */
export function HalamanTunggal({ judul, sub, children, lebar = false, akun = false, kembali }: { judul: string; sub?: string; children: ReactNode; lebar?: boolean | "penuh"; akun?: boolean; kembali?: string }) {
  // "penuh": halaman bergaya marketplace (Cari bengkel, D-20).
  const maks = lebar === "penuh" ? "max-w-[1080px]" : lebar ? "max-w-[720px]" : "max-w-[480px]";
  const halaman = (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-line bg-surface">
        <div className={`mx-auto flex ${maks} items-center gap-3 px-4 py-3`}>
          <Link href="/" aria-label={id.app.strip.keBeranda} className="shrink-0 rounded-lg">
            <Image src="/brand/logo.png" alt="" width={36} height={36} className="size-9" priority />
          </Link>
          <div>
            <p className="text-[16px] font-bold leading-5">{judul}</p>
            {sub && <p className="text-[12px] text-muted">{sub}</p>}
          </div>
          {/* Halaman publik pembeli (Cari bengkel, profil bengkel): Masuk / Pesanan saya (D-26). */}
          {akun && <NavPembeliAtas />}
        </div>
      </header>
      <main id="isi" className={`mx-auto grid ${maks} gap-4 px-4 py-6 ${akun ? "pb-24 lg:pb-6" : ""}`}>
        {/* kembali = tujuan cadangan bila halaman dibuka langsung (bukan dari halaman situs ini). */}
        {kembali && <TombolKembali cadangan={kembali} className="-mb-2" />}
        {children}
      </main>
    </div>
  );
  return halaman;
}

/** S-11: teks sama untuk kedaluwarsa dan dicabut, tanpa data pesanan (FR-BUY-01). */
export function TautanTidakBerlaku() {
  const t = id.app.pembeli;
  return (
    <HalamanTunggal judul={id.meta.nama}>
      <div className="grid justify-items-center gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-8 text-center">
        <CirclePause className="size-12 text-muted" aria-hidden />
        <h1 className="text-[20px] font-bold">{t.tidakBerlaku}</h1>
        <p className="text-[15px] text-muted">{t.tidakBerlakuIsi}</p>
        {/* UX-26: bukan jalan buntu. */}
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Link href="/pembeli/pesanan" className="inline-flex h-11 items-center rounded-xl bg-primary px-4 text-[15px] font-semibold text-primary-fg hover:bg-primary-hover">{t.kePesananSaya}</Link>
          <Link href="/" className="inline-flex h-11 items-center rounded-xl border border-line-strong px-4 text-[15px] font-semibold hover:bg-background">{id.app.galat.keDepan}</Link>
        </div>
      </div>
    </HalamanTunggal>
  );
}
