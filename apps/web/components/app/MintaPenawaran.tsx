"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { ArrowLeft, CircleCheck, Send } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { kirimPermintaan, pasangPermintaan } from "@/app/cari/aksi";
import { useAkun } from "@/lib/akun";
import { PerluMasukPembeli } from "./PerluMasukPembeli";
import { hariCari, HARI_PILIHAN, type Produk } from "@/lib/cari/umum";
import { OpsiKota } from "@/components/ui/OpsiKota";
import { formatTanggal } from "@/lib/format";

const t = id.app.bengkel;
const tp = id.app.papan;

/** Minta penawaran ke satu bengkel, atau (papan) pasang permintaan terbuka untuk semua bengkel (D-20). */
type Awal = { produk?: string | null; jumlah?: string | null; kota?: string | null; hari?: number | null };

export function MintaPenawaran({ slug, nama, produk: daftarProduk, papan = false, awal }: { slug: string; nama: string; produk: Produk[]; papan?: boolean; awal?: Awal }) {
  // Terisi dari pencarian (S-21) bila datang dari sana.
  const q = useSearchParams();
  // Papan dari halaman Cari: diisi dari formulir pencarian yang baru diisi pembeli.
  const a: Awal = awal ?? { produk: q.get("produk"), jumlah: q.get("jumlah"), kota: q.get("kota"), hari: Number(q.get("hari")) };
  const awalProduk = daftarProduk.find((p) => p === a.produk) ?? daftarProduk[0];
  const awalHari = HARI_PILIHAN.includes(Number(a.hari)) ? Number(a.hari) : 3;
  const [produk, setProduk] = useState<Produk>(awalProduk);
  const [jumlah, setJumlah] = useState(a.jumlah ?? "");
  const [hari, setHari] = useState(awalHari);
  const [label, setLabel] = useState("");
  const [kota, setKota] = useState(a.kota ?? "");
  const [kontak, setKontak] = useState("");
  const [catatan, setCatatan] = useState("");
  const [situs, setSitus] = useState("");
  const [galat, setGalat] = useState<string[]>([]);
  const [terkirim, setTerkirim] = useState(false);
  const [jalan, mulai] = useTransition();
  const judul = useRef<HTMLHeadingElement>(null);
  const akun = useAkun();

  const kirim = () =>
    mulai(async () => {
      try {
        const isi = { produk, jumlah: Number(jumlah), hari, label, kontak, catatan, situs };
        const r = papan ? await pasangPermintaan({ ...isi, kota }) : await kirimPermintaan(slug, isi);
        if (!r.ok) {
          if ("kode" in r && r.kode === "KHUSUS_PEMBELI") return setGalat([id.app.perluMasuk.umkm]);
          if ("kode" in r && r.kode !== "TERLALU_SERING") return setGalat([id.app.perluMasuk.masukDulu]);
          return setGalat("kode" in r ? [t.galat.TERLALU_SERING] : r.galat.map((g) => t.galat[g]));
        }
        setGalat([]);
        setTerkirim(true);
        requestAnimationFrame(() => judul.current?.focus());
      } catch {
        setGalat([t.galat.umum]);
      }
    });

  if (terkirim) {
    return (
      <div role="status" className="anim-ganti grid gap-3 rounded-[var(--radius-lg)] border border-aman-line bg-aman-bg p-5">
        <h2 ref={judul} tabIndex={-1} className="flex items-center gap-2 text-[18px] font-bold text-aman outline-none">
          <CircleCheck className="size-6 text-aman-icon" aria-hidden />
          {papan ? tp.terkirimJudul : t.terkirimJudul}
        </h2>
        <p className="text-[15px]">{papan ? tp.terkirimIsi : t.terkirimIsi.replace("{b}", nama)}</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/pembeli/pesanan" className={`${tombolUtama} h-11 text-[15px]`}>{id.app.saya.lihat}</Link>
          <Link href="/cari" className={`${tombolGaris} h-11 text-[15px]`}>
            <ArrowLeft className="size-4" aria-hidden />
            {t.cariLagi}
          </Link>
        </div>
      </div>
    );
  }

  // D-26: berinteraksi dengan UMKM wajib akun pembeli.
  if (akun.status !== "pembeli") return <PerluMasukPembeli akun={akun} />;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        kirim();
      }}
      className="grid gap-4 rounded-[var(--radius-lg)] border border-line bg-surface p-5"
      aria-labelledby="judul-minta"
    >
      <div>
        <h2 id="judul-minta" className="text-[18px] font-bold">{papan ? tp.pasangJudul : t.mintaJudul}</h2>
        <p className="text-[14px] text-muted">{papan ? tp.pasangSub : t.mintaSub}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Bidang label={id.app.cari.produk} htmlFor="m-produk">
          <select id="m-produk" value={produk} onChange={(e) => setProduk(e.target.value as Produk)} className={isian}>
            {daftarProduk.map((p) => <option key={p} value={p}>{id.app.produk[p]}</option>)}
          </select>
        </Bidang>
        <Bidang label={`${id.app.cari.jumlah} (${id.app.satuan[produk]})`} htmlFor="m-jumlah">
          <input id="m-jumlah" type="number" inputMode="numeric" min={1} max={20000} value={jumlah} onChange={(e) => setJumlah(e.target.value)} className={`${isian} num`} />
        </Bidang>
        <Bidang label={id.app.cari.tanggal} htmlFor="m-hari">
          <select id="m-hari" value={hari} onChange={(e) => setHari(Number(e.target.value))} className={isian}>
            {HARI_PILIHAN.map((i) => <option key={i} value={i}>{formatTanggal(hariCari()[i])}</option>)}
          </select>
        </Bidang>
        {papan && (
          <Bidang label={tp.kota} htmlFor="m-kota">
            <select id="m-kota" value={kota} onChange={(e) => setKota(e.target.value)} className={isian}>
              <option value="">{id.app.cari.semuaKota}</option>
              <OpsiKota />
            </select>
          </Bidang>
        )}
        <Bidang label={t.label} htmlFor="m-label">
          <input id="m-label" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder={t.labelContoh} className={isian} />
        </Bidang>
      </div>
      <Bidang label={t.kontak} htmlFor="m-kontak" bantu={t.kontakBantu}>
        <input id="m-kontak" type="tel" inputMode="tel" autoComplete="tel" value={kontak} onChange={(e) => setKontak(e.target.value)} placeholder="0812 3456 7890" className={`${isian} num`} aria-describedby="m-kontak-bantu" />
      </Bidang>
      <Bidang label={`${t.catatan} ${id.app.umum.opsional}`} htmlFor="m-catatan" bantu={t.catatanBantu}>
        <textarea id="m-catatan" value={catatan} maxLength={280} rows={3} onChange={(e) => setCatatan(e.target.value)} className={`${isian} h-auto py-3`} aria-describedby="m-catatan-bantu" />
      </Bidang>
      {/* Isian jebakan untuk bot (FR-CARI-03); tersembunyi dari manusia dan pembaca layar. */}
      <input type="text" name="situs" value={situs} onChange={(e) => setSitus(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      {galat.length > 0 && (
        <ul role="alert" className="grid gap-1 rounded-xl border border-kurang-line bg-kurang-bg p-3 text-[14px] font-semibold text-kurang">
          {galat.map((g) => <li key={g}>{g}</li>)}
        </ul>
      )}
      <button type="submit" aria-disabled={jalan} className={tombolUtama}>
        {jalan ? <Detak ukuran={20} berputar /> : <Send className="size-5" aria-hidden />}
        {jalan ? t.mengirim : papan ? tp.kirim : t.kirim}
      </button>
    </form>
  );
}
