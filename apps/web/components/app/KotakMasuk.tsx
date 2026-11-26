"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, ChevronRight, Compass, PackagePlus } from "lucide-react";
import id from "@/i18n/id.json";
import { Lencana } from "@/components/ui/Lencana";
import { PESANAN, type PesananDemo } from "@/lib/demo/data";
import { useDemo, type DemoState } from "@/lib/demo/state";
import { formatJumlah, formatTanggal } from "@/lib/format";
import { HARI_CARI, type Produk } from "@/lib/cari/umum";
import type { KotakMasukDemo, ResponsKotakMasuk } from "@/server/data/kontrak-kotak-masuk";

const t = id.app.kotak;

// Pesanan 500 tas mengikuti kemajuan demo; pesanan lain statis.
function pesananKDemo(d: DemoState): PesananDemo {
  const dasar = PESANAN[0];
  if (d.terkunci) return { ...dasar, status: "terkunci", menunggu: null, aksi: "janji terkunci" };
  if (d.pilihan) return { ...dasar, status: "diterima", menunggu: d.pilihan.kode === "C" ? "kepala" : "anda", aksi: `pembeli memilih ${d.pilihan.kode}, periksa lalu kunci` };
  if (d.diuji) return { ...dasar, status: "rapuh", menunggu: "anda", aksi: "pilih cara supaya aman lalu bagikan" };
  return dasar;
}

// Permintaan dari Cari bengkel (FR-CARI-03): "Catat dan uji" membuka S-03 yang sudah terisi.
function barisPermintaan(p: KotakMasukDemo["permintaan"][number]): PesananDemo {
  const produk = p.produk as Produk;
  const hari = HARI_CARI.indexOf(p.tanggalWajib);
  const kueri = new URLSearchParams({ label: p.label, jumlah: String(p.jumlah), hari: String(hari) });
  return {
    id: `permintaan-${p.id}`,
    pembeli: p.label,
    jumlah: p.jumlah,
    satuan: id.app.satuan[produk] ?? "",
    ringkas: `${id.app.produk[produk] ?? ""} · ${t.wajibAda.replace("{t}", formatTanggal(p.tanggalWajib, true))}`,
    status: "permintaan",
    menunggu: "anda",
    aksi: t.catatUji,
    href: `/pesanan/baru?${kueri}`,
  };
}

export function KotakMasuk() {
  const demo = useDemo();
  const [seg, setSeg] = useState<"perlu" | "menunggu">("perlu");
  // Permintaan dari Cari bengkel dibaca dari DB; server hanya mengembalikan milik browser ini (cookie bertanda).
  const [permintaan, setPermintaan] = useState<KotakMasukDemo["permintaan"]>([]);
  useEffect(() => {
    fetch("/api/kotak-masuk?workspace=demo")
      .then((r) => r.json() as Promise<ResponsKotakMasuk>)
      .then((r) => { if (r.ok) setPermintaan(r.hasil.permintaan); })
      .catch(() => {});
  }, []);
  const semua = [...permintaan.map(barisPermintaan), pesananKDemo(demo), ...PESANAN.slice(1)];
  const milikSaya = (p: PesananDemo) => p.menunggu === "anda" || (demo.peran === "kepala" && p.menunggu === "kepala");
  const perlu = semua.filter(milikSaya);
  const lain = semua.filter((p) => !milikSaya(p));
  const daftar = seg === "perlu" ? perlu : lain;
  const labelTunggu = (m: PesananDemo["menunggu"]) => (m === "anda" ? t.anda : m === "kepala" ? t.kepala : t.pembeli);

  return (
    <div className="mx-auto max-w-[880px]">
      <h1 className="font-display text-[clamp(1.9rem,4vw,2.6rem)] leading-none tracking-[-0.03em] text-navy">{t.judul}</h1>

      {!demo.terkunci && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] border border-jingga-200 bg-accent-tint p-4">
          <Compass className="size-5 shrink-0 text-accent-fg" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-foreground">{t.panduanJudul}</p>
            <p className="text-[14px] text-muted">{t.panduanIsi}</p>
          </div>
          <Link href="/pesanan/k-demo" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-[14px] font-semibold text-primary-fg hover:bg-primary-hover">
            {t.panduanTombol}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      )}

      <div role="tablist" aria-label={t.judul} className="mt-6 grid grid-cols-2 rounded-xl bg-sunken p-1 text-[14px] font-semibold sm:inline-grid">
        {([["perlu", `${t.segPerlu} · ${perlu.length}`], ["menunggu", `${t.segMenunggu} · ${lain.length}`]] as const).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={seg === k}
            onClick={() => setSeg(k)}
            className={`rounded-lg px-4 py-2.5 transition-[background-color,color,box-shadow] duration-200 ${seg === k ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <ul className="mt-4 overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
        {daftar.length === 0 && <li className="p-6 text-[15px] text-muted">{t.kosong}</li>}
        {daftar.map((p) => (
          <li key={p.id} className="border-t border-line first:border-t-0">
            <Link href={p.href ?? `/pesanan/${p.id}`} className="group grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 px-4 py-4 transition-colors hover:bg-background sm:px-5">
              <span className="text-[16px] font-bold">
                {p.pembeli} · <span className="num">{formatJumlah(p.jumlah, p.satuan)}</span>
              </span>
              <ChevronRight className="row-span-3 size-5 text-[var(--netral-400)] transition-transform group-hover:translate-x-0.5" aria-hidden />
              <span className="flex flex-wrap items-center gap-2">
                <Lencana status={p.status} />
                <span className="num text-[13px] text-muted">{p.ringkas}</span>
              </span>
              {p.menunggu && (
                <span className="text-[13px] text-muted">
                  {t.menunggu} <b className="font-semibold text-foreground">{labelTunggu(p.menunggu)}</b> · {p.aksi}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={demo.peran === "kepala" ? "/kapasitas" : "/pesanan/baru"} className="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-fg hover:bg-primary-hover">
          {demo.peran === "kepala" ? <BadgeCheck className="size-5" aria-hidden /> : <PackagePlus className="size-5" aria-hidden />}
          {demo.peran === "kepala" ? t.periksaData : id.app.nav.catat}
        </Link>
      </div>

      <section aria-labelledby="judul-kerja" className="mt-10">
        <div className="flex items-center justify-between">
          <h2 id="judul-kerja" className="text-[17px] font-bold">
            {t.kerjaLayak}
            <Link href="/dasbor" className="ml-3 text-[14px] font-semibold text-primary hover:underline">{t.lihatDasbor}</Link>
          </h2>
          <span className="rounded-md border border-jingga-200 bg-accent-tint px-2 text-[12px] font-semibold leading-5 text-accent-fg">{t.proksi}</span>
        </div>
        <div className="num mt-3 grid grid-cols-3 gap-3">
          {[
            ["4", "", t.ubinDitahan],
            ["2", "/10 jam", t.ubinLembur],
            ["100%", "", t.ubinLain],
          ].map(([a, b, c]) => (
            <div key={c} className="rounded-[var(--radius-md)] border border-line bg-surface p-3 sm:p-4">
              <p className="font-display text-[28px] leading-none tracking-[-0.02em] text-navy">
                {a}
                {b && <span className="font-sans text-[13px] font-medium tracking-normal text-muted">{b}</span>}
              </p>
              <p className="mt-1.5 text-[12px] leading-4 text-muted sm:text-[13px]">{c}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
