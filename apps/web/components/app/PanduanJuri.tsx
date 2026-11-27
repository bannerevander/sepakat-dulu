"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, Compass, X } from "lucide-react";
import id from "@/i18n/id.json";

const t = id.app.panduan;
const KUNCI = "sd-panduan-juri";
const EVENT = "sd-panduan";

// Progres hanya kenyamanan per perangkat juri; aman bila penyimpanan browser diblokir.
function baca(): string {
  try {
    return localStorage.getItem(KUNCI) ?? "";
  } catch {
    return "";
  }
}
function tandai(i: number, selesai: boolean) {
  const s = new Set(baca().split(",").filter(Boolean));
  if (selesai) s.add(String(i));
  else s.delete(String(i));
  try {
    localStorage.setItem(KUNCI, [...s].join(","));
  } catch {
    /* tanpa ingatan */
  }
  window.dispatchEvent(new Event(EVENT));
}
const langganan = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};

/** Panduan 6 langkah untuk akun percobaan juri (pengganti Panduan Demo FR-DEMO-05 setelah D-18). */
export function PanduanJuri() {
  const [buka, setBuka] = useState(false);
  const mentah = useSyncExternalStore(langganan, baca, () => "");
  const selesai = new Set(mentah.split(",").filter(Boolean));
  const tombol = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (buka) panel.current?.focus();
  }, [buka]);

  const tutup = () => {
    setBuka(false);
    tombol.current?.focus();
  };

  // Escape hanya bila fokus di dalam panel (tidak mencuri Escape dialog lain); Tab berputar di dalam panel
  // agar fokus tidak jatuh ke halaman yang tertutup lembar bawah (temuan Neon R03-11, WCAG 2.4.11).
  const tombolPanel = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      return tutup();
    }
    if (e.key !== "Tab" || !panel.current) return;
    const fokus = [...panel.current.querySelectorAll<HTMLElement>("a[href], button, input")];
    const [awal, akhir] = [fokus[0], fokus.at(-1)];
    if (e.shiftKey && (document.activeElement === awal || document.activeElement === panel.current)) {
      e.preventDefault();
      akhir?.focus();
    } else if (!e.shiftKey && document.activeElement === akhir) {
      e.preventDefault();
      awal?.focus();
    }
  };

  return (
    <>
      <button
        ref={tombol}
        type="button"
        aria-expanded={buka}
        aria-controls={buka ? "panel-panduan" : undefined}
        aria-label={`${t.tombol} ${selesai.size}/${t.langkah.length}`}
        onClick={() => setBuka(!buka)}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-jingga-200 bg-accent-tint px-2.5 font-semibold text-accent-fg hover:bg-jingga-50"
      >
        <Compass className="size-3.5" aria-hidden />
        <span className="hidden sm:inline">{t.tombol}</span>
        <span className="num">{selesai.size}/{t.langkah.length}</span>
      </button>
      {buka && (
        <>
        {/* Latar HP: ketuk di luar untuk menutup (design.md §9.9); tidak dapat difokus karena ada tombol Tutup. */}
        <div aria-hidden onClick={tutup} className="fixed inset-0 z-[var(--z-guide)] bg-black/30 sm:hidden" />
        <div
          id="panel-panduan"
          ref={panel}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-panduan"
          onKeyDown={tombolPanel}
          className="fixed inset-x-0 bottom-0 z-[var(--z-guide)] max-h-[80dvh] overflow-y-auto rounded-t-[var(--radius-lg)] border border-line bg-surface p-5 shadow-[var(--shadow-cap)] focus-visible:outline-2 focus-visible:outline-[var(--ring)] sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-14 sm:w-[340px] sm:rounded-[var(--radius-lg)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="judul-panduan" className="text-[17px] font-bold">{t.judul}</h2>
              <p className="num text-[13px] text-muted">{t.progres.replace("{n}", String(selesai.size)).replace("{m}", String(t.langkah.length))}</p>
            </div>
            <button type="button" onClick={tutup} aria-label={t.tutup} className="grid size-11 place-items-center rounded-lg hover:bg-sunken">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <p className="mt-2 text-[13px] text-muted">{t.ket}</p>
          <ol className="mt-4 grid gap-3">
            {t.langkah.map((l, i) => {
              const ok = selesai.has(String(i));
              return (
                <li key={l.teks} className="grid grid-cols-[auto_1fr] gap-2">
                  {/* Target 44 px; cincin fokus pada label karena kotak centang tersembunyi; selesai = cokelat aksen + putih (kontras 5,5:1). */}
                  <label className="grid size-11 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--ring)]">
                    <input type="checkbox" className="sr-only" checked={ok} onChange={(e) => tandai(i, e.target.checked)} aria-label={t.tandai.replace("{n}", String(i + 1))} />
                    <span className={`grid size-7 place-items-center rounded-full border text-[13px] font-bold ${ok ? "border-accent-fg bg-accent-fg text-white" : "border-line-strong"}`}>
                      {ok ? <Check className="size-4" aria-hidden /> : i + 1}
                    </span>
                  </label>
                  <div className="grid gap-1 pt-2.5">
                    <p className={`text-[14px] leading-5 ${ok ? "text-muted line-through" : ""}`}>{l.teks}</p>
                    {l.href && (
                      <Link href={l.href} onClick={() => setBuka(false)} className="w-fit text-[13px] font-semibold text-primary hover:underline">
                        {l.tautan}
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
        </>
      )}
    </>
  );
}
