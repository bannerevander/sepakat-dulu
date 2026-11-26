"use client";

import { useState } from "react";
import { BadgeCheck, CopyCheck } from "lucide-react";
import id from "@/i18n/id.json";
import { Lencana } from "@/components/ui/Lencana";
import { Kabar, Kartu, KepalaHalaman, Segmen, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { useDemo } from "@/lib/demo/state";
import { formatTanggal } from "@/lib/format";

const t = id.app.kapasitas;
type Kunci = "potong" | "jahit" | "qc";
interface Sel { nilai: number; sah: boolean }

const TAHAP = [
  ["potong", "Potong"],
  ["jahit", "Jahit"],
  ["qc", "QC"],
] as const;

// 14 hari mulai Senin 30 Nov 2026 [Data simulasi]. Sabtu–Minggu libur.
const HARI = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 10, 30 + i)).toISOString().slice(0, 10));
const libur = (i: number) => i % 7 >= 5;
const JAHIT_M1 = [120, 140, 140, 120, 160];

function awal(k: Kunci): Sel[] {
  return HARI.map((_, i) => {
    if (libur(i)) return { nilai: 0, sah: true };
    const mingguPertama = i < 7;
    const nilai = k === "jahit" ? (mingguPertama ? JAHIT_M1[i] : 140) : 300;
    return { nilai, sah: mingguPertama };
  });
}

export function Kapasitas() {
  const demo = useDemo();
  const kepala = demo.peran === "kepala";
  const [tahap, setTahap] = useState<Kunci>("jahit");
  const [data, setData] = useState<Record<Kunci, Sel[]>>(() => ({ potong: awal("potong"), jahit: awal("jahit"), qc: awal("qc") }));
  const [ulang, setUlang] = useState<Set<number>>(new Set());
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [kabar, setKabar] = useState("");

  const sel = data[tahap];
  const nama = TAHAP.find(([k]) => k === tahap)![1];
  const perkiraan = sel.filter((s, i) => !libur(i) && !s.sah).length;

  const ubah = (i: number, nilai: number) => {
    const n = Math.max(0, Math.round(nilai) || 0);
    if (sel[i].sah) setUlang((u) => new Set(u).add(i));
    setData({ ...data, [tahap]: sel.map((s, j) => (j === i ? { nilai: n, sah: false } : s)) });
  };
  const samakan = () => {
    const acuan = sel[0].nilai;
    setData({ ...data, [tahap]: sel.map((s, i) => (libur(i) || s.nilai === acuan ? s : { nilai: acuan, sah: false })) });
  };
  const sahkan = () => {
    setData({ ...data, [tahap]: sel.map((s) => ({ ...s, sah: true })) });
    setUlang(new Set());
    setKonfirmasi(false);
    setKabar(t.disahkan.replace("{n}", String(perkiraan)));
  };

  return (
    <div className="mx-auto grid max-w-[1080px] gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmen
          label={t.tahap}
          pilihan={TAHAP}
          nilai={tahap}
          ubah={(k) => {
            setTahap(k);
            setUlang(new Set());
            setKonfirmasi(false);
          }}
        />
        <button type="button" onClick={samakan} className={`${tombolGaris} h-11 text-[14px]`} title={t.samakanKet}>
          <CopyCheck className="size-4" aria-hidden />
          {t.samakan}
        </button>
      </div>

      {[0, 7].map((m) => (
        <Kartu key={m} rapat>
          <h2 className="num border-b border-line px-5 py-3 text-[15px] font-bold">
            {t.minggu.replace("{a}", formatTanggal(HARI[m], true)).replace("{b}", formatTanggal(HARI[m + 6], true))}
          </h2>
          <ul className="grid lg:grid-cols-7">
            {HARI.slice(m, m + 7).map((h, j) => {
              const i = m + j;
              const s = sel[i];
              return (
                <li key={h} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-line px-4 py-3 sm:gap-3 sm:px-5 first:border-t-0 lg:grid-cols-1 lg:content-start lg:gap-2 lg:border-l lg:border-t-0 lg:px-3 lg:first:border-l-0 ${libur(i) ? "bg-sunken" : ""}`}>
                  <span className="num text-[14px] font-semibold">{formatTanggal(h, true)}</span>
                  {libur(i) ? (
                    <span className="text-right text-[14px] text-muted lg:text-left">{t.libur} · 0</span>
                  ) : (
                    <>
                      <label className="row-span-2 flex items-center gap-1.5 lg:row-span-1">
                        <span className="sr-only">{t.angkaUntuk.replace("{t}", nama).replace("{h}", formatTanggal(h))}</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={s.nilai}
                          onChange={(e) => ubah(i, Number(e.target.value))}
                          className={`num h-11 w-20 rounded-[var(--radius-sm)] border bg-surface px-2 text-center text-[16px] font-bold outline-none focus-visible:border-primary ${s.sah ? "border-input" : "border-dashed border-[var(--netral-400)]"}`}
                        />
                      </label>
                      {s.sah ? (
                        <span className="inline-flex w-fit items-center gap-1 text-[13px] font-semibold text-aman">
                          <BadgeCheck className="size-4 text-aman-icon" aria-hidden />
                          {id.app.pengaturan.statusSah}
                        </span>
                      ) : (
                        <Lencana status="perkiraan" className="w-fit" />
                      )}
                      {ulang.has(i) && !s.sah && <span className="col-span-2 text-[12px] font-semibold text-rawan lg:col-span-1">{t.perluSahUlang}</span>}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </Kartu>
      ))}
      <p className="-mt-3 text-[13px] text-muted">{t.satuan} · {id.app.umum.demoTidakTersimpan}</p>

      <Kartu className="grid gap-3 lg:max-w-[520px]">
        {perkiraan === 0 ? (
          <p className="flex items-center gap-2 text-[15px] font-semibold text-aman">
            <BadgeCheck className="size-5 text-aman-icon" aria-hidden />
            {t.semuaSah}
          </p>
        ) : konfirmasi ? (
          <div className="anim-ganti grid gap-3">
            <p className="text-[17px] font-bold">{t.konfirmJudul.replace("{t}", nama)}</p>
            <p className="text-[14px]">{t.konfirmIsi.replace("{n}", String(perkiraan))}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={sahkan} className={tombolUtama}>
                <BadgeCheck className="size-5" aria-hidden />
                {t.konfirmTombol.replace("{n}", String(perkiraan))}
              </button>
              <button type="button" onClick={() => setKonfirmasi(false)} className={tombolGaris}>{id.app.umum.batal}</button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" disabled={!kepala} onClick={() => setKonfirmasi(true)} className={tombolUtama}>
              <BadgeCheck className="size-5" aria-hidden />
              {t.sahkan.replace("{n}", String(perkiraan))}
            </button>
            {!kepala && <p className="text-[13px] text-muted">{id.app.umum.hanyaKepala}</p>}
          </>
        )}
        <Kabar teks={kabar} />
      </Kartu>
    </div>
  );
}
