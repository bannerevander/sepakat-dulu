"use client";

import { useRef, useState } from "react";
import { CircleCheck, ClipboardCheck, TriangleExclamationPoint } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, Kartu, KepalaHalaman, Segmen, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { formatAngka } from "@/lib/format";

const t = id.app.lapor;
// Rencana Selasa 1 Des dari kalender sah K-DEMO [Data simulasi].
const RENCANA = { Potong: 300, Jahit: 140, QC: 300 } as const;
type Tahap = keyof typeof RENCANA;
const CHIP = [0, 30, 60, 120];

export function LaporHarian() {
  const [tahap, setTahap] = useState<Tahap>("Jahit");
  const [aktual, setAktual] = useState<number>(RENCANA.Jahit);
  const [menit, setMenit] = useState(0);
  const [tersimpan, setTersimpan] = useState<{ tahap: Tahap; selisih: number; menit: number } | null>(null);
  const judulHasil = useRef<HTMLHeadingElement>(null);
  const rencana = RENCANA[tahap];

  // shortcut: peringatan dini (FR-REAL-03, uji ulang semua janji aktif) dijalankan server setelah laporan disimpan ke DB.
  const simpan = () => {
    setTersimpan({ tahap, selisih: aktual - rencana, menit });
    requestAnimationFrame(() => judulHasil.current?.focus());
  };

  if (tersimpan) {
    const kurang = tersimpan.selisih < 0;
    return (
      <div className="mx-auto grid max-w-[560px] gap-6">
        <KepalaHalaman judul={t.judul} />
        <Kartu className="anim-ganti grid gap-3">
          <h2 ref={judulHasil} tabIndex={-1} className="flex items-center gap-2 text-[19px] font-bold text-aman outline-none">
            <CircleCheck className="size-6 text-aman-icon" aria-hidden />
            {t.tersimpan.replace("{t}", tersimpan.tahap)}
          </h2>
          <p className={`flex gap-2 rounded-xl p-3 text-[14px] ${kurang ? "border border-rawan-line bg-rawan-bg text-rawan" : "bg-background"}`}>
            {kurang && <TriangleExclamationPoint className="mt-0.5 size-5 shrink-0 text-rawan-icon" aria-hidden />}
            {kurang
              ? t.kurangIsi.replace("{t}", tersimpan.tahap).replace("{n}", formatAngka(-tersimpan.selisih))
              : tersimpan.selisih > 0
                ? t.lebihIsi.replace("{n}", formatAngka(tersimpan.selisih))
                : t.sesuaiIsi}
          </p>
          {tersimpan.menit > 0 && <p className="text-[14px] text-muted">{t.lemburCatat.replace("{m}", String(tersimpan.menit))}</p>}
          <button type="button" onClick={() => setTersimpan(null)} className={`${tombolGaris} mt-1`}>
            {t.lagi}
          </button>
        </Kartu>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[560px] gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />
      <Kartu className="grid gap-5">
        <dl className="grid grid-cols-2 gap-3 text-[14px]">
          <div>
            <dt className="text-muted">{t.tanggal}</dt>
            <dd className="font-semibold">{t.tanggalIsi}</dd>
          </div>
          <div>
            <dt className="text-muted">{t.rencana}</dt>
            <dd className="num font-semibold">{formatAngka(rencana)} {id.umum.tas}</dd>
          </div>
        </dl>
        <div className="grid gap-1.5">
          <span className="text-[15px] font-semibold">{t.tahap}</span>
          <Segmen
            label={t.tahap}
            pilihan={(Object.keys(RENCANA) as Tahap[]).map((k) => [k, k] as const)}
            nilai={tahap}
            ubah={(k) => {
              setTahap(k);
              setAktual(RENCANA[k]);
            }}
          />
        </div>
        <Bidang label={t.aktual}>
          <IsianAngka nilai={aktual} ubah={setAktual} label={t.aktual} satuan={id.umum.tas} max={2000} />
        </Bidang>
        <button type="button" onClick={() => setAktual(rencana)} className="-mt-2 h-11 w-fit rounded-xl bg-tint px-4 text-[14px] font-semibold text-tint-fg hover:bg-indigo-100">
          {t.sesuai}
        </button>
        <fieldset className="grid gap-2">
          <legend className="text-[15px] font-semibold">{t.lembur}</legend>
          <p className="text-[13px] text-muted">{t.lemburBantu}</p>
          <div className="flex flex-wrap gap-2">
            {CHIP.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={menit === m}
                onClick={() => setMenit(m)}
                className={`num h-11 min-w-14 rounded-[var(--radius-sm)] border px-3 text-[15px] font-semibold ${menit === m ? "border-2 border-primary bg-tint text-tint-fg" : "border-input bg-surface"}`}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="max-w-[240px]">
            <IsianAngka nilai={menit} ubah={setMenit} label={t.lembur} satuan={t.menit} langkah={15} max={240} kecil />
          </div>
        </fieldset>
        <button type="button" onClick={simpan} className={tombolUtama}>
          <ClipboardCheck className="size-5" aria-hidden />
          {t.simpan}
        </button>
      </Kartu>
    </div>
  );
}
