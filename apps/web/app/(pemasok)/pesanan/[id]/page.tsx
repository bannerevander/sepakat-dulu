import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import id from "@/i18n/id.json";
import { DetailPesanan } from "@/components/app/DetailPesanan";
import { Lencana } from "@/components/ui/Lencana";
import { PESANAN } from "@/lib/demo/data";
import { formatJumlah } from "@/lib/format";

const t = id.app.pesanan;

export const metadata: Metadata = { title: id.app.nav.pesanan, robots: { index: false } };

export function generateStaticParams() {
  return PESANAN.map((p) => ({ id: p.id }));
}

export default async function HalamanPesanan({ params }: { params: Promise<{ id: string }> }) {
  const { id: pid } = await params;
  const p = PESANAN.find((x) => x.id === pid);
  if (!p) notFound();
  if (p.id === "k-demo") return <DetailPesanan />;

  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <Link href="/beranda" className="inline-flex w-fit items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        {t.kembali}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-display text-[clamp(1.7rem,3.6vw,2.4rem)] leading-[1.05] tracking-[-0.03em] text-navy">
          {p.pembeli} · <span className="num">{formatJumlah(p.jumlah, p.satuan)}</span>
        </h1>
        <Lencana status={p.status} className="mt-1" />
      </div>
      <p className="num text-[15px] text-muted">{p.ringkas}</p>
      <div className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
        <p className="text-[15px]">{t.detailLain}</p>
        <Link href="/pesanan/k-demo" className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-fg hover:bg-primary-hover">
          {t.keK}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
