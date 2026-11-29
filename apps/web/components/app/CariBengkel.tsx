"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { ArrowRight, Info, Megaphone, MapPin, Search, ShieldCheck, SlidersHorizontal } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { GambarUsaha } from "./GambarUsaha";
import { MintaPenawaran } from "./MintaPenawaran";
import { HalamanTunggal } from "./HalamanTunggal";
import { cariBengkel } from "@/app/cari/aksi";
import type { HasilCari, ProfilPublik } from "@/lib/cari/bengkel";
import { hariCari, HARI_PILIHAN, KOTA, PRODUK, teksDitepati, type Produk } from "@/lib/cari/umum";
import { formatTanggal } from "@/lib/format";

const t = id.app.cari;

// Kartu bergaya marketplace (D-20): foto/ilustrasi di atas, ringkasan publik di bawah. Tanpa angka kapasitas (H-06).
function KartuBengkel({ b, kueri }: { b: ProfilPublik; kueri: string }) {
  return (
    <li className="relative flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface transition-shadow hover:shadow-[var(--shadow-cap)]">
      <GambarUsaha slug={b.slug} foto={b.foto} sektor={b.sektor} nama={b.nama} />
      {b.contoh && <span className="absolute left-3 top-3 rounded-full border border-jingga-200 bg-accent-tint px-2 py-0.5 text-[12px] font-semibold text-accent-fg">{t.contohLabel}</span>}
      <div className="grid flex-1 content-start gap-1 p-4">
        <p className="text-[16px] font-bold leading-6">{b.nama}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
          <MapPin className="size-3.5" aria-hidden />
          {b.kota} · {id.app.sektor[b.sektor]} · {b.produk.map((p) => id.app.produk[p]).join(", ")}
        </p>
        <p className="num text-[13px]">
          {b.ditepati ? <><b>{teksDitepati(b.ditepati)}</b> {t.ditepati}</> : <span className="text-muted">{t.belumData}</span>}
        </p>
      </div>
      <div className="px-4 pb-4">
        <Link href={`/bengkel/${b.slug}?${kueri}`} className={`${b.contoh ? tombolGaris : tombolUtama} h-11 w-full text-[15px] after:absolute after:inset-0`}>
          {b.contoh ? t.lihatContoh : t.minta}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </li>
  );
}

export function CariBengkel() {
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
    const daftar = hasil?.[k] ?? [];
    if (!daftar.length) return null;
    const Ikon = k === "sanggup" ? ShieldCheck : SlidersHorizontal;
    return (
      <section aria-labelledby={`k-${k}`} className="grid gap-2.5">
        <h3 id={`k-${k}`} className={`flex items-center gap-2 text-[16px] font-bold ${k === "sanggup" ? "text-aman" : "text-tint-fg"}`}>
          <Ikon className={`size-5 ${k === "sanggup" ? "text-aman-icon" : "text-primary"}`} aria-hidden />
          {k === "sanggup" ? t.sanggup : t.penyesuaian} · {daftar.length}
        </h3>
        <p className="-mt-1 text-[13px] text-muted">{k === "sanggup" ? t.sanggupKet : t.penyesuaianKet}</p>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {daftar.map((b) => <KartuBengkel key={b.slug} b={b} kueri={kueri} />)}
        </ul>
      </section>
    );
  };

  return (
    <HalamanTunggal judul={id.meta.nama} lebar="penuh" akun kembali="/">
      <h1 className="font-display text-[clamp(1.7rem,4vw,2.4rem)] leading-[1.05] tracking-[-0.03em] text-navy">{t.judul}</h1>
      <p className="text-[15px] text-muted">{t.sub}</p>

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
            {KOTA.map((k) => <option key={k} value={k}>{k}</option>)}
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

      <Link href="/daftar" className="mt-2 inline-flex min-h-11 w-fit items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
        {t.untukBengkel}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </HalamanTunggal>
  );
}
