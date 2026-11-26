"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  ChevronDown,
  CircleCheck,
  CloudLightning,
  Copy,
  ExternalLink,
  Lock,
  ReceiptText,
  Share2,
  ShieldCheck,
  TriangleExclamationPoint,
  X,
} from "lucide-react";
import id from "@/i18n/id.json";
import { Lencana } from "@/components/ui/Lencana";
import { Detak } from "./Detak";
import { IkonWhatsApp } from "@/components/ui/IkonWhatsApp";
import { HASH_DEMO } from "@/lib/demo/data";
import { ubahDemo, useDemo } from "@/lib/demo/state";
import { formatRupiah } from "@/lib/format";

const t = id.app.pesanan;
const tb = id.app.bagikan;
const OPSI = id.app.opsi;
// shortcut: angka hasil dari AT-01/AT-02 (K-DEMO); diganti keluaran packages/engine (ujiJanji, cariJalanAman).
const HARI = [
  { nama: "Selasa", nilai: 140 },
  { nama: "Rabu", nilai: 140 },
  { nama: "Kamis", nilai: 120 },
];

const kurangGerak = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function GabunganKartu({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-[var(--radius-lg)] border border-line bg-surface ${className}`}>{children}</section>;
}

export function DetailPesanan() {
  const demo = useDemo();
  const [hit, setHit] = useState(-1);
  const [menyusut, setMenyusut] = useState(false);
  const [lembar, setLembar] = useState(false);
  const [salin, setSalin] = useState("");
  const [mengunci, setMengunci] = useState(false);
  const [atestasi, setAtestasi] = useState([false, false]);
  const timer = useRef<number[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => () => timer.current.forEach(clearTimeout), []);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (lembar && !d.open) d.showModal();
    if (!lembar && d.open) d.close();
  }, [lembar]);
  // Next 16 menyimpan halaman lama tersembunyi (Activity); dialog modal yang tertinggal terbuka membuat seluruh dokumen inert.
  useEffect(() => () => dialog.current?.close(), []);

  const uji = () => {
    timer.current.forEach(clearTimeout);
    ubahDemo({ diuji: true });
    if (kurangGerak()) {
      setHit(0);
      setMenyusut(true);
      return;
    }
    // Putar ulang 3 skenario yang memang diuji mesin (G3); hasil sudah tampil di bingkai pertama.
    setMenyusut(false);
    HARI.forEach((_, i) => timer.current.push(window.setTimeout(() => setHit(i), i * 140)));
    timer.current.push(window.setTimeout(() => setMenyusut(true), 60));
    timer.current.push(window.setTimeout(() => setHit(0), 3 * 140 + 80));
  };

  const pesanWa = tb.pesan.replace("{url}", typeof window !== "undefined" ? `${window.location.origin}/b/demo` : "/b/demo");
  const salinPesan = async () => {
    try {
      await navigator.clipboard.writeText(pesanWa);
      setSalin(tb.disalin);
    } catch {
      setSalin("");
    }
  };

  const opsiPilihan = demo.pilihan;
  const perluKepala = opsiPilihan?.kode === "C";
  const bolehKunci = !perluKepala || (demo.peran === "kepala" && atestasi.every(Boolean));
  const kunci = () => {
    if (!bolehKunci || mengunci) return;
    setMengunci(true);
    // shortcut: transaksi konfirmasi §10.3 belum ada; jeda meniru jawaban server.
    timer.current.push(
      window.setTimeout(() => {
        ubahDemo({ terkunci: true });
        setMengunci(false);
      }, 900),
    );
  };

  // Bila halaman dibuka ulang setelah diuji, tampilkan keadaan akhir tanpa putar ulang.
  const susut = demo.diuji && (menyusut || hit === -1);
  const status = demo.terkunci ? "terkunci" : opsiPilihan ? "diterima" : demo.diuji ? "rapuh" : "belumDiuji";

  return (
    <div className="mx-auto grid max-w-[1080px] gap-5">
      <Link href="/beranda" className="inline-flex w-fit items-center gap-1.5 rounded-lg text-[14px] font-semibold text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        {t.kembali}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.7rem,3.6vw,2.4rem)] leading-[1.05] tracking-[-0.03em] text-navy">Panitia Pameran UMKM · 500 tas</h1>
          <p className="num mt-1 text-[15px] text-muted">{t.permintaan}: 400 Kamis + 100 Jumat (sore)</p>
        </div>
        <Lencana status={status} className="mt-1" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="grid gap-5">
          {/* Uji Hari Apes */}
          <GabunganKartu className="p-5">
            <p className="text-[14px] text-muted">{t.ujiKet}</p>
            <div className="num mt-4 grid grid-cols-3 gap-2">
              {HARI.map((h, i) => (
                <div
                  key={h.nama}
                  className={`relative rounded-xl border p-3 transition-colors duration-150 ${
                    hit === i ? "border-rawan-line bg-rawan-bg" : "border-line bg-background"
                  }`}
                >
                  <p className="text-[12px] font-semibold text-muted">{h.nama} · Jahit</p>
                  <p className="text-[22px] font-bold leading-7">{h.nilai}</p>
                  <p className={`text-[12px] font-bold text-rawan transition-opacity ${hit === i ? "opacity-100" : "opacity-0"}`}>−40</p>
                  <CloudLightning
                    aria-hidden
                    className={`absolute right-2.5 top-2.5 size-4 text-rawan-icon transition-[opacity,transform] duration-150 ${hit === i ? "opacity-100" : "-translate-y-1 opacity-0"}`}
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={uji}
              className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-base font-semibold text-primary-fg transition-colors hover:bg-primary-hover sm:w-auto"
            >
              <CloudLightning className="size-5" aria-hidden />
              {demo.diuji ? t.ujiLagi : t.uji}
            </button>

            {demo.diuji && (
              <div className="mt-5 grid gap-4" role="status" aria-live="polite">
                <div className="anim-ganti flex gap-3 rounded-xl border border-rawan-line bg-rawan-bg p-4 text-rawan">
                  <TriangleExclamationPoint className="mt-0.5 size-6 shrink-0 text-rawan-icon" aria-hidden />
                  <div>
                    <p className="text-[17px] font-bold">{t.hasilRawan}</p>
                    <p className="text-[14px]">{t.hasilRawanIsi}</p>
                  </div>
                </div>
                <div className="num grid grid-cols-3 gap-2">
                  {[
                    ["400", t.statLancar, ""],
                    ["360", t.statApes, "text-rawan"],
                    ["400", t.statButuh, ""],
                  ].map(([n, l, k]) => (
                    <div key={l}>
                      <p className={`font-display text-[30px] leading-none tracking-[-0.02em] ${k || "text-navy"}`}>{n}</p>
                      <p className="mt-1 text-[12px] leading-4 text-muted">{l}</p>
                    </div>
                  ))}
                </div>
                <div className="num grid gap-2.5 rounded-xl border border-line bg-background p-4" data-susut={susut}>
                  {[
                    [t.barLancar, "400", "bg-primary", 1],
                    [t.barApes, "360", "bg-rawan-icon", susut ? 0.9 : 1],
                  ].map(([label, n, warna, skala]) => (
                    <div key={label as string} className="grid grid-cols-[92px_1fr_40px] items-center gap-2 text-[13px]">
                      <span className="text-muted">{label}</span>
                      <span className="relative h-3.5 rounded-full bg-sunken">
                        <span
                          className={`absolute inset-0 origin-left rounded-full ${warna} transition-transform duration-300 ease-[var(--ease-out)]`}
                          style={{ transform: `scaleX(${skala})` }}
                        />
                        <span className="absolute -bottom-1.5 -top-1.5 right-0 border-l-2 border-dashed border-[var(--netral-700)]" />
                      </span>
                      <b className="text-right">{n}</b>
                    </div>
                  ))}
                  <p className={`text-right text-[12px] font-bold text-rawan transition-opacity duration-200 ${susut ? "opacity-100" : "opacity-0"}`}>
                    {t.kurang.replace("{n}", "40")}
                  </p>
                </div>
                <details className="group rounded-xl border border-line">
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[14px] font-semibold text-primary">
                    {t.rincian}
                    <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="border-t border-line px-4 py-3 text-[14px]">
                    <p>{t.rincianKalimat}</p>
                    <table className="num mt-3 w-full text-left text-[13px]">
                      <thead className="text-muted">
                        <tr>{t.kolom.map((k) => <th key={k} scope="col" className="pb-1.5 font-semibold">{k}</th>)}</tr>
                      </thead>
                      <tbody>
                        <tr className="border-t border-line"><td className="py-1.5">{t.kamisSore}</td><td>400</td><td>400</td><td className="text-rawan">360</td><td className="text-rawan">−40</td></tr>
                        <tr className="border-t border-line"><td className="py-1.5">{t.jumatSore}</td><td>500</td><td>520</td><td>500</td><td>0</td></tr>
                      </tbody>
                    </table>
                    <p className="mt-2 text-[12px] text-muted">{t.hariApes}</p>
                  </div>
                </details>
              </div>
            )}
          </GabunganKartu>

          {demo.diuji && (
            <GabunganKartu className="p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[17px] font-bold">{t.caraJudul}</h2>
                <span className="text-[13px] text-muted">{t.caraKet}</span>
              </div>
              <ul className="mt-3 grid gap-2.5">
                {OPSI.map((o, i) => (
                  <li
                    key={o.kode}
                    className={`anim-naik rounded-xl border p-3.5 ${opsiPilihan?.kode === o.kode ? "border-2 border-primary p-[13px]" : "border-line"}`}
                    style={{ animationDelay: `${120 + i * 45}ms` }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint text-[14px] font-extrabold text-tint-fg">{o.kode}</span>
                      <b className="text-[15px]">{o.judul}</b>
                      <Lencana status="aman" className="ml-auto" />
                    </div>
                    <dl className="num mt-2.5 grid gap-1 pl-11 text-[13px]">
                      <div className="flex gap-2"><dt className="w-[110px] shrink-0 text-muted">{t.tenggat}</dt><dd>{o.kamis} Kamis + {o.jumat} Jumat</dd></div>
                      <div className="flex gap-2"><dt className="w-[110px] shrink-0 text-muted">{t.berubah}</dt><dd>{o.berubah}</dd></div>
                      <div className="flex gap-2"><dt className="w-[110px] shrink-0 text-muted">{t.biaya}</dt><dd>{formatRupiah(o.biaya)}</dd></div>
                      <div className="flex gap-2"><dt className="w-[110px] shrink-0 text-muted">{t.yangBertindak}</dt><dd>{o.pelaku}</dd></div>
                    </dl>
                    {o.kode === "C" && <p className="mt-2 pl-11 text-[12px] font-semibold text-rawan">{t.lemburLabel}</p>}
                  </li>
                ))}
              </ul>
            </GabunganKartu>
          )}
        </div>

        <div className="grid gap-5 lg:sticky lg:top-16">
          <GabunganKartu className="p-5">
            <dl className="num grid gap-2.5 text-[14px]">
              <div className="flex justify-between gap-3"><dt className="text-muted">{t.minimum}</dt><dd className="font-semibold">{demo.minimum ?? 340} {t.tas}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">{t.syarat}</dt><dd className="text-right font-semibold">{t.syaratIsi}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">{t.tahap}</dt><dd className="font-semibold">{t.tahapIsi}</dd></div>
            </dl>
          </GabunganKartu>

          {!opsiPilihan && !demo.terkunci && (
            <GabunganKartu className="p-5">
              <p className="flex gap-2 rounded-lg bg-aman-bg px-3 py-2 text-[13px] text-aman">
                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-aman-icon" aria-hidden />
                {t.gerbangSah}
              </p>
              <button
                type="button"
                disabled={!demo.diuji}
                onClick={() => setLembar(true)}
                className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-base font-semibold text-primary-fg transition-colors hover:bg-primary-hover disabled:bg-sunken disabled:text-disabled"
              >
                <Share2 className="size-5" aria-hidden />
                {t.bagikan}
              </button>
              {!demo.diuji && <p className="mt-2 text-center text-[13px] text-muted">{t.ujiDulu}</p>}
              <Link href="/b/demo" className="mt-3 flex items-center justify-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
                {t.bukaPembeli}
                <ExternalLink className="size-3.5" aria-hidden />
              </Link>
            </GabunganKartu>
          )}

          {opsiPilihan && !demo.terkunci && (
            <GabunganKartu className="border-2 border-primary p-5">
              <p className="text-[16px] font-bold">{t.pilihanMasuk}</p>
              <p className="mt-1 text-[14px] text-muted">{t.pilihanMasukIsi.replace("{o}", opsiPilihan.kode === "U" ? t.usulanSendiri : opsiPilihan.kode)}</p>
              <dl className="num mt-3 grid gap-1.5 text-[14px]">
                <div className="flex justify-between"><dt className="text-muted">{t.kamis}</dt><dd className="font-bold">{opsiPilihan.kamis} {t.tas}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">{t.jumat}</dt><dd className="font-bold">{opsiPilihan.jumat} {t.tas}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">{t.ditahan}</dt><dd className="font-semibold">{t.ditahanIsi}</dd></div>
              </dl>
              {perluKepala && (
                <fieldset className="mt-4 grid gap-2 rounded-xl border border-rawan-line bg-rawan-bg p-3 text-[13px]">
                  <legend className="px-1 font-semibold text-rawan">{t.lemburLabel}</legend>
                  {t.atestasi.map((s, i) => (
                    <label key={s} className="flex min-h-11 items-center gap-2.5">
                      <input
                        type="checkbox"
                        disabled={demo.peran !== "kepala"}
                        checked={atestasi[i]}
                        onChange={(e) => setAtestasi((a) => a.map((v, j) => (j === i ? e.target.checked : v)))}
                        className="size-5 accent-[var(--primary)]"
                      />
                      {s}
                    </label>
                  ))}
                  <p className="text-[12px] text-muted">{t.atestasiCatatan}</p>
                  {demo.peran !== "kepala" && <p className="text-[12px] font-semibold text-rawan">{t.gantiPeran}</p>}
                </fieldset>
              )}
              <button
                type="button"
                onClick={kunci}
                disabled={!bolehKunci}
                aria-disabled={mengunci}
                className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-base font-semibold text-primary-fg transition-colors hover:bg-primary-hover disabled:bg-sunken disabled:text-disabled"
              >
                {mengunci ? <Detak ukuran={20} berputar /> : <Lock className="size-5" aria-hidden />}
                {mengunci ? t.mengunci : t.kunci}
              </button>
              <p className="mt-2 flex items-center justify-center gap-1.5 text-[13px] text-muted">
                <ShieldCheck className="size-4 text-aman-icon" aria-hidden />
                {t.pesananLainAman}
              </p>
            </GabunganKartu>
          )}

          {demo.terkunci && (
            <GabunganKartu className="grid justify-items-center gap-3 p-5 text-center" >
              <div className="segel relative grid size-24 place-items-center rounded-full bg-navy shadow-[var(--shadow-cap)]" role="status">
                <Detak ukuran={124} className="cincin-segel absolute text-jingga-300" />
                <Lock className="size-10 text-jingga-300" aria-hidden />
              </div>
              <p className="text-[18px] font-bold text-navy">{t.terkunci}</p>
              <p className="text-[13px] text-muted">{t.terkunciIsi}</p>
              <div className="cetak w-full overflow-hidden rounded-2xl border-[1.5px] border-primary text-left shadow-[var(--shadow-cap)]">
                <div className="flex items-center gap-2 border-b border-aman-line bg-aman-bg px-3.5 py-2.5 text-[14px] font-bold text-aman">
                  <ReceiptText className="size-4" aria-hidden />
                  {t.buktiTerbit}
                </div>
                <div className="num grid gap-1.5 px-3.5 py-3 text-[13px]">
                  <div className="flex justify-between"><span className="text-muted">{t.kamis}</span><b>{opsiPilihan?.kamis ?? 360} {t.tas}</b></div>
                  <div className="flex justify-between"><span className="text-muted">{t.jumat}</span><b>{opsiPilihan?.jumat ?? 140} {t.tas}</b></div>
                  <div className="flex items-center justify-between"><span className="text-muted">Sidik jari</span><span className="rounded bg-sunken px-1.5 font-mono font-semibold tracking-wider">{HASH_DEMO.toUpperCase()}</span></div>
                </div>
              </div>
              <Link href={`/cek/${HASH_DEMO}`} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[15px] font-semibold text-primary-fg hover:bg-primary-hover">
                <CircleCheck className="size-4" aria-hidden />
                {t.lihatBukti}
              </Link>
            </GabunganKartu>
          )}
        </div>
      </div>

      <dialog ref={dialog} className="lembar" onClose={() => setLembar(false)} aria-labelledby="judul-bagikan">
        <div className="rounded-t-[var(--radius-xl)] bg-surface p-5 shadow-[var(--shadow-sheet)] sm:rounded-[var(--radius-xl)]">
          <div className="flex items-center justify-between">
            <h2 id="judul-bagikan" className="text-[19px] font-bold">{tb.judul}</h2>
            <button type="button" onClick={() => setLembar(false)} aria-label={tb.tutup} className="grid size-11 place-items-center rounded-full text-muted hover:bg-sunken">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <p className="mt-3 text-[13px] font-semibold text-muted">{tb.pratinjau}</p>
          <pre className="mt-1.5 whitespace-pre-wrap rounded-xl bg-[#E7FFDB] p-3.5 font-sans text-[14px] leading-[1.55] text-foreground">{pesanWa}</pre>
          <div className="mt-4 grid gap-2.5">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(pesanWa)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-fg hover:bg-primary-hover"
            >
              <IkonWhatsApp className="size-5" />
              {tb.wa}
            </a>
            <button type="button" onClick={salinPesan} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line-strong font-semibold hover:bg-background">
              <Copy className="size-4" aria-hidden />
              {tb.salin}
            </button>
            <Link href="/b/demo" onClick={() => setLembar(false)} className="inline-flex h-11 items-center justify-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
              {t.bukaPembeli}
              <ExternalLink className="size-3.5" aria-hidden />
            </Link>
          </div>
          <p className="mt-2 text-center text-[12px] text-muted">{tb.berlaku}</p>
          <p role="status" aria-live="polite" className="mt-1 text-center text-[13px] font-semibold text-aman">{salin}</p>
        </div>
      </dialog>
    </div>
  );
}
