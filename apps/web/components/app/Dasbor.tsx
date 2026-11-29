"use client";

import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import id from "@/i18n/id.json";
import { Kartu, KepalaHalaman, Segmen } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { apiPemasok } from "@/lib/api";
import { formatAngka, formatTanggal } from "@/lib/format";
import type { HasilDasbor } from "@/server/kontrak-pemasok";

const t = id.app.dasbor;
type Rentang = "7" | "30";
type KunciMetrik = keyof typeof t.metrik;

const persen = (r: { pembilang: number; penyebut: number } | null): [string, string] | null =>
  r && r.penyebut > 0 ? [`${Math.round((r.pembilang / r.penyebut) * 100)}%`, `${formatAngka(r.pembilang)}/${formatAngka(r.penyebut)}`] : null;

// FR-DASH-01: penyebut nol tampil "Belum ada …", bukan 0% atau 100% (design.md §9.13).
function nilai(d: HasilDasbor, r: Rentang): Record<KunciMetrik, [string, string] | null> {
  // Batas kebijakan per minggu; rentang 30 hari dibandingkan dengan 4 minggu.
  const minggu = r === "30" ? 4 : 1;
  const jam = d.lembur ? Math.round((d.lembur.menitPengecualian + d.lembur.menitRealisasi) / 60) : null;
  return {
    ditepati: persen(d.ditepati),
    ditahan: [formatAngka(d.ditahan), ""],
    lembur: d.lembur && jam !== null ? [formatAngka(jam), `/${formatAngka(Math.round((d.lembur.batasMenitMingguan * minggu) / 60))} ${id.app.kotak.jam}`] : null,
    mitra: d.unitMitra > 0 ? [formatAngka(d.unitMitra), ""] : null,
    lain: persen(d.pesananLainAman),
  };
}

function Ubin({ k, isi }: { k: KunciMetrik; isi: [string, string] | null }) {
  const m = t.metrik[k];
  return (
    <div className="grid content-start gap-2 rounded-[var(--radius-md)] border border-line bg-surface p-4">
      {isi ? (
        <p className="num font-display text-[32px] leading-none tracking-[-0.02em] text-navy">
          {isi[0]}
          {isi[1] && <span className="ml-1 font-sans text-[13px] font-medium tracking-normal text-muted">{isi[1]}</span>}
        </p>
      ) : (
        <p className="text-[14px] font-semibold text-muted">{m.kosong}</p>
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
  const [r, setR] = useState<Rentang>("30");
  const [data, setData] = useState<Partial<Record<Rentang, HasilDasbor>>>({});
  const [gagal, setGagal] = useState(false);

  useEffect(() => {
    if (data[r]) return;
    apiPemasok<HasilDasbor>(`/api/dasbor?rentang=${r}`).then((d) => setData((x) => ({ ...x, [r]: d }))).catch(() => setGagal(true));
  }, [r, data]);

  const d = data[r];
  return (
    <div className="grid gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />
      <div className="flex flex-wrap items-center gap-3">
        <Segmen label={t.rentang} pilihan={[["7", t.r7], ["30", t.r30]] as const} nilai={r} ubah={setR} />
        {d && <span className="num text-[14px] text-muted">{formatTanggal(d.dari, true)} – {formatTanggal(d.sampai, true)}</span>}
        <span className="ml-auto rounded-md border border-jingga-200 bg-accent-tint px-2 text-[12px] font-semibold leading-5 text-accent-fg">
          {id.app.kotak.proksi}
        </span>
      </div>

      {!d ? (
        <p role={gagal ? "alert" : "status"} className="flex items-center gap-2 text-[15px] text-muted">
          {!gagal && <Detak ukuran={20} berputar />}
          {gagal ? id.app.pesanan.gagal : id.app.pesanan.memuat}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-live="polite">
            {(Object.keys(t.metrik) as KunciMetrik[]).map((k) => <Ubin key={k} k={k} isi={nilai(d, r)[k]} />)}
          </div>
          <Kartu className="grid gap-4">
            <div>
              <h2 className="text-[17px] font-bold">{t.akurasiJudul}</h2>
              <p className="text-[13px] text-muted">{t.akurasiKet}</p>
            </div>
            <ul className="num grid gap-3">
              {d.akurasi.map((a) => (
                <li key={a.idTahap} className="grid grid-cols-[88px_1fr_56px] items-center gap-3 text-[14px]">
                  <span className="font-semibold">{a.nama}</span>
                  <span className="relative h-3.5 rounded-full bg-sunken" aria-hidden>
                    {a.nilai !== null && <span className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(100, a.nilai * 100))}%` }} />}
                  </span>
                  <b className="text-right">{a.nilai === null ? "–" : `${Math.round(a.nilai * 100)}%`}</b>
                </li>
              ))}
            </ul>
          </Kartu>
        </>
      )}
    </div>
  );
}
