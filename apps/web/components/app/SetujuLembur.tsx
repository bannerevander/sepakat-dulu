"use client";

import { useEffect, useState } from "react";
import { CircleCheck, Info } from "lucide-react";
import id from "@/i18n/id.json";
import { tombolGaris } from "@/components/ui/dasar";
import { formatTanggal } from "@/lib/format";
import type { BarisLembur } from "@/server/pembeli/lembur";
import { HalamanTunggal, TautanTidakBerlaku } from "./HalamanTunggal";

const t = id.app.setuju;
type Data = { namaUsaha: string; lembur: BarisLembur[]; jawaban: "ya" | "tidak" | null };

// S-19 (FR-GATE-03 P1): dua tombol setara tanpa pilihan bawaan; jawaban disimpan per perangkat sebagai jumlah, tanpa nama (H-08).
export function SetujuLembur({ token }: { token: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [galat, setGalat] = useState<"" | "tidak" | "gagal">("");
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    fetch(`/api/setuju/${token}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.kode === "TAUTAN_TIDAK_BERLAKU" ? "tidak" : "gagal");
        setD(j as Data);
      })
      .catch((e: Error) => setGalat(e.message === "tidak" ? "tidak" : "gagal"));
  }, [token]);

  const jawab = async (k: "ya" | "tidak" | null) => {
    if (!d) return;
    if (!k) return setD({ ...d, jawaban: null });
    setSibuk(true);
    const r = await fetch(`/api/setuju/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ setuju: k === "ya" }) }).catch(() => null);
    setSibuk(false);
    // Tautan dibuat ulang / rencana lembur berubah / sudah dikunci → tautan tidak berlaku lagi (R03-13).
    const kode = r && !r.ok ? ((await r.json().catch(() => null)) as { kode?: string } | null)?.kode : null;
    if (r?.ok) {
      setGalat("");
      setD({ ...d, jawaban: k });
    } else setGalat(kode === "TAUTAN_TIDAK_BERLAKU" ? "tidak" : "gagal");
  };

  if (galat === "tidak") return <TautanTidakBerlaku />;
  const totalJam = d?.lembur.reduce((s, l) => s + l.jam, 0) ?? 0;

  return (
    <HalamanTunggal judul={t.judul} sub={d?.namaUsaha}>
      {!d ? (
        <p role="status" className="text-[15px] text-muted">{galat ? t.gagal : id.app.akun.memuat}</p>
      ) : (
        <>
          <h1 className="text-[20px] font-bold leading-7">{t.untuk.replace("{usaha}", d.namaUsaha)}</h1>
          {d.lembur.length ? (
            <ul className="grid gap-2 rounded-[var(--radius-lg)] border border-line bg-surface p-4 text-[15px]">
              {d.lembur.map((l) => (
                <li key={l.tahap + l.tanggal} className="flex justify-between gap-3">
                  <span><b>{l.tahap}</b> · {formatTanggal(l.tanggal)}</span>
                  <span className="num font-bold">{t.jamIsi.replace("{n}", String(l.jam))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-[var(--radius-lg)] border border-line bg-surface p-4 text-[15px]">{t.kosong}</p>
          )}
          <p className="text-[14px]">{t.upah}</p>
          <p className="flex gap-2 text-[13px] text-muted">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t.anonim}
          </p>
          {galat === "gagal" && <p role="alert" className="text-[14px] font-semibold text-kurang">{t.gagal}</p>}
          {d.jawaban && d.lembur.length > 0 ? (
            <div role="status" className="anim-ganti grid gap-3 rounded-[var(--radius-lg)] border border-aman-line bg-aman-bg p-5 text-aman">
              <p className="flex items-center gap-2 text-[17px] font-bold">
                <CircleCheck className="size-6 text-aman-icon" aria-hidden />
                {t.terimaKasih}
              </p>
              <p className="text-[14px] text-foreground">{d.jawaban === "ya" ? t.jawabYa.replace("{n}", String(totalJam)) : t.jawabTidak}</p>
              <button type="button" onClick={() => jawab(null)} className={`${tombolGaris} h-11 w-fit text-[14px]`}>{t.ubah}</button>
            </div>
          ) : (
            d.lembur.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {(["ya", "tidak"] as const).map((k) => (
                  <button key={k} type="button" aria-disabled={sibuk} onClick={() => !sibuk && jawab(k)} className={`${tombolGaris} h-14 text-[16px]`}>
                    {k === "ya" ? t.ya : t.tidak}
                  </button>
                ))}
              </div>
            )
          )}
        </>
      )}
    </HalamanTunggal>
  );
}
