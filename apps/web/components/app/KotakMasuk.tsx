"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, ChevronRight, Compass, MessageCircle, PackagePlus } from "lucide-react";
import id from "@/i18n/id.json";
import { Lencana, type KunciStatus } from "@/components/ui/Lencana";
import { IkonWhatsApp } from "@/components/ui/IkonWhatsApp";
import { Detak } from "./Detak";
import { apiPemasok } from "@/lib/api";
import { useDemo } from "@/lib/demo/state";
import { formatAngka, formatJumlah, formatTanggal } from "@/lib/format";
import type { Produk } from "@/lib/cari/umum";
import type { DataKotakMasuk } from "@/server/data/kontrak-kotak-masuk";
import type { HasilDasbor } from "@/server/kontrak-pemasok";

const t = id.app.kotak;
type Menunggu = "anda" | "kepala" | "pembeli" | null;
interface Baris { id: string; pembeli: string; jumlah: number; satuan: string; ringkas: string; status: KunciStatus; menunggu: Menunggu; aksi: string; href: string; wa?: string | null; pesanBaru?: number }

// design.md §10.2: siapa yang ditunggu untuk tiap status penawaran.
const PETA: Record<string, [KunciStatus, Menunggu]> = {
  draf: ["belumDiuji", "anda"],
  menunggu_pengesahan: ["perkiraan", "kepala"],
  dibagikan: ["menungguPembeli", "pembeli"],
  diusulkan_pembeli: ["diterima", "anda"],
  disepakati: ["terkunci", null],
  ditolak: ["tidak_layak", null],
  kedaluwarsa: ["ditahan", null],
};

const satuanDari = (p: string) => (id.app.satuan as Record<string, string>)[p] ?? "";
const wajib = (tgl: string | null) => (tgl ? t.wajibAda.replace("{t}", formatTanggal(tgl, true)) : "");

function barisPesanan(p: DataKotakMasuk["pesanan"][number]): Baris {
  const s = p.statusPenawaran ?? "draf";
  const [status, menunggu] = PETA[s] ?? PETA.draf;
  return {
    id: p.id, pembeli: p.label, jumlah: p.jumlah, satuan: satuanDari(p.produk), ringkas: wajib(p.tanggalWajib),
    status, menunggu, aksi: (t.aksi as Record<string, string>)[s] ?? "", href: p.idPenawaran ? `/pesanan/${p.idPenawaran}` : "/beranda",
    pesanBaru: p.pesanBaru,
  };
}

// Permintaan dari Cari bengkel (FR-CARI-03): "Catat dan uji" membuka S-03 yang sudah terisi.
function barisPermintaan(p: DataKotakMasuk["permintaan"][number]): Baris {
  const produk = p.produk as Produk;
  const kueri = new URLSearchParams({ label: p.label, jumlah: String(p.jumlah), tanggal: p.tanggalWajib });
  return {
    id: `permintaan-${p.id}`, pembeli: p.label, jumlah: p.jumlah, satuan: satuanDari(produk),
    ringkas: `${(id.app.produk as Record<string, string>)[produk] ?? ""} · ${wajib(p.tanggalWajib)}`,
    status: "permintaan", menunggu: "anda", aksi: t.catatUji, href: `/pesanan/baru?${kueri}`, wa: p.kontak,
  };
}

