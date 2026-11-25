"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, OctagonX, Plus, ShieldCheck, TriangleExclamationPoint } from "lucide-react";
import id from "@/i18n/id.json";
import { Judul } from "./Judul";
import { Reveal } from "./Reveal";

const t = id.coba;
const MIN = 340;
const MAX = 500;
const LANGKAH = 20;

// shortcut: ambang dari angka uji K-DEMO (AT-01: nominal Kamis 400, terburuk 360);
// diganti tabel kelayakan dari packages/engine setelah mesin selesai (FR-BUY-04).
type Status = "aman" | "rawan" | "kurang";
const statusDari = (n: number): Status => (n <= 360 ? "aman" : n <= 400 ? "rawan" : "kurang");

const GAYA: Record<Status, { ikon: typeof ShieldCheck; kelas: string; ikonKelas: string }> = {
  aman: { ikon: ShieldCheck, kelas: "border-aman-line bg-aman-bg text-aman", ikonKelas: "text-aman-icon" },
  rawan: { ikon: TriangleExclamationPoint, kelas: "border-rawan-line bg-rawan-bg text-rawan", ikonKelas: "text-rawan-icon" },
  kurang: { ikon: OctagonX, kelas: "border-kurang-line bg-kurang-bg text-kurang", ikonKelas: "text-kurang-icon" },
};

const isi = (s: Status, n: number) => t.status[s].isi.replace("{n}", String(n)).replace("{k}", String(n - 400));

