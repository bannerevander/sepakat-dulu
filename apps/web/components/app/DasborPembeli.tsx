"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ChevronRight, Clock, FileText, MessageCircle, Search, Send, ShoppingBag } from "lucide-react";
import { LencanaTeks, type KunciStatus } from "@/components/ui/Lencana";
import id from "@/i18n/id.json";
import { KartuBengkel } from "./KartuBengkel";
import type { ProfilPublik } from "@/lib/cari/bengkel";
import { useAkun } from "@/lib/akun";
import { formatJumlah } from "@/lib/format";
import { tombolGaris } from "@/components/ui/dasar";
import type { DataPesananSaya } from "@/server/pembeli/akun-pembeli";
import type { RingkasPercakapan } from "@/server/chat/percakapan";

const t = id.app.dasborPembeli;
const ts = id.app.saya;
const satuan = (p: string) => (id.app.satuan as Record<string, string>)[p] ?? "";
const SELESAI = ["ditolak", "kedaluwarsa"];
const GAYA_STATUS: Record<string, KunciStatus> = {
  draf: "perkiraan", menunggu_pengesahan: "perkiraan", dibagikan: "menungguPembeli", diusulkan_pembeli: "diterima",
  disepakati: "terkunci", ditolak: "ditahan", kedaluwarsa: "ditahan",
};

/** D-28: beranda akun pembeli — ringkasan pesanan, chat, dan rekomendasi bengkel. */
export function DasborPembeli({ rekomendasi }: { rekomendasi: ProfilPublik[] }) {
  const akun = useAkun();
  const [data, setData] = useState<DataPesananSaya | null>(null);
  const [chat, setChat] = useState<{ percakapan: RingkasPercakapan[]; belumDibaca: number } | null>(null);

  useEffect(() => {
    fetch("/api/saya", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setData, () => null);
    fetch("/api/chat", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setChat, () => null);
  }, []);

  const nama = akun.status === "pembeli" ? (akun.nama ?? akun.email.split("@")[0]) : "";
  const angka = [
    { label: t.aktif, n: data?.pesanan.filter((p) => !SELESAI.includes(p.status)).length, ikon: ShoppingBag, href: "/pembeli/pesanan" },
    { label: t.menunggu, n: data?.pesanan.filter((p) => p.status === "dibagikan").length, ikon: Clock, href: "/pembeli/pesanan" },
    { label: t.belumDibaca, n: chat?.belumDibaca, ikon: MessageCircle, href: "/pembeli/chat" },
    { label: t.permintaan, n: data?.permintaan.length, ikon: Send, href: "/pembeli/pesanan" },
  ];
  const kartu = "rounded-[var(--radius-lg)] border border-line bg-surface";

  return (
    <div className="grid gap-8">
      <div className="grid gap-4 rounded-[var(--radius-lg)] bg-navy p-5 text-white sm:p-7">
        <div>
          <h1 className="font-display text-[clamp(1.6rem,4vw,2.2rem)] leading-tight tracking-[-0.02em]">{t.halo.replace("{n}", nama)}</h1>
          <p className="mt-1 text-[15px] text-white/80">{t.sub}</p>
        </div>
        <Link href="/cari" className="flex h-12 max-w-[560px] items-center gap-3 rounded-xl bg-white px-4 text-[15px] text-muted hover:ring-2 hover:ring-jingga-300">
          <Search className="size-5 text-primary" aria-hidden />
          {t.cariSub}
        </Link>
      </div>

      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {angka.map(({ label, n, ikon: Ikon, href }) => (
          <li key={label}>
            <Link href={href} className={`${kartu} grid gap-2 p-4 hover:border-line-strong`}>
              <Ikon className="size-5 text-primary" aria-hidden />
              <span className="num text-[28px] font-bold leading-none">{n ?? "–"}</span>
              <span className="text-[13px] font-semibold text-muted">{label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="judul-pesanan-terbaru" className="grid content-start gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="judul-pesanan-terbaru" className="text-[17px] font-bold">{t.pesananTerbaru}</h2>
            <Link href="/pembeli/pesanan" className="inline-flex min-h-10 items-center gap-1 text-[14px] font-semibold text-primary hover:underline">{t.semuaPesanan}<ArrowRight className="size-4" aria-hidden /></Link>
          </div>
          <ul className={`${kartu} overflow-hidden`}>
            {data && !data.pesanan.length && <li className="p-4 text-[14px] text-muted">{t.kosongPesanan}</li>}
            {data?.pesanan.slice(0, 4).map((p) => (
              <li key={p.id} className="border-t border-line first:border-t-0">
                <Link href="/pembeli/pesanan" className="flex items-center gap-3 px-4 py-3 hover:bg-background">
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className="truncate text-[15px] font-bold">{p.bengkel} · <span className="num">{formatJumlah(p.jumlah, satuan(p.produk))}</span></span>
                    <LencanaTeks status={GAYA_STATUS[p.status] ?? "perkiraan"} teks={(ts.status as Record<string, string>)[p.status] ?? p.status} className="w-fit" />
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-[var(--netral-400)]" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="judul-chat-terbaru" className="grid content-start gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="judul-chat-terbaru" className="text-[17px] font-bold">{t.chatTerbaru}</h2>
            <Link href="/pembeli/chat" className="inline-flex min-h-10 items-center gap-1 text-[14px] font-semibold text-primary hover:underline">{t.semuaChat}<ArrowRight className="size-4" aria-hidden /></Link>
          </div>
          <ul className={`${kartu} overflow-hidden`}>
            {chat && !chat.percakapan.length && <li className="p-4 text-[14px] text-muted">{t.kosongChat}</li>}
            {chat?.percakapan.slice(0, 4).map((c) => (
              <li key={c.id} className="border-t border-line first:border-t-0">
                <Link href={`/pembeli/chat/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-background">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">{c.lawan}</span>
                    <span className={`block truncate text-[13px] ${c.belumDibaca ? "font-semibold text-foreground" : "text-muted"}`}>
                      {c.jenisTerakhir === "penawaran" && <FileText className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />}
                      {c.jenisTerakhir === "penawaran" ? id.app.ruangChat.penawaranDikirim : c.pratinjau ?? id.app.ruangChat.belumAdaPesan}
                    </span>
                  </span>
                  {c.belumDibaca > 0 && <span className="num grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-fg">{c.belumDibaca}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <Link href="/pembeli/akun" className="-mb-2 w-fit text-[14px] font-semibold text-primary hover:underline">{id.app.akunData.judul}</Link>

      {!!rekomendasi.length && (
        <section aria-labelledby="judul-rekomendasi" className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="judul-rekomendasi" className="text-[17px] font-bold">{id.app.direktori.rekomendasiJudul}</h2>
            <Link href="/cari" className={`${tombolGaris} h-10 text-[14px]`}><Search className="size-4" aria-hidden />{t.cari}</Link>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rekomendasi.map((b) => <KartuBengkel key={b.slug} b={b} href={`/bengkel/${b.slug}`} />)}
          </ul>
        </section>
      )}
    </div>
  );
}