export function KotakMasuk() {
  const demo = useDemo();
  const [seg, setSeg] = useState<"perlu" | "menunggu">("perlu");
  const [data, setData] = useState<DataKotakMasuk | null>(null);
  const [dasbor, setDasbor] = useState<HasilDasbor | null>(null);
  const [gagal, setGagal] = useState(false);

  useEffect(() => {
    apiPemasok<DataKotakMasuk>("/api/kotak-masuk").then(setData).catch(() => setGagal(true));
    apiPemasok<HasilDasbor>("/api/dasbor?rentang=7").then(setDasbor).catch(() => {});
  }, []);

  const semua = data ? [...data.permintaan.map(barisPermintaan), ...data.pesanan.map(barisPesanan)] : [];
  // Pesan pembeli yang belum dibaca juga menunggu tindakan Anda (D-22).
  const milikSaya = (p: Baris) => p.menunggu === "anda" || !!p.pesanBaru || (demo.peran === "kepala" && p.menunggu === "kepala");
  const perlu = semua.filter(milikSaya);
  const lain = semua.filter((p) => !milikSaya(p));
  const daftar = seg === "perlu" ? perlu : lain;
  const labelTunggu = (m: Menunggu) => (m === "anda" ? t.anda : m === "kepala" ? t.kepala : t.pembeli);
  const kdemo = data?.pesanan.find((p) => p.kode === "k-demo");
  const terkunciKDemo = kdemo?.statusPenawaran === "disepakati";

  const lemburJam = dasbor?.lembur ? Math.round((dasbor.lembur.menitPengecualian + dasbor.lembur.menitRealisasi) / 60) : null;
  const ubin: [string, string, string][] = [
    [dasbor ? formatAngka(dasbor.ditahan) : "–", "", t.ubinDitahan],
    [lemburJam === null ? t.belumAdaUbin : formatAngka(lemburJam), dasbor?.lembur ? `/${formatAngka(Math.round(dasbor.lembur.batasMenitMingguan / 60))} ${t.jam}` : "", t.ubinLembur],
    [dasbor?.pesananLainAman ? `${Math.round((dasbor.pesananLainAman.pembilang / Math.max(1, dasbor.pesananLainAman.penyebut)) * 100)}%` : t.belumAdaUbin, "", t.ubinLain],
  ];

  return (
    <div className="mx-auto max-w-[880px]">
      <h1 className="font-display text-[clamp(1.9rem,4vw,2.6rem)] leading-none tracking-[-0.03em] text-navy">{t.judul}</h1>

      {kdemo?.idPenawaran && !terkunciKDemo && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] border border-jingga-200 bg-accent-tint p-4">
          <Compass className="size-5 shrink-0 text-accent-fg" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-foreground">{t.panduanJudul}</p>
            <p className="text-[14px] text-muted">{t.panduanIsi}</p>
          </div>
          <Link href={`/pesanan/${kdemo.idPenawaran}`} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-[14px] font-semibold text-primary-fg hover:bg-primary-hover">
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

      <ul className="mt-4 overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface" aria-busy={!data && !gagal}>
        {!data && !gagal && <li className="flex items-center gap-2 p-6 text-[15px] text-muted"><Detak ukuran={20} berputar />{t.memuat}</li>}
        {gagal && <li role="alert" className="p-6 text-[15px] text-rawan">{t.gagal}</li>}
        {data && daftar.length === 0 && <li className="p-6 text-[15px] text-muted">{t.kosong}</li>}
        {daftar.map((p) => (
          <li key={p.id} className="border-t border-line first:border-t-0">
            <Link href={p.href} className="group grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 px-4 py-4 transition-colors hover:bg-background sm:px-5">
              <span className="text-[16px] font-bold">
                {p.pembeli} · <span className="num">{formatJumlah(p.jumlah, p.satuan)}</span>
              </span>
              <ChevronRight className="row-span-3 size-5 text-[var(--netral-400)] transition-transform group-hover:translate-x-0.5" aria-hidden />
              <span className="flex flex-wrap items-center gap-2">
                <Lencana status={p.status} />
                {!!p.pesanBaru && (
                  <span className="num inline-flex items-center gap-1 rounded-full border border-jingga-200 bg-accent-tint px-2 py-0.5 text-[12px] font-semibold text-accent-fg">
                    <MessageCircle className="size-3.5" aria-hidden />
                    {t.pesanBaru.replace("{n}", String(p.pesanBaru))}
                  </span>
                )}
                <span className="num text-[13px] text-muted">{p.ringkas}</span>
              </span>
              {p.menunggu && (
                <span className="text-[13px] text-muted">
                  {t.menunggu} <b className="font-semibold text-foreground">{labelTunggu(p.menunggu)}</b> · {p.aksi}
                </span>
              )}
            </Link>
            {p.wa && (
              <a href={`https://wa.me/${p.wa}`} target="_blank" rel="noopener noreferrer" className="mx-4 mb-4 inline-flex h-10 items-center gap-2 rounded-xl border border-line-strong px-3 text-[14px] font-semibold hover:bg-background sm:mx-5">
                <IkonWhatsApp className="size-4" />
                {t.hubungiWa}
              </a>
            )}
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
          {ubin.map(([a, b, c]) => (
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