/** Angka bergulir ala iOS: hanya digit yang berubah bergeser (design.md §8, G2). */
function AngkaGulir({ nilai, arah }: { nilai: number; arah: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const lama = useRef(nilai);
  useEffect(() => {
    const el = ref.current;
    const sebelum = String(lama.current).padStart(3, " ");
    lama.current = nilai;
    if (!el || !arah || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const kini = String(nilai).padStart(3, " ");
    Array.from(el.children).forEach((d, i) => {
      if (sebelum[i] !== kini[i])
        (d as HTMLElement).animate(
          [{ transform: `translateY(${arah > 0 ? 8 : -8}px)`, opacity: 0 }, { transform: "none", opacity: 1 }],
          { duration: 160, easing: "cubic-bezier(0.2, 0, 0, 1)" },
        );
    });
  }, [nilai, arah]);
  return (
    <span ref={ref} className="num inline-flex text-[28px] font-bold leading-8" aria-hidden>
      {String(nilai)
        .split("")
        .map((c, i) => (
          <span key={i} className="inline-block w-[0.62em] text-center">
            {c}
          </span>
        ))}
    </span>
  );
}

export function CobaSendiri() {
  const [n, setN] = useState(400);
  const [arah, setArah] = useState(0);
  const [kilat, setKilat] = useState(0);
  const status = statusDari(n);
  const statusLama = useRef(status);
  const [ganti, setGanti] = useState(0);

  useEffect(() => {
    if (statusLama.current !== status) {
      statusLama.current = status;
      setGanti((g) => g + 1);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) navigator.vibrate?.(10);
    }
  }, [status]);

  const ubah = (baru: number, dari: "ketuk" | "geser") => {
    const v = Math.max(MIN, Math.min(MAX, baru));
    if (v === n) return;
    setArah(dari === "ketuk" ? Math.sign(v - n) : 0);
    setN(v);
    setKilat((k) => k + 1);
  };

  const g = GAYA[status];
  const Ikon = g.ikon;

  return (
    <section id="coba" aria-labelledby="judul-coba" className="scroll-mt-20 border-b border-jingga-100 bg-[linear-gradient(180deg,var(--jingga-50),#FFFBF7)]">
      <div className="mx-auto max-w-[1200px] px-4 py-20 md:px-6 lg:px-8 lg:py-28">
      <div className="grid items-center gap-12 lg:grid-cols-[1fr_minmax(0,460px)] lg:gap-16">
        <div>
          <Judul id="judul-coba" eyebrow={t.eyebrow} judul={t.judul} sub={t.sub} />
          <Reveal delay={120}>
            <p className="mt-6 max-w-[34rem] rounded-xl border border-dashed border-line-strong px-4 py-3 text-[14px] leading-[1.6] text-muted">
              {t.catatan}
            </p>
          </Reveal>
        </div>

        <Reveal delay={150}>
          <div className="rounded-[28px] border border-line bg-surface p-5 shadow-[0_24px_60px_-30px_rgb(33_53_136/0.35)] sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[15px] font-bold">{t.eyebrow}</span>
              <span className="rounded-md border border-jingga-200 bg-accent-tint px-2 text-[12px] font-semibold leading-5 text-accent-fg">
                {id.umum.dataSimulasi}
              </span>
            </div>
            <p className="mt-3 text-[20px] font-bold leading-7 tracking-[-0.01em]">{t.pertanyaan}</p>

            <div className="mt-5 flex h-14 items-stretch overflow-hidden rounded-[var(--radius-md)] border border-input bg-surface">
              <button
                type="button"
                onClick={() => ubah(n - LANGKAH, "ketuk")}
                disabled={n <= MIN}
                aria-label={t.kurangi}
                className="grid w-14 place-items-center bg-sunken transition-colors hover:bg-line disabled:text-disabled"
              >
                <Minus className="size-5" aria-hidden />
              </button>
              <div className="flex flex-1 items-center justify-center gap-1.5 border-x border-line">
                <AngkaGulir nilai={n} arah={arah} />
                <span className="text-[15px] font-medium text-muted">{id.umum.tas}</span>
              </div>
              <button
                type="button"
                onClick={() => ubah(n + LANGKAH, "ketuk")}
                disabled={n >= MAX}
                aria-label={t.tambah}
                className="grid w-14 place-items-center bg-sunken transition-colors hover:bg-line disabled:text-disabled"
              >
                <Plus className="size-5" aria-hidden />
              </button>
            </div>

            <div className="relative mt-5 px-1">
              <div aria-hidden className="grid h-1.5 grid-cols-[2fr_2fr_4fr] gap-[3px] overflow-hidden rounded-full">
                <i className="bg-[var(--hijau-200)]" />
                <i className="bg-[var(--kuning-200)]" />
                <i className="bg-[var(--merah-200)]" />
              </div>
              <input
                type="range"
                min={MIN}
                max={MAX}
                step={LANGKAH}
                value={n}
                onChange={(e) => ubah(Number(e.target.value), "geser")}
                aria-label={t.geser}
                aria-valuetext={`${n} ${id.umum.tas}, ${t.status[status].judul}`}
                className="geser absolute inset-x-0 -top-3 h-7 w-full cursor-pointer appearance-none bg-transparent"
              />
              <div aria-hidden className="mt-2 grid grid-cols-[2fr_2fr_4fr] gap-[3px] text-[11px] font-semibold text-muted">
                <span>{t.zonaAman}</span>
                <span>{t.zonaRawan}</span>
                <span>{t.zonaKurang}</span>
              </div>
            </div>

            <div
              key={ganti}
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className={`${ganti ? "anim-ganti" : ""} mt-5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-[var(--radius-md)] border px-4 py-3 ${g.kelas}`}
            >
              <Ikon className={`row-span-2 mt-0.5 size-6 ${g.ikonKelas}`} aria-hidden />
              <b className="text-base">{t.status[status].judul}</b>
              <p className="num text-[14px] leading-5">{isi(status, n)}</p>
            </div>

            <div key={`k${kilat}`} className={`${kilat ? "kilat" : ""} num mt-3 flex justify-between rounded-lg px-2 py-1.5 text-[14px] text-muted`}>
              <span>{t.sisa}</span>
              <b className="text-foreground">
                {MAX - n} {id.umum.tas}
              </b>
            </div>
          </div>
        </Reveal>
      </div>
      </div>
    </section>
  );
}
