"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import id from "@/i18n/id.json";
import { Lencana } from "@/components/ui/Lencana";
import { IkonWhatsApp } from "@/components/ui/IkonWhatsApp";
import { TombolChat } from "./TombolChat";
import { apiPemasok } from "@/lib/api";
import { formatAngka, formatTanggal } from "@/lib/format";
import type { PeringatanJanji } from "@/server/data/peringatan";

const t = id.app.peringatan;
const satuan = (p: string) => (id.app.satuan as Record<string, string>)[p] ?? "";
const slot = (s: { tanggal: string; batas: string }) => `${formatTanggal(s.tanggal, true)} ${s.batas === "sebelum_produksi" ? id.app.umum.pagi : id.app.umum.sore}`;

/** FR-REAL-03: janji aktif yang tidak lagi aman setelah Lapor Harian, dengan langkah lanjut ke pembeli. */
export function DaftarPeringatan({ judulSaatKosong }: { judulSaatKosong?: string }) {
  const [daftar, setDaftar] = useState<PeringatanJanji[] | null>(null);
  useEffect(() => {
    apiPemasok<{ peringatan: PeringatanJanji[] }>("/api/peringatan").then((r) => setDaftar(r.peringatan)).catch(() => setDaftar([]));
  }, []);
  if (!daftar) return null;
  if (!daftar.length) return judulSaatKosong ? <p className="text-[14px] text-muted">{judulSaatKosong}</p> : null;
  return (
    <section aria-labelledby="judul-peringatan" className="grid gap-3">
      <h2 id="judul-peringatan" className="flex items-center gap-2 text-[17px] font-bold text-rawan">
        <BellRing className="size-5 text-rawan-icon" aria-hidden />
        {t.judul.replace("{n}", String(daftar.length))}
      </h2>
      <ul className="grid gap-3">
        {daftar.map((p) => {
          const pesanWa = t.pesanWa.replace("{n}", formatAngka(p.jumlah)).replace("{s}", satuan(p.produk)).replace("{t}", p.tenggat.map(slot).join(` ${t.dan} `));
          return (
            <li key={p.idPenawaran} className="grid gap-3 rounded-[var(--radius-lg)] border border-rawan-line bg-rawan-bg p-4">
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-[16px]">{p.label} · <span className="num">{formatAngka(p.jumlah)} {satuan(p.produk)}</span></b>
                <Lencana status={p.status} />
              </div>
              <p className="text-[14px]">{t.isi.replace("{t}", p.tenggat.map(slot).join(" + "))}</p>
              <div className="flex flex-wrap gap-2">
                <Link href={`/pesanan/${p.idPenawaran}`} className="inline-flex h-11 items-center rounded-xl bg-primary px-4 text-[14px] font-semibold text-primary-fg hover:bg-primary-hover">{t.buka}</Link>
                <TombolChat mulai={{ idPesanan: p.idPesanan }} label={t.chat} />
                <a href={`https://wa.me/?text=${encodeURIComponent(pesanWa)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-[14px] font-semibold hover:bg-background">
                  <IkonWhatsApp className="size-4" />
                  {t.wa}
                </a>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
