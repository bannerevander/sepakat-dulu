"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, CircleCheck, MapPin, Megaphone, ShieldCheck } from "lucide-react";
import id from "@/i18n/id.json";
import { Kabar, KepalaHalaman, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { apiPemasok, GalatApi } from "@/lib/api";
import { useAkun } from "@/lib/akun";
import { PRODUK, type Produk } from "@/lib/cari/umum";
import { formatAngka, formatTanggal } from "@/lib/format";
import type { BarisPapan } from "@/server/data/papan";

const t = id.app.papan;

/** Papan permintaan terbuka untuk UMKM yang login (D-20). Nomor WA pembeli tidak dikirim ke sini. */
export function Papan() {
  const akun = useAkun();
  const percobaan = akun.status === "ada" && akun.usaha.contoh;
  const [daftar, setDaftar] = useState<BarisPapan[] | null>(null);
  const [produk, setProduk] = useState<"" | Produk>("");
  const [sibuk, setSibuk] = useState<string | null>(null);
  const [kabar, setKabar] = useState("");

  useEffect(() => {
    apiPemasok<{ permintaan: BarisPapan[] }>("/api/papan").then((r) => setDaftar(r.permintaan)).catch(() => setKabar(t.gagal));
  }, []);

  const tanggapi = async (idPermintaan: string) => {
    setSibuk(idPermintaan);
    try {
      await apiPemasok("/api/papan/tanggapi", { method: "POST", json: { idPermintaan } });
      setDaftar((d) => d?.map((x) => (x.id === idPermintaan ? { ...x, ditanggapi: true } : x)) ?? d);
    } catch (e) {
      const kode = e instanceof GalatApi ? e.kode : "";
      setKabar(kode === "AKUN_PERCOBAAN" ? t.percobaan : kode === "PERMINTAAN_PENUH" ? t.penuh : kode === "TERLALU_SERING" ? t.terlaluSering : t.tanggapGagal);
    } finally {
      setSibuk(null);
    }
  };

  const tampil = daftar?.filter((x) => !produk || x.produk === produk) ?? [];
  const namaProduk = (p: string) => (id.app.produk as Record<string, string>)[p] ?? p;
  const satuan = (p: string) => (id.app.satuan as Record<string, string>)[p] ?? "";

  return (
    <div className="mx-auto grid max-w-[1080px] gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} kembali={false} />
      <div className="flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="papan-produk">{id.app.cari.produk}</label>
        <select id="papan-produk" value={produk} onChange={(e) => setProduk(e.target.value as "" | Produk)} className={`${isian} max-w-[240px]`}>
          <option value="">{t.semuaProduk}</option>
          {PRODUK.map((p) => <option key={p} value={p}>{namaProduk(p)}</option>)}
        </select>
        {percobaan && <p className="w-full rounded-xl border border-jingga-200 bg-accent-tint p-3 text-[13px] text-accent-fg">{t.percobaan}</p>}
        <p className="flex items-center gap-1.5 text-[13px] text-muted">
          <ShieldCheck className="size-4 text-aman-icon" aria-hidden />
          {t.privasi}
        </p>
      </div>

      {daftar && !tampil.length && <p className="rounded-[var(--radius-lg)] border border-line bg-surface p-5 text-[15px]">{t.kosong}</p>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tampil.map((r) => {
          const kueri = new URLSearchParams({ label: r.label, jumlah: String(r.jumlah), tanggal: r.tanggalWajib });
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
      <Kabar teks={kabar} />
    </div>
  );
}
