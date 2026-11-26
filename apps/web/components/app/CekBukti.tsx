"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, CircleCheck, Hourglass, Info, OctagonX, ShieldCheck } from "lucide-react";
import id from "@/i18n/id.json";
import { HASH_DEMO } from "@/lib/demo/data";
import { ubahDemo, useDemo } from "@/lib/demo/state";

const t = id.app.cek;
const tp = id.app.pesanan;
type Hasil = "memeriksa" | "utuh" | "berubah";

export function CekBukti() {
  const demo = useDemo();
  const [hasil, setHasil] = useState<Hasil>("memeriksa");
  const [baris, setBaris] = useState(0);
  const [getar, setGetar] = useState(0);
  const timer = useRef<number[]>([]);
  const kamis = demo.pilihan?.kamis ?? 360;
  const jumat = demo.pilihan?.jumat ?? 140;

  // Urutan pemeriksaan G6: tiap baris tercentang mengikuti hasilnya sendiri, lalu kepala kartu mengunci.
  useEffect(() => {
    timer.current.forEach(clearTimeout);
    timer.current = [];
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const jeda = rm ? 0 : 90;
    const mulai = window.setTimeout(() => {
      setHasil("memeriksa");
      setBaris(0);
    }, 0);
    timer.current.push(mulai);
    [1, 2, 3].forEach((n) => timer.current.push(window.setTimeout(() => setBaris(n), 120 + (n - 1) * jeda)));
    timer.current.push(
      window.setTimeout(() => {
        setHasil(demo.diubah ? "berubah" : "utuh");
        if (demo.diubah && !rm) setGetar((g) => g + 1);
      }, 120 + 3 * jeda + 60),
    );
    return () => timer.current.forEach(clearTimeout);
  }, [demo.diubah]);

  const cek = [
    { ok: !demo.diubah, teks: demo.diubah ? t.c1Gagal : t.c1 },
    { ok: true, teks: t.c2 },
    { ok: true, teks: t.c3 },
  ];

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[520px] items-center gap-3 px-4 py-3">
          <Image src="/brand/logo.png" alt="" width={36} height={36} className="size-9" priority />
          <div>
            <h1 className="text-[16px] font-bold leading-5">{t.judul}</h1>
            <p className="text-[12px] text-muted">{t.sub}</p>
          </div>
        </div>
      </header>
      <main id="isi" className="mx-auto grid max-w-[520px] gap-4 px-4 py-6">
        <div
          key={getar}
          className={`${getar ? "getar" : ""} overflow-hidden rounded-[var(--radius-lg)] border-[1.5px] bg-surface shadow-[var(--shadow-cap)] ${hasil === "berubah" ? "border-kurang-icon" : "border-primary"}`}
        >
          <div
            role="status"
            aria-live="polite"
            className={`flex items-center gap-3 border-b px-4 py-3.5 ${
              hasil === "utuh" ? "border-aman-line bg-aman-bg text-aman" : hasil === "berubah" ? "border-kurang-line bg-kurang-bg text-kurang" : "border-line bg-sunken text-muted"
            }`}
          >
            {hasil === "utuh" ? <ShieldCheck className="size-7 text-aman-icon" aria-hidden /> : hasil === "berubah" ? <OctagonX className="size-7 text-kurang-icon" aria-hidden /> : <Hourglass className="size-7" aria-hidden />}
            <div>
              <p className="text-[17px] font-bold leading-6">{hasil === "utuh" ? t.utuh : hasil === "berubah" ? t.berubah : t.memeriksa}</p>
              {hasil !== "memeriksa" && <p className="text-[13px]">{hasil === "utuh" ? t.utuhSub : t.berubahSub}</p>}
            </div>
          </div>
          <div className="num grid gap-3 px-4 py-4 text-[14px]">
            <div className="flex justify-between gap-3"><span className="text-muted">{t.usaha}</span><b>{id.app.usaha}</b></div>
            <div>
              <p className="mb-1.5 text-[13px] text-muted">{t.jadwal}</p>
              <div className="flex justify-between"><span className="text-muted">{tp.kamis} {id.app.pembeli.wib}</span><b className="text-[18px]">{kamis} {id.umum.tas}</b></div>
              <div className="flex justify-between"><span className="text-muted">{tp.jumat} {id.app.pembeli.wib}</span><b className="text-[18px]">{jumat} {id.umum.tas}</b></div>
            </div>
            <div className="flex items-center justify-between"><span className="text-muted">{t.sidik}</span><span className="rounded bg-sunken px-2 py-0.5 font-mono font-semibold tracking-wider">{HASH_DEMO.toUpperCase()}</span></div>
            <ul className="grid gap-2">
              {cek.map((c, i) => (
                <li
                  key={c.teks}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-opacity duration-150 ${baris > i ? "opacity-100" : "opacity-30"} ${
                    baris > i && !c.ok ? "border-kurang-line bg-kurang-bg text-kurang" : "border-line"
                  }`}
                >
                  {baris > i && !c.ok ? <OctagonX className="size-5 text-kurang-icon" aria-hidden /> : <CircleCheck className={`size-5 ${baris > i ? "text-aman-icon" : "text-muted"}`} aria-hidden />}
                  {c.teks}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="flex gap-2 text-[13px] text-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t.batas}
        </p>
        <details className="group rounded-xl border border-line bg-surface">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[14px] font-semibold text-primary">
            {t.teknis}
            <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <p className="border-t border-line px-4 py-3 text-[13px] text-muted">{t.teknisIsi}</p>
        </details>
        <div className="rounded-xl border border-dashed border-jingga-200 bg-accent-tint p-3">
          <p className="text-[12px] font-semibold text-accent-fg">{id.app.strip.mode}</p>
          <button
            type="button"
            onClick={() => ubahDemo({ diubah: !demo.diubah })}
            className="mt-2 inline-flex h-11 items-center rounded-xl border border-line-strong bg-surface px-4 text-[14px] font-semibold hover:bg-background"
          >
            {demo.diubah ? t.pulihkan : t.ubah}
          </button>
        </div>
      </main>
    </div>
  );
}
