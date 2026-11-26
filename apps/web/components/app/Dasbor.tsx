"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import id from "@/i18n/id.json";
import { Kartu, KepalaHalaman, Segmen } from "@/components/ui/dasar";

const t = id.app.dasbor;
type Rentang = "r7" | "r30";
type KunciMetrik = keyof typeof t.metrik;

// [Data simulasi] konsisten dengan Dasbor-lite di Kotak Masuk (4 ditahan, 2/10 jam, 100%).
// shortcut: angka tetap; dihitung dari tabel komitmen, realisasi, dan lapor_harian setelah DB siap (FR-DASH-01).
const DATA: Record<Rentang, { metrik: Record<KunciMetrik, [string, string] | null>; akurasi: [string, number][] }> = {
  r7: {
    metrik: { ditepati: ["5/5", "100%"], ditahan: ["4", ""], lembur: ["2", "/10 jam"], mitra: null, lain: ["100%", "3/3"] },
    akurasi: [["Potong", 98], ["Jahit", 91], ["QC", 96]],
  },
  r30: {
    metrik: { ditepati: ["11/12", "92%"], ditahan: ["9", ""], lembur: ["7", " jam · batas 10/minggu"], mitra: null, lain: ["100%", "8/8"] },
    akurasi: [["Potong", 97], ["Jahit", 88], ["QC", 95]],
  },
};

function Ubin({ k, nilai }: { k: KunciMetrik; nilai: [string, string] | null }) {
  const m = t.metrik[k];
  return (
    <div className="grid content-start gap-2 rounded-[var(--radius-md)] border border-line bg-surface p-4">
      {nilai ? (
        <p className="num font-display text-[32px] leading-none tracking-[-0.02em] text-navy">
          {nilai[0]}
          {nilai[1] && <span className="ml-1 font-sans text-[13px] font-medium tracking-normal text-muted">{nilai[1]}</span>}
        </p>
      ) : (
        <p className="text-[14px] font-semibold text-muted">{t.belumAda}</p>
      )}
      <p className="text-[14px] font-semibold">{m.label}</p>
      <details className="group text-[13px]">
        <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 font-semibold text-primary">
          <Info className="size-3.5" aria-hidden />
          {t.definisi}
        </summary>
        <p className="mt-1 text-muted">{m.def}</p>
      </details>
    </div>
  );
}

export function Dasbor() {
  const [r, setR] = useState<Rentang>("r7");
  const d = DATA[r];
  return (
    <div className="mx-auto grid max-w-[1080px] gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />
      <div className="flex flex-wrap items-center gap-3">
        <Segmen label={t.rentang} pilihan={[["r7", t.r7], ["r30", t.r30]] as const} nilai={r} ubah={setR} />
        <span className="num text-[14px] text-muted">{r === "r7" ? t.rentang7 : t.rentang30}</span>
        <span className="ml-auto rounded-md border border-jingga-200 bg-accent-tint px-2 text-[12px] font-semibold leading-5 text-accent-fg">
          {id.app.kotak.proksi} · {id.umum.dataSimulasi}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-live="polite">
        {(Object.keys(t.metrik) as KunciMetrik[]).map((k) => (
          <Ubin key={k} k={k} nilai={d.metrik[k]} />
        ))}
      </div>

      <Kartu className="grid gap-4">
        <div>
          <h2 className="text-[17px] font-bold">{t.akurasiJudul}</h2>
          <p className="text-[13px] text-muted">{t.akurasiKet}</p>
        </div>
        <ul className="num grid gap-3">
          {d.akurasi.map(([nama, p]) => (
            <li key={nama} className="grid grid-cols-[72px_1fr_48px] items-center gap-3 text-[14px]">
              <span className="font-semibold">{nama}</span>
              <span className="relative h-3.5 rounded-full bg-sunken" aria-hidden>
                <span className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-300" style={{ width: `${p}%` }} />
              </span>
              <b className="text-right">{p}%</b>
            </li>
          ))}
        </ul>
      </Kartu>
    </div>
  );
}
