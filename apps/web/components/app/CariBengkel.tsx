"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { ArrowRight, CalendarClock, Info, Megaphone, Search, ShieldCheck, SlidersHorizontal, Store } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { DirektoriBengkel } from "./DirektoriBengkel";
import { KartuBengkel } from "./KartuBengkel";
import { MintaPenawaran } from "./MintaPenawaran";
import { HalamanTunggal } from "./HalamanTunggal";
import { cariBengkel } from "@/app/cari/aksi";
import type { HasilCari, ProfilPublik } from "@/lib/cari/bengkel";
import { hariCari, HARI_PILIHAN, PRODUK, type Produk } from "@/lib/cari/umum";
import { OpsiKota } from "@/components/ui/OpsiKota";
import { formatTanggal } from "@/lib/format";
import { useAkun } from "@/lib/akun";

const t = id.app.cari;

const d = id.app.direktori;

export function CariBengkel({ daftar }: { daftar: ProfilPublik[] }) {
  const akun = useAkun();
  const [produk, setProduk] = useState<Produk>("tas");
  const [jumlah, setJumlah] = useState("400");
  const [kota, setKota] = useState("");
  const [pasang, setPasang] = useState(false);
  const [hari, setHari] = useState(3);
  const [hasil, setHasil] = useState<HasilCari | null>(null);
  const [galat, setGalat] = useState<string[]>([]);
  const [jalan, mulai] = useTransition();
  const judulHasil = useRef<HTMLHeadingElement>(null);
  const kueri = new URLSearchParams({ produk, jumlah, hari: String(hari) }).toString();

  const kirim = () =>
    mulai(async () => {
      try {
        const r = await cariBengkel({ produk, jumlah: Number(jumlah), kota, hari });
        if (r.ok) {
          setGalat([]);
          setHasil(r.hasil);
          requestAnimationFrame(() => judulHasil.current?.focus());
        } else {
          setHasil(null);
          setGalat("kode" in r ? [t.galat.TERLALU_SERING] : r.galat.map((g) => t.galat[g]));
        }
      } catch {
        setGalat([t.galat.umum]);
      }
    });

  const kelompok = (k: "sanggup" | "penyesuaian") => {
    const kelompokIni = hasil?.[k] ?? [];
    if (!kelompokIni.length) return null;
    const Ikon = k === "sanggup" ? ShieldCheck : SlidersHorizontal;
    return (
      <section aria-labelledby={`k-${k}`} className="grid gap-2.5">
        <h3 id={`k-${k}`} className={`flex items-center gap-2 text-[16px] font-bold ${k === "sanggup" ? "text-aman" : "text-tint-fg"}`}>
          <Ikon className={`size-5 ${k === "sanggup" ? "text-aman-icon" : "text-primary"}`} aria-hidden />
          {k === "sanggup" ? t.sanggup : t.penyesuaian} · {kelompokIni.length}
        </h3>
        <p className="-mt-1 text-[13px] text-muted">{k === "sanggup" ? t.sanggupKet : t.penyesuaianKet}</p>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {kelompokIni.map((b) => <KartuBengkel key={b.slug} b={b} href={`/bengkel/${b.slug}?${kueri}`} aksi={b.contoh ? undefined : t.minta} />)}
        </ul>
      </section>
    );
  };

  return (
    <HalamanTunggal judul={id.meta.nama} lebar="penuh" akun kembali="/">
      {/* D-27: hero pembeli + direktori ala marketplace, lalu cek kesanggupan untuk tenggat tertentu. */}
      <section className="latar-pembeli relative isolate overflow-hidden rounded-[var(--radius-lg)] border border-line px-5 py-8 sm:px-8 sm:py-10">
        <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/90 px-3 py-1 text-[13px] font-semibold text-muted">
          <Store className="size-4 text-primary" aria-hidden />
          {d.heroEyebrow}
        </p>
        <h1 className="mt-4 max-w-[640px] font-display text-[clamp(1.9rem,4.6vw,3rem)] leading-[1.02] tracking-[-0.03em] text-navy">{d.heroJudul}</h1>
        <p className="mt-3 max-w-[560px] text-[16px] leading-[1.6] text-muted">{d.heroSub}</p>
        <ul className="num mt-5 flex flex-wrap gap-2 text-[13px] font-semibold">
          <li className="rounded-full bg-surface/90 px-3 py-1 shadow-sm">{d.statBengkel.replace("{n}", String(daftar.length))}</li>
          <li className="rounded-full bg-surface/90 px-3 py-1 shadow-sm">{d.statKota.replace("{n}", String(new Set(daftar.map((b) => b.kota)).size))}</li>
          <li className="inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1 shadow-sm"><ShieldCheck className="size-4 text-aman-icon" aria-hidden />{d.statTepat}</li>
        </ul>
        <div className="mt-6 flex flex-wrap gap-2">
          <a href="#cek" className={`${tombolUtama} h-11 text-[15px]`}><CalendarClock className="size-4" aria-hidden />{d.cekCta}</a>
          <a href="#papan" className={`${tombolGaris} h-11 bg-surface text-[15px]`}><Megaphone className="size-4" aria-hidden />{d.papanCta}</a>
        </div>
      </section>

      <DirektoriBengkel daftar={daftar} />

      <section id="cek" aria-labelledby="judul-cek" className="mt-4 grid gap-3 border-t border-line pt-8">
        <p className="inline-flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.08em] text-accent-fg">
          <CalendarClock className="size-4" aria-hidden />
          {d.cekEyebrow}
        </p>
        <h2 id="judul-cek" className="font-display text-[clamp(1.5rem,3.4vw,2rem)] leading-[1.1] tracking-[-0.02em] text-navy">{d.cekJudul}</h2>
        <p className="max-w-[640px] text-[15px] text-muted">{d.cekSub}</p>
      </section>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          kirim();
        }}
        className="grid items-start gap-4 rounded-[var(--radius-lg)] border border-line bg-surface p-5 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Bidang label={t.produk} htmlFor="c-produk">
          <select id="c-produk" value={produk} onChange={(e) => setProduk(e.target.value as Produk)} className={isian}>
            {PRODUK.map((p) => <option key={p} value={p}>{id.app.produk[p]}</option>)}
          </select>
        </Bidang>
        <Bidang label={`${t.jumlah} (${id.app.satuan[produk]})`} htmlFor="c-jumlah">
          <input id="c-jumlah" type="number" inputMode="numeric" min={1} max={20000} value={jumlah} onChange={(e) => setJumlah(e.target.value)} className={`${isian} num`} />
        </Bidang>
        <Bidang label={t.kota} htmlFor="c-kota">
          <select id="c-kota" value={kota} onChange={(e) => setKota(e.target.value)} className={isian}>
            <option value="">{t.semuaKota}</option>
            <OpsiKota />
          </select>
        </Bidang>
        {/* Teks bantu di bawah kotak agar label dan kotak sejajar dengan isian di sebelahnya. */}
        <div className="grid gap-1.5">
          <label htmlFor="c-hari" className="text-[15px] font-semibold">{t.tanggal}</label>
          <select id="c-hari" value={hari} onChange={(e) => setHari(Number(e.target.value))} className={isian} aria-describedby="c-hari-bantu">
            {HARI_PILIHAN.map((i) => <option key={i} value={i}>{formatTanggal(hariCari()[i])}</option>)}
          </select>
          <p id="c-hari-bantu" className="text-[13px] text-muted">{t.tanggalBantu}</p>
        </div>
        {galat.length > 0 && (
          <ul role="alert" className="grid gap-1 rounded-xl border border-kurang-line bg-kurang-bg p-3 text-[14px] font-semibold text-kurang sm:col-span-2 lg:col-span-4">
            {galat.map((g) => <li key={g}>{g}</li>)}
          </ul>
        )}
        <button type="submit" aria-disabled={jalan} className={`${tombolUtama} sm:col-span-2 lg:col-span-4`}>
          {jalan ? <Detak ukuran={20} berputar /> : <Search className="size-5" aria-hidden />}
          {jalan ? t.mencari : t.tombol}
        </button>
      </form>

      <div aria-live="polite" className="grid gap-5">
        {hasil && (
          <>
            <h2 ref={judulHasil} tabIndex={-1} className="num text-[14px] text-muted outline-none">{t.diuji.replace("{n}", String(hasil.diuji))}</h2>
            {kelompok("sanggup")}
            {kelompok("penyesuaian")}
            {!hasil.sanggup.length && !hasil.penyesuaian.length && (
              <p className="rounded-[var(--radius-lg)] border border-line bg-surface p-5 text-[15px]">{t.kosong}</p>
            )}
            <p className="flex gap-2 text-[13px] text-muted">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{t.catatan} {t.privasi}</span>
            </p>
          </>
        )}
      </div>

      {/* D-20: kebutuhan yang belum terjawab bisa dipasang di papan permintaan terbuka. */}
      <div id="papan" className="scroll-mt-20" />
      {pasang ? (
        <MintaPenawaran slug="" nama="" produk={[...PRODUK]} papan awal={{ produk, jumlah, kota, hari }} />
      ) : (
        <section className="grid gap-3 rounded-[var(--radius-lg)] border border-dashed border-line-strong bg-surface p-5 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-[17px] font-bold"><Megaphone className="size-5 text-primary" aria-hidden />{id.app.papan.ajakJudul}</h2>
            <p className="mt-1 text-[14px] text-muted">{id.app.papan.ajakIsi}</p>
          </div>
          <button type="button" onClick={() => setPasang(true)} className={`${tombolGaris} h-11 text-[15px]`}>{id.app.papan.ajakTombol}</button>
        </section>
      )}

      {akun.status !== "pembeli" && <Link href="/daftar" className="mt-2 inline-flex min-h-11 w-fit items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
        {t.untukBengkel}
        <ArrowRight className="size-4" aria-hidden />
      </Link>}
    </HalamanTunggal>
  );
}
