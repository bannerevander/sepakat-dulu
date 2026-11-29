"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, CircleCheck, MapPin, Megaphone, ShieldCheck } from "lucide-react";
import id from "@/i18n/id.json";
import { Kabar, KepalaHalaman, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { apiPemasok, GalatApi } from "@/lib/api";
import { PRODUK, type Produk } from "@/lib/cari/umum";
import { OpsiKota } from "@/components/ui/OpsiKota";
import { formatAngka, formatTanggal } from "@/lib/format";
import type { BarisPapan } from "@/server/data/papan";

const t = id.app.papan;

/** Papan permintaan terbuka untuk UMKM yang login (D-20). Nomor WA pembeli tidak dikirim ke sini. */
export function Papan() {
  const [daftar, setDaftar] = useState<BarisPapan[] | null>(null);
  const [produk, setProduk] = useState<"" | Produk>("");
  const [kota, setKota] = useState("");
  const [batas, setBatas] = useState(12);
  const [sibuk, setSibuk] = useState<string | null>(null);
  const [kabar, setKabar] = useState("");

  useEffect(() => {
    apiPemasok<{ permintaan: BarisPapan[] }>("/api/papan").then((r) => setDaftar(r.permintaan)).catch(() => setKabar(t.gagal));
  }, []);

  const tanggapi = async (idPermintaan: string) => {
    setSibuk(idPermintaan);
    try {
      const { idPermintaanMasuk } = await apiPemasok<{ idPermintaanMasuk: string }>("/api/papan/tanggapi", { method: "POST", json: { idPermintaan } });
      setDaftar((d) => d?.map((x) => (x.id === idPermintaan ? { ...x, ditanggapi: true, idPermintaanMasuk } : x)) ?? d);
    } catch (e) {
      const kode = e instanceof GalatApi ? e.kode : "";
      setKabar(kode === "PERMINTAAN_PENUH" ? t.penuh : kode === "TERLALU_SERING" ? t.terlaluSering : t.tanggapGagal);
    } finally {
      setSibuk(null);
    }
  };

  const cocok = daftar?.filter((x) => (!produk || x.produk === produk) && (!kota || x.kota === kota)) ?? [];
  const tampil = cocok.slice(0, batas);
  const namaProduk = (p: string) => (id.app.produk as Record<string, string>)[p] ?? p;
  const satuan = (p: string) => (id.app.satuan as Record<string, string>)[p] ?? "";

  return (
    <div className="grid gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />
      <div className="flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="papan-produk">{id.app.cari.produk}</label>
        <select id="papan-produk" value={produk} onChange={(e) => setProduk(e.target.value as "" | Produk)} className={`${isian} max-w-[240px]`}>
          <option value="">{t.semuaProduk}</option>
          {PRODUK.map((p) => <option key={p} value={p}>{namaProduk(p)}</option>)}
        </select>
        <label className="sr-only" htmlFor="papan-kota">{id.app.cari.kota}</label>
        <select id="papan-kota" value={kota} onChange={(e) => setKota(e.target.value)} className={`${isian} max-w-[240px]`}>
          <option value="">{id.app.cari.semuaKota}</option>
          <OpsiKota />
        </select>
        <p className="flex items-center gap-1.5 text-[13px] text-muted">
          <ShieldCheck className="size-4 text-aman-icon" aria-hidden />
          {t.privasi}
        </p>
      </div>

      {daftar && !tampil.length && <p className="rounded-[var(--radius-lg)] border border-line bg-surface p-5 text-[15px]">{t.kosong}</p>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tampil.map((r) => {
          const kueri = new URLSearchParams({ label: r.label, jumlah: String(r.jumlah), tanggal: r.tanggalWajib, produk: r.produk, ...(r.idPermintaanMasuk ? { permintaan: r.idPermintaanMasuk } : {}) });
          return (
            <li key={r.id} className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint text-primary"><Megaphone className="size-5" aria-hidden /></span>
                <div className="min-w-0">
                  <p className="num text-[17px] font-bold leading-6">{formatAngka(r.jumlah)} {satuan(r.produk)} · {namaProduk(r.produk)}</p>
                  <p className="truncate text-[14px] text-muted">{r.label}</p>
                </div>
              </div>
              <p className="grid gap-1 text-[13px]">
                <span className="flex items-center gap-1.5"><CalendarDays className="size-4 text-muted" aria-hidden />{t.wajib.replace("{t}", formatTanggal(r.tanggalWajib))}</span>
                {r.kota && <span className="flex items-center gap-1.5"><MapPin className="size-4 text-muted" aria-hidden />{r.kota}</span>}
              </p>
              {r.catatan && <p className="rounded-xl bg-sunken p-3 text-[13px]">{r.catatan}</p>}
              <div className="mt-auto">
                {r.ditanggapi ? (
                  <div className="grid gap-2">
                    <p className="flex items-center gap-1.5 text-[13px] font-semibold text-aman"><CircleCheck className="size-4 text-aman-icon" aria-hidden />{t.ditanggapi}</p>
                    <Link href={`/pesanan/baru?${kueri}`} className={`${tombolGaris} h-11 w-full text-[15px]`}>{t.catatUji}</Link>
                  </div>
                ) : (
                  <button type="button" aria-disabled={sibuk === r.id} onClick={() => sibuk || tanggapi(r.id)} className={`${tombolUtama} h-11 w-full text-[15px]`}>
                    {t.tanggapi}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {cocok.length > tampil.length && (
        <button type="button" onClick={() => setBatas((b) => b + 12)} className="inline-flex h-11 items-center justify-self-center rounded-xl border border-line-strong px-4 text-[15px] font-semibold hover:bg-background">
          {t.muatLagi.replace("{n}", String(cocok.length - tampil.length))}
        </button>
      )}
      <Kabar teks={kabar} galat={[t.gagal, t.penuh, t.terlaluSering, t.tanggapGagal].includes(kabar)} />
    </div>
  );
}
