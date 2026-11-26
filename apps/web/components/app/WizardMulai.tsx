"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleCheck } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { HalamanTunggal } from "./HalamanTunggal";

const t = id.app.mulai;
type Sektor = "konveksi" | "percetakan";

// S-20 (FR-WS-01..03). shortcut: hasil wizard belum disimpan; membuat workspace + template berversi setelah API siap.
export function WizardMulai() {
  const [langkah, setLangkah] = useState(1);
  const [nama, setNama] = useState("");
  const [zona, setZona] = useState("Asia/Jakarta");
  const [sektor, setSektor] = useState<Sektor>("konveksi");
  const [kap, setKap] = useState<number[]>([300, 140, 300]);
  const [hari, setHari] = useState([true, true, true, true, true, true, false]);
  const [galat, setGalat] = useState("");
  const judul = useRef<HTMLHeadingElement>(null);
  const tahap = sektor === "konveksi" ? t.tahapKonveksi : t.tahapPercetakan;

  const ke = (n: number) => {
    if (langkah === 1 && n > 1 && !nama.trim()) return setGalat(t.galatNama);
    setGalat("");
    setLangkah(n);
    requestAnimationFrame(() => judul.current?.focus());
  };

  const judulLangkah = [t.l1, t.l2, t.l3][langkah - 1];

  return (
    <HalamanTunggal judul={t.judul} sub={id.app.strip.mode}>
      {langkah <= 3 && (
        <p className="num text-[13px] text-muted">{t.langkah.replace("{n}", String(langkah))}</p>
      )}
      {langkah <= 3 ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            ke(langkah + 1);
          }}
          className="grid gap-5 rounded-[var(--radius-lg)] border border-line bg-surface p-5"
        >
          <h1 ref={judul} tabIndex={-1} className="text-[20px] font-bold outline-none">{judulLangkah}</h1>

          {langkah === 1 && (
            <>
              <Bidang label={t.nama} htmlFor="w-nama" galat={galat}>
                <input id="w-nama" value={nama} onChange={(e) => setNama(e.target.value)} placeholder={t.namaContoh} className={isian} aria-invalid={!!galat} aria-describedby={galat ? "w-nama-galat" : undefined} />
              </Bidang>
              <Bidang label={t.zona} htmlFor="w-zona">
                <select id="w-zona" value={zona} onChange={(e) => setZona(e.target.value)} className={isian}>
                  <option value="Asia/Jakarta">{t.wib}</option>
                  <option value="Asia/Makassar">{t.wita}</option>
                  <option value="Asia/Jayapura">{t.wit}</option>
                </select>
              </Bidang>
            </>
          )}

          {langkah === 2 && (
            <fieldset className="grid gap-2.5">
              <legend className="sr-only">{t.l2}</legend>
              {(["konveksi", "percetakan"] as const).map((s) => (
                <label key={s} className="grid cursor-pointer grid-cols-[auto_1fr] items-start gap-x-3 rounded-[var(--radius-md)] border border-input p-4 has-[:checked]:border-2 has-[:checked]:border-primary has-[:checked]:p-[15px]">
                  <input
                    type="radio"
                    name="sektor"
                    checked={sektor === s}
                    onChange={() => {
                      setSektor(s);
                      setKap(s === "konveksi" ? [300, 140, 300] : [2000, 2000, 1500]);
                    }}
                    className="mt-1 size-5 accent-[var(--primary)]"
                  />
                  <span className="font-semibold">{s === "konveksi" ? t.konveksi : t.percetakan}</span>
                  <span className="col-start-2 text-[13px] text-muted">{s === "konveksi" ? t.konveksiKet : t.percetakanKet}</span>
                </label>
              ))}
            </fieldset>
          )}

          {langkah === 3 && (
            <>
              <p className="-mt-2 text-[14px] text-muted">{t.l3Ket}</p>
              {tahap.map((nm, i) => (
                <Bidang key={nm} label={nm}>
                  <IsianAngka nilai={kap[i]} ubah={(n) => setKap(kap.map((v, j) => (j === i ? n : v)))} label={nm} satuan="/hari" langkah={10} max={99990} />
                </Bidang>
              ))}
              <fieldset className="grid gap-2">
                <legend className="text-[15px] font-semibold">{t.hariKerja}</legend>
                <div className="flex flex-wrap gap-2">
                  {t.hariSingkat.map((h, i) => (
                    <button
                      key={h}
                      type="button"
                      aria-pressed={hari[i]}
                      onClick={() => setHari(hari.map((v, j) => (j === i ? !v : v)))}
                      className={`h-11 min-w-12 rounded-[var(--radius-sm)] border px-3 text-[14px] font-semibold ${hari[i] ? "border-2 border-primary bg-tint text-tint-fg" : "border-input bg-surface text-muted"}`}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </fieldset>
            </>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="submit" className={`${tombolUtama} flex-1`}>
              {langkah === 3 ? t.selesai : t.lanjut}
              <ArrowRight className="size-4" aria-hidden />
            </button>
            {langkah > 1 && (
              <button type="button" onClick={() => ke(langkah - 1)} className={tombolGaris}>
                <ArrowLeft className="size-4" aria-hidden />
                {t.kembali}
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="anim-ganti grid justify-items-center gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-8 text-center">
          <CircleCheck className="size-12 text-aman-icon" aria-hidden />
          <h1 ref={judul} tabIndex={-1} className="text-[20px] font-bold outline-none">{t.siapJudul.replace("{nama}", nama.trim())}</h1>
          <p className="text-[15px] text-muted">{t.siapIsi}</p>
          <Link href="/beranda" className={`${tombolUtama} mt-2`}>{t.keBeranda}</Link>
        </div>
      )}
    </HalamanTunggal>
  );
}
