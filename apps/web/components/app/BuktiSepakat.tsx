"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CircleCheck, Copy, ReceiptText } from "lucide-react";
import id from "@/i18n/id.json";
import { Kabar, Kartu, KepalaHalaman, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { HASH_DEMO } from "@/lib/demo/data";
import { useDemo } from "@/lib/demo/state";

const t = id.app.bukti;
const tp = id.app.pesanan;

export function BuktiSepakat() {
  const demo = useDemo();
  const [kabar, setKabar] = useState("");
  const kamis = demo.pilihan?.kamis ?? 360;
  const jumat = demo.pilihan?.jumat ?? 140;
  const urlCek = typeof window !== "undefined" ? `${window.location.origin}/cek/${HASH_DEMO}` : `/cek/${HASH_DEMO}`;
  const saksi = t.teksSaksi.replace("{k}", String(kamis)).replace("{j}", String(jumat)).replace("{h}", HASH_DEMO.toUpperCase()).replace("{url}", urlCek);

  const salin = async () => {
    try {
      await navigator.clipboard.writeText(saksi);
      setKabar(id.app.umum.disalin);
    } catch {
      setKabar("");
    }
  };

  return (
    <div className="mx-auto grid max-w-[560px] gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />
      {!demo.terkunci ? (
        <Kartu className="grid gap-3">
          <p className="text-[15px]">{t.belum}</p>
          <Link href="/pesanan/k-demo" className={`${tombolUtama} w-fit`}>
            {t.keDetail}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Kartu>
      ) : (
        <>
          <div className="overflow-hidden rounded-[var(--radius-lg)] border-[1.5px] border-primary bg-surface shadow-[var(--shadow-cap)]">
            <div className="flex items-center gap-2 border-b border-aman-line bg-aman-bg px-4 py-3 text-[15px] font-bold text-aman">
              <ReceiptText className="size-5" aria-hidden />
              {tp.buktiTerbit}
            </div>
            <div className="num grid gap-3 px-4 py-4 text-[14px]">
              <div className="flex justify-between gap-3"><span className="text-muted">{id.app.cek.usaha}</span><b>{id.app.usaha}</b></div>
              <div>
                <p className="mb-1.5 text-[13px] text-muted">{id.app.cek.jadwal}</p>
                <div className="flex justify-between"><span className="text-muted">{tp.kamis} {id.app.pembeli.wib}</span><b className="text-[18px]">{kamis} {id.umum.tas}</b></div>
                <div className="flex justify-between"><span className="text-muted">{tp.jumat} {id.app.pembeli.wib}</span><b className="text-[18px]">{jumat} {id.umum.tas}</b></div>
              </div>
              <div className="flex items-center justify-between"><span className="text-muted">{id.app.cek.sidik}</span><span className="rounded bg-sunken px-2 py-0.5 font-mono font-semibold tracking-wider">{HASH_DEMO.toUpperCase()}</span></div>
              <p className="flex items-center gap-2"><CircleCheck className="size-5 text-aman-icon" aria-hidden />{id.app.cek.c2}</p>
            </div>
          </div>
          <p className="text-[13px] text-muted">{t.tunjukkan}</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button type="button" onClick={salin} className={tombolGaris}>
              <Copy className="size-4" aria-hidden />
              {t.saksi}
            </button>
            <Link href={`/cek/${HASH_DEMO}`} className={tombolUtama}>
              <CircleCheck className="size-5" aria-hidden />
              {t.cek}
            </Link>
          </div>
          <Kabar teks={kabar} />
          <p className="text-[13px] text-muted">{id.app.cek.batas}</p>
        </>
      )}
    </div>
  );
}
