import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone, MessageCircle, BarChart3, CalendarDays, ChevronRight, ClipboardList, Handshake, PackagePlus, Rocket, Search, SlidersHorizontal } from "lucide-react";
import id from "@/i18n/id.json";
import { KepalaHalaman } from "@/components/ui/dasar";

const t = id.app;
export const metadata: Metadata = { title: t.lainnya.judul, robots: { index: false } };

// Halaman yang tidak ada di tab bawah HP lebih dulu (UX-25).
const DAFTAR = [
  ["/chat", t.nav.chat, t.lainnya.item.chat, MessageCircle],
  ["/papan", t.nav.papan, t.papan.lainnya, Megaphone],
  ["/lapor", t.nav.lapor, t.lainnya.item.lapor, ClipboardList],
  ["/dasbor", t.nav.dasbor, t.lainnya.item.dasbor, BarChart3],
  ["/mitra", t.nav.mitra, t.lainnya.item.mitra, Handshake],
  ["/pengaturan", t.nav.pengaturan, t.lainnya.item.pengaturan, SlidersHorizontal],
  ["/pesanan/baru", t.nav.catat, t.lainnya.item.catat, PackagePlus],
  ["/kapasitas", t.nav.kapasitas, t.lainnya.item.kapasitas, CalendarDays],
  ["/cari", t.nav.cari, t.lainnya.item.cari, Search],
  ["/mulai", t.nav.mulai, t.lainnya.item.mulai, Rocket],
] as const;

export default function HalamanLainnya() {
  return (
    <div className="grid max-w-[880px] gap-6">
      <KepalaHalaman judul={t.lainnya.judul} sub={t.lainnya.sub} kembali={false} />
      <ul className="overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
        {DAFTAR.map(([href, judul, ket, Ikon]) => (
          <li key={href} className="border-t border-line first:border-t-0">
            <Link href={href} className="group grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-4 hover:bg-background sm:px-5">
              <Ikon className="size-5 text-primary" aria-hidden />
              <span>
                <span className="block text-[16px] font-bold">{judul}</span>
                <span className="block text-[13px] text-muted">{ket}</span>
              </span>
              <ChevronRight className="size-5 text-[var(--netral-400)] transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
