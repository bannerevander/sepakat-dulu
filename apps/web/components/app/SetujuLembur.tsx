"use client";

import { useState } from "react";
import { CircleCheck, Info } from "lucide-react";
import id from "@/i18n/id.json";
import { tombolGaris } from "@/components/ui/dasar";
import { HalamanTunggal } from "./HalamanTunggal";

const t = id.app.setuju;

// S-19: dua tombol setara tanpa pilihan bawaan; jawaban disimpan sebagai jumlah, tanpa nama (H-08).
// shortcut: jawaban hanya di memori halaman; disimpan sebagai hitungan per pengecualian lembur setelah API siap.
export function SetujuLembur() {
  const [jawab, setJawab] = useState<"ya" | "tidak" | null>(null);
  return (
    <HalamanTunggal judul={t.judul} sub={id.app.usaha}>
      <h1 className="text-[20px] font-bold leading-7">{t.untuk}</h1>
      <dl className="grid grid-cols-2 gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-5 text-[15px]">
        {[
          [t.tahap, t.tahapIsi],
          [t.tanggal, t.tanggalIsi],
          [t.jam, t.jamIsi],
          [t.durasi, t.durasiIsi],
        ].map(([l, v]) => (
          <div key={l}>
            <dt className="text-[13px] text-muted">{l}</dt>
            <dd className="num font-bold">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-[14px]">{t.upah}</p>
      <p className="flex gap-2 text-[13px] text-muted">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t.anonim}
      </p>

      {jawab ? (
        <div role="status" className="anim-ganti grid gap-3 rounded-[var(--radius-lg)] border border-aman-line bg-aman-bg p-5 text-aman">
          <p className="flex items-center gap-2 text-[17px] font-bold">
            <CircleCheck className="size-6 text-aman-icon" aria-hidden />
            {t.terimaKasih}
          </p>
          <p className="text-[14px] text-foreground">{jawab === "ya" ? t.jawabYa : t.jawabTidak}</p>
          <button type="button" onClick={() => setJawab(null)} className={`${tombolGaris} h-11 w-fit text-[14px]`}>{t.ubah}</button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {(["ya", "tidak"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setJawab(k)} className={`${tombolGaris} h-14 text-[16px]`}>
              {k === "ya" ? t.ya : t.tidak}
            </button>
          ))}
        </div>
      )}
    </HalamanTunggal>
  );
}
