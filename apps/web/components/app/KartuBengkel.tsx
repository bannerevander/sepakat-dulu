import Link from "next/link";
import { ArrowRight, BadgeCheck, MapPin, Package } from "lucide-react";
import id from "@/i18n/id.json";
import { tombolGaris, tombolUtama } from "@/components/ui/dasar";
import type { ProfilPublik } from "@/lib/cari/bengkel";
import { teksDitepati } from "@/lib/cari/umum";
import { formatAngka } from "@/lib/format";
import { GambarUsaha } from "./GambarUsaha";

const t = id.app.cari;
const d = id.app.direktori;

/**
 * Kartu bengkel bergaya marketplace (D-20, D-27): foto, kategori, lokasi, produk, rekam jejak janji.
 * Hanya kolom profil publik — tanpa angka kapasitas (H-06).
 */
export function KartuBengkel({ b, href, aksi }: { b: ProfilPublik; href: string; aksi?: string }) {
  const satuan = (id.app.satuan as Record<string, string>)[b.produk[0]] ?? "";
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-cap)]">
      <div className="relative overflow-hidden">
        <GambarUsaha slug={b.slug} foto={b.foto} sektor={b.sektor} nama={b.nama} className="transition-transform duration-500 group-hover:scale-[1.03]" />
        <span className="absolute left-3 top-3 rounded-full bg-surface/95 px-2.5 py-0.5 text-[12px] font-semibold text-foreground shadow-sm">{id.app.sektor[b.sektor]}</span>
        {b.contoh && <span className="absolute right-3 top-3 rounded-full border border-jingga-200 bg-accent-tint px-2 py-0.5 text-[12px] font-semibold text-accent-fg">{t.contohLabel}</span>}
      </div>
      <div className="grid flex-1 content-start gap-2 p-4">
        <p className="text-[17px] font-bold leading-6">{b.nama}</p>
        <p className="flex items-center gap-1.5 text-[13px] text-muted">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          {b.kota}
        </p>
        {b.deskripsi && <p className="line-clamp-2 text-[14px] text-muted">{b.deskripsi}</p>}
        <ul className="flex flex-wrap gap-1.5" aria-label={d.produkLabel}>
          {b.produk.map((p) => (
            <li key={p} className="rounded-full bg-tint px-2.5 py-0.5 text-[12px] font-semibold text-tint-fg">{id.app.produk[p]}</li>
          ))}
        </ul>
        <div className="num mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
          {b.ditepati ? (
            <span className="inline-flex items-center gap-1 font-semibold text-aman">
              <BadgeCheck className="size-4 text-aman-icon" aria-hidden />
              {teksDitepati(b.ditepati)} {t.ditepati}
            </span>
          ) : (
            <span className="text-muted">{t.belumData}</span>
          )}
          <span className="inline-flex items-center gap-1 text-muted">
            <Package className="size-3.5" aria-hidden />
            {d.minimum.replace("{n}", `${formatAngka(b.minimum)} ${satuan}`.trim())}
          </span>
        </div>
      </div>
      <div className="px-4 pb-4">
        <Link href={href} className={`${b.contoh ? tombolGaris : tombolUtama} h-11 w-full text-[15px] after:absolute after:inset-0`}>
          {aksi ?? (b.contoh ? t.lihatContoh : d.lihat)}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </li>
  );
}
