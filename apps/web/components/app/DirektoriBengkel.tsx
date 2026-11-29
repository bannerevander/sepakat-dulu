"use client";

import { useMemo, useState } from "react";
import { MapPin, Package, Search, X } from "lucide-react";
import id from "@/i18n/id.json";
import { isian, tombolGaris } from "@/components/ui/dasar";
import type { ProfilPublik } from "@/lib/cari/bengkel";
import { PRODUK, type Produk } from "@/lib/cari/umum";
import { OpsiKota } from "@/components/ui/OpsiKota";
import { KartuBengkel } from "./KartuBengkel";

const d = id.app.direktori;
type Kategori = "" | ProfilPublik["sektor"];
const KATEGORI: [Kategori, string][] = [["", d.semuaKategori], ["konveksi", id.app.sektor.konveksi], ["percetakan", id.app.sektor.percetakan]];

const normal = (s: string) => s.toLocaleLowerCase("id-ID").normalize("NFD").replace(/\p{M}/gu, "");

/** D-27: jelajahi bengkel ala marketplace — cari nama/produk, kategori, produk, dan lokasi. Penyaringan di browser atas profil publik. */
export function DirektoriBengkel({ daftar }: { daftar: ProfilPublik[] }) {
  const [teks, setTeks] = useState("");
  const [kategori, setKategori] = useState<Kategori>("");
  const [produk, setProduk] = useState<"" | Produk>("");
  const [kota, setKota] = useState("");

  const hasil = useMemo(() => {
    const kata = normal(teks.trim());
    return daftar.filter((b) => {
      const isi = normal([b.nama, b.deskripsi, b.kota, id.app.sektor[b.sektor], ...b.produk.map((p) => id.app.produk[p])].join(" "));
      return (!kata || isi.includes(kata)) && (!kategori || b.sektor === kategori) && (!produk || b.produk.includes(produk)) && (!kota || b.kota === kota);
    });
  }, [daftar, teks, kategori, produk, kota]);
  const adaSaring = !!(teks || kategori || produk || kota);
  const reset = () => {
    setTeks("");
    setKategori("");
    setProduk("");
    setKota("");
  };

  return (
    <section aria-labelledby="judul-direktori" className="grid gap-5">
      <div className="grid gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-4 shadow-sm sm:p-5">
        <label htmlFor="d-cari" className="sr-only">{d.cariLabel}</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
          <input id="d-cari" type="search" value={teks} onChange={(e) => setTeks(e.target.value)} placeholder={d.cariPlaceholder} className={`${isian} h-13 pl-11 text-[16px]`} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label={d.kategoriLabel} className="flex flex-wrap gap-2">
            {KATEGORI.map(([k, label]) => (
              <button
                key={k || "semua"}
                type="button"
                role="radio"
                aria-checked={kategori === k}
                onClick={() => setKategori(k)}
                className={`min-h-10 rounded-full border px-4 text-[14px] font-semibold transition-colors ${kategori === k ? "border-primary bg-primary text-primary-fg" : "border-line-strong bg-surface hover:bg-background"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex w-full flex-wrap gap-2 sm:w-auto">
            <label className="relative min-w-0 basis-full sm:basis-auto sm:flex-none">
              <span className="sr-only">{d.produkLabel}</span>
              <Package className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <select value={produk} onChange={(e) => setProduk(e.target.value as "" | Produk)} className={`${isian} h-10 pl-9 text-[14px] sm:w-[200px]`}>
                <option value="">{d.semuaProduk}</option>
                {PRODUK.map((p) => <option key={p} value={p}>{id.app.produk[p]}</option>)}
              </select>
            </label>
            <label className="relative min-w-0 basis-full sm:basis-auto sm:flex-none">
              <span className="sr-only">{d.lokasiLabel}</span>
              <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <select value={kota} onChange={(e) => setKota(e.target.value)} className={`${isian} h-10 pl-9 text-[14px] sm:w-[200px]`}>
                <option value="">{id.app.cari.semuaKota}</option>
                <OpsiKota />
              </select>
            </label>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="judul-direktori" className="text-[19px] font-bold">
          {d.judul} <span className="num text-[15px] font-semibold text-muted">· {hasil.length}</span>
        </h2>
        {adaSaring && (
          <button type="button" onClick={reset} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-[14px] font-semibold text-primary hover:underline">
            <X className="size-4" aria-hidden />
            {d.reset}
          </button>
        )}
      </div>

      <p role="status" aria-live="polite" className="sr-only">{d.jumlah.replace("{n}", String(hasil.length))}</p>
      {hasil.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {hasil.map((b) => <KartuBengkel key={b.slug} b={b} href={`/bengkel/${b.slug}`} />)}
        </ul>
      ) : (
        <div className="grid justify-items-start gap-3 rounded-[var(--radius-lg)] border border-dashed border-line-strong bg-surface p-6">
          <p className="text-[15px] text-muted">{d.kosong}</p>
          <button type="button" onClick={reset} className={`${tombolGaris} h-10 text-[14px]`}>{d.reset}</button>
        </div>
      )}
    </section>
  );
}
