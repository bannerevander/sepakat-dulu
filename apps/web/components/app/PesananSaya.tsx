"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight, LogOut, Megaphone, MessageCircle, Search } from "lucide-react";
import id from "@/i18n/id.json";
import { Detak } from "./Detak";
import { KartuBengkel } from "./KartuBengkel";
import type { ProfilPublik } from "@/lib/cari/bengkel";
import { TombolKembali } from "./TombolKembali";
import { useAkun } from "@/lib/akun";
import { formatJumlah, formatTanggal } from "@/lib/format";
import { tombolUtama } from "@/components/ui/dasar";
import type { DataPesananSaya } from "@/server/pembeli/akun-pembeli";

const t = id.app.saya;
const satuan = (p: string) => (id.app.satuan as Record<string, string>)[p] ?? "";
const namaProduk = (p: string) => (id.app.produk as Record<string, string>)[p] ?? p;

async function keluar() {
  await fetch("/api/akun/keluar", { method: "POST" }).catch(() => null);
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/masuk");
}

/** D-26: Pesanan saya untuk akun pembeli — penawaran (dengan chat) dan permintaan yang menunggu. */
export function PesananSaya({ rekomendasi = [] }: { rekomendasi?: ProfilPublik[] }) {
  const akun = useAkun();
  const router = useRouter();
  const [data, setData] = useState<DataPesananSaya | null>(null);
  const [gagal, setGagal] = useState(false);
  const [buka, setBuka] = useState<string | null>(null);

  useEffect(() => {
    if (akun.status === "tidak") router.replace("/masuk?sebagai=pembeli&ke=/saya");
    if (akun.status === "ada") router.replace("/beranda");
    if (akun.status !== "pembeli") return;
    fetch("/api/saya", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<DataPesananSaya>) : Promise.reject()))
      .then(setData, () => setGagal(true));
  }, [akun.status, router]);

  // Token khusus akun dibuat saat dibuka, lalu halaman penawaran biasa dipakai (jawab + chat).
  const bukaPenawaran = async (idPesanan: string) => {
    setBuka(idPesanan);
    const r = await fetch(`/api/saya/pesanan/${idPesanan}/buka`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { token?: string } | null;
    if (j?.token) return router.push(`/b/${j.token}`);
    setBuka(null);
    setGagal(true);
  };

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-[var(--z-nav)] border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1080px] items-center gap-3 px-4">
          <Link href="/" aria-label={id.app.strip.keBeranda} className="shrink-0 rounded-lg">
            <Image src="/brand/logo.png" alt="" width={32} height={32} className="size-8" priority />
          </Link>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-[15px] font-bold">{t.judul}</span>
            {akun.status === "pembeli" && <span className="block truncate text-[12px] text-muted">{akun.email}</span>}
          </span>
          <Link href="/cari" className="hidden h-10 items-center gap-1.5 rounded-xl border border-line-strong px-3 text-[14px] font-semibold hover:bg-background sm:inline-flex">
            <Search className="size-4" aria-hidden />{t.cari}
          </Link>
          <button type="button" onClick={keluar} aria-label={id.app.akun.keluar} className="grid size-11 shrink-0 place-items-center rounded-xl border border-line-strong hover:bg-background">
            <LogOut className="size-4" aria-hidden />
          </button>
        </div>
      </header>

      <main id="isi" className="mx-auto grid max-w-[1080px] gap-6 px-4 py-6">
        <div>
          <TombolKembali cadangan="/" className="mb-2" />
          <h1 className="font-display text-[clamp(1.8rem,4vw,2.4rem)] leading-none tracking-[-0.03em] text-navy">{t.judul}</h1>
          <p className="mt-2 text-[15px] text-muted">{t.sub}</p>
        </div>

        {gagal && <p role="alert" className="text-[15px] font-semibold text-rawan">{t.gagal}</p>}
        {!data && !gagal && <p role="status" className="flex items-center gap-2 text-[15px] text-muted"><Detak ukuran={20} berputar />{t.memuat}</p>}

        {data && !data.pesanan.length && !data.permintaan.length && (
          <div className="grid justify-items-start gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-5">
            <p className="text-[15px] text-muted">{t.kosong}</p>
            <Link href="/cari" className={`${tombolUtama} h-11 text-[15px]`}><Search className="size-4" aria-hidden />{t.cari}</Link>
          </div>
        )}

        {!!data?.pesanan.length && (
          <section aria-labelledby="judul-pesanan" className="grid gap-3">
            <h2 id="judul-pesanan" className="text-[17px] font-bold">{t.pesananJudul}</h2>
            <ul className="overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
              {data.pesanan.map((p) => (
                <li key={p.id} className="border-t border-line first:border-t-0">
                  <button
                    type="button"
                    disabled={!p.bisaDibuka || buka === p.id}
                    onClick={() => bukaPenawaran(p.id)}
                    className="group grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-4 text-left enabled:hover:bg-background sm:px-5"
                  >
                    <span className="text-[16px] font-bold">{p.bengkel} · <span className="num">{formatJumlah(p.jumlah, satuan(p.produk))}</span></span>
                    {p.bisaDibuka ? <ChevronRight className="row-span-2 size-5 text-[var(--netral-400)]" aria-hidden /> : <span className="row-span-2" />}
                    <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                      <span className="rounded-full border border-line-strong px-2 py-0.5 font-semibold text-foreground">{(t.status as Record<string, string>)[p.status] ?? p.status}</span>
                      {p.tanggalWajib && <span className="num">{t.wajib.replace("{t}", formatTanggal(p.tanggalWajib))}</span>}
                      {p.pesanBaru > 0 && (
                        <span className="num inline-flex items-center gap-1 rounded-full border border-jingga-200 bg-accent-tint px-2 py-0.5 font-semibold text-accent-fg">
                          <MessageCircle className="size-3.5" aria-hidden />{t.pesanBaru.replace("{n}", String(p.pesanBaru))}
                        </span>
                      )}
                      {!p.bisaDibuka && <span>{["draf", "menunggu_pengesahan"].includes(p.status) ? t.menungguBengkel : t.berakhir}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!!data?.permintaan.length && (
          <section aria-labelledby="judul-permintaan" className="grid gap-3">
            <h2 id="judul-permintaan" className="text-[17px] font-bold">{t.permintaanJudul}</h2>
            <ul className="overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
              {data.permintaan.map((r) => (
                <li key={r.id} className="grid gap-1 border-t border-line px-4 py-4 first:border-t-0 sm:px-5">
                  <span className="text-[16px] font-bold">
                    <span className="num">{formatJumlah(r.jumlah, satuan(r.produk))}</span> · {namaProduk(r.produk)}
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                    {r.bengkel ? (
                      <span>{t.ke.replace("{b}", r.bengkel)} · {t.menungguBengkel}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1"><Megaphone className="size-3.5" aria-hidden />{t.papan} · {r.ditanggapi ? t.ditanggapi.replace("{n}", String(r.ditanggapi)) : t.belumDitanggapi}</span>
                    )}
                    <span className="num">{t.wajib.replace("{t}", formatTanggal(r.tanggalWajib))}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {!!rekomendasi.length && (
          <section aria-labelledby="judul-rekomendasi" className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="judul-rekomendasi" className="text-[17px] font-bold">{id.app.direktori.rekomendasiJudul}</h2>
              <Link href="/cari" className="inline-flex min-h-10 items-center gap-1 text-[14px] font-semibold text-primary hover:underline">{id.app.direktori.pilihanSemua}</Link>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rekomendasi.map((b) => <KartuBengkel key={b.slug} b={b} href={`/bengkel/${b.slug}`} />)}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
