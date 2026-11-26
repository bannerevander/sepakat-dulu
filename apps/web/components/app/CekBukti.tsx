"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { ChevronDown, CircleCheck, CircleDashed, Hourglass, Info, OctagonX, ShieldCheck } from "lucide-react";
import id from "@/i18n/id.json";
import { formatAngka, formatTanggal } from "@/lib/format";
import type { GalatPenawaran, HasilVerifikasiBukti, SlotTenggat } from "@/server/kontrak";

const t = id.app.cek;
const slot = (s: SlotTenggat) => `${formatTanggal(s.tanggal, true)} ${s.batas === "sebelum_produksi" ? id.app.pembeli.pagi : id.app.pembeli.sore}`;

// S-13 (FR-PROOF-03): pemeriksaan publik tanpa login; server menghitung ulang hash, tanda tangan, dan rantai.
export function CekBukti({ hash }: { hash: string }) {
  const [v, setV] = useState<HasilVerifikasiBukti | null>(null);
  const [galat, setGalat] = useState<"" | "tidak" | "gagal">("");
  const [getar, setGetar] = useState(0);
  const [sibuk, setSibuk] = useState(false);
  const [bisaUbah, setBisaUbah] = useState(true);

  const periksa = useCallback(async () => {
    const r = await fetch(`/api/bukti/${hash}/verifikasi`, { cache: "no-store" });
    const j = (await r.json().catch(() => ({}))) as HasilVerifikasiBukti & GalatPenawaran;
    if (!r.ok) throw new Error(j.kode === "BUKTI_TIDAK_DITEMUKAN" ? "tidak" : "gagal");
    return j;
  }, [hash]);

  useEffect(() => {
    periksa().then(setV).catch((e: Error) => setGalat(e.message === "tidak" ? "tidak" : "gagal"));
  }, [periksa]);

  // FR-PROOF-04: hanya berhasil untuk pemilik sesi demo yang membuat bukti ini.
  const ubah = async (jalur: "ubah-diam-diam" | "pulihkan") => {
    setSibuk(true);
    try {
      const r = await fetch(`/api/demo/${jalur}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hash }) });
      if (!r.ok) return setBisaUbah(false);
      const baru = await periksa();
      setV(baru);
      if (baru.status === "berubah" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) setGetar((g) => g + 1);
    } catch {
      setGalat("gagal");
    } finally {
      setSibuk(false);
    }
  };

  const utuh = v?.status === "utuh";
  const cek = v
    ? [
        { ok: v.hashCocok, teks: v.hashCocok ? t.c1 : t.c1Gagal },
        { ok: v.tandaPemasokSah, teks: v.tandaPemasokSah ? t.c2 : t.c2Gagal },
        { ok: v.rantaiUtuh, teks: v.rantaiUtuh ? t.c3 : t.c3Gagal },
      ]
    : [];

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
        {galat ? (
          <p role="alert" className="flex gap-2 rounded-[var(--radius-lg)] border border-line bg-sunken p-5 text-[15px]">
            <CircleDashed className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
            {galat === "tidak" ? t.tidakDitemukan : t.gagal}
          </p>
        ) : (
          <div key={getar} className={`${getar ? "getar" : ""} overflow-hidden rounded-[var(--radius-lg)] border-[1.5px] bg-surface shadow-[var(--shadow-cap)] ${v && !utuh ? "border-kurang-icon" : "border-primary"}`}>
            <div role="status" aria-live="polite" className={`flex items-center gap-3 border-b px-4 py-3.5 ${!v ? "border-line bg-sunken text-muted" : utuh ? "border-aman-line bg-aman-bg text-aman" : "border-kurang-line bg-kurang-bg text-kurang"}`}>
              {!v ? <Hourglass className="size-7" aria-hidden /> : utuh ? <ShieldCheck className="size-7 text-aman-icon" aria-hidden /> : <OctagonX className="size-7 text-kurang-icon" aria-hidden />}
              <div>
                <p className="text-[17px] font-bold leading-6">{!v ? t.memeriksa : utuh ? t.utuh : t.berubah}</p>
                {v && <p className="text-[13px]">{utuh ? t.utuhSub : t.berubahSub}</p>}
              </div>
            </div>
            {v && (
              <div className="num grid gap-3 px-4 py-4 text-[14px]">
                <div className="flex justify-between gap-3"><span className="text-muted">{t.usaha}</span><b className="text-right">{v.ringkasan.namaUsaha}</b></div>
                <div>
                  <p className="mb-1.5 text-[13px] text-muted">{t.jadwal}</p>
                  {v.ringkasan.tenggat.map((x) => (
                    <div key={x.tanggal + x.batas} className="flex justify-between gap-3">
                      <span className="text-muted">{slot(x)}</span>
                      <b className="text-[18px]">{formatAngka(x.jumlah)} {v.ringkasan.satuan}</b>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-3"><span className="text-muted">{t.sidik}</span><span className="rounded bg-sunken px-2 py-0.5 font-mono font-semibold tracking-wider">{v.sidikJari8}</span></div>
                {v.ringkasan.diterbitkanPada && <p className="text-[12px] text-muted">{t.diterbitkan.replace("{t}", formatTanggal(v.ringkasan.diterbitkanPada.slice(0, 10)))}</p>}
                <ul className="grid gap-2">
                  {cek.map((c) => (
                    <li key={c.teks} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${c.ok ? "border-line" : "border-kurang-line bg-kurang-bg text-kurang"}`}>
                      {c.ok ? <CircleCheck className="size-5 text-aman-icon" aria-hidden /> : <OctagonX className="size-5 text-kurang-icon" aria-hidden />}
                      {c.teks}
                    </li>
                  ))}
                  <li className="flex items-center gap-2.5 rounded-xl border border-dashed border-line px-3 py-2.5 text-muted">
                    <CircleDashed className="size-5" aria-hidden />
                    {t.c4}
                  </li>
                </ul>
              </div>
            )}
          </div>
        )}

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
        {v?.demo && bisaUbah && (
          <div className="rounded-xl border border-dashed border-jingga-200 bg-accent-tint p-3">
            <p className="text-[12px] font-semibold text-accent-fg">{id.app.strip.mode}</p>
            <p className="mt-1 text-[13px] text-muted">{t.demoKet}</p>
            <button
              type="button"
              aria-disabled={sibuk}
              onClick={() => ubah(utuh ? "ubah-diam-diam" : "pulihkan")}
              className="mt-2 inline-flex h-11 items-center rounded-xl border border-line-strong bg-surface px-4 text-[14px] font-semibold hover:bg-background"
            >
              {utuh ? t.ubah : t.pulihkan}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
