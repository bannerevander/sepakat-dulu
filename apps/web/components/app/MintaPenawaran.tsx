"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, CircleCheck, Send } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { kirimPermintaan } from "@/app/cari/aksi";
import { HARI_CARI, HARI_PILIHAN, type Produk } from "@/lib/cari/umum";
import { ubahDemo } from "@/lib/demo/state";
import { formatTanggal } from "@/lib/format";

const t = id.app.bengkel;

export function MintaPenawaran({ slug, nama, produk: daftarProduk }: { slug: string; nama: string; produk: Produk[] }) {
  // Terisi dari pencarian (S-21) bila datang dari sana.
  const q = useSearchParams();
  const awalProduk = daftarProduk.find((p) => p === q.get("produk")) ?? daftarProduk[0];
  const awalHari = HARI_PILIHAN.includes(Number(q.get("hari"))) ? Number(q.get("hari")) : 3;
  const [produk, setProduk] = useState<Produk>(awalProduk);
  const [jumlah, setJumlah] = useState(q.get("jumlah") ?? "");
  const [hari, setHari] = useState(awalHari);
  const [label, setLabel] = useState("");
  const [kontak, setKontak] = useState("");
  const [catatan, setCatatan] = useState("");
  const [situs, setSitus] = useState("");
  const [galat, setGalat] = useState<string[]>([]);
  const [terkirim, setTerkirim] = useState(false);
  const [jalan, mulai] = useTransition();
  const judul = useRef<HTMLHeadingElement>(null);
  const demoKotak = slug === "konveksi-medan-a";

  const kirim = () =>
    mulai(async () => {
      try {
        const r = await kirimPermintaan(slug, { produk, jumlah: Number(jumlah), hari, label, kontak, catatan, situs });
        if (!r.ok) return setGalat("kode" in r ? [t.galat.TERLALU_SERING] : r.galat.map((g) => t.galat[g]));
        setGalat([]);
        setTerkirim(true);
        if (demoKotak) ubahDemo({ permintaan: { label: label.trim(), produk, jumlah: Number(jumlah), hari } });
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
          {t.terkirimJudul}
        </h2>
        <p className="text-[15px]">{t.terkirimIsi.replace("{b}", nama)}</p>
        {demoKotak && <p className="text-[13px] text-muted">{t.demoKotak}</p>}
        <div className="flex flex-wrap gap-2">
          {demoKotak && (
            <Link href="/beranda" className={`${tombolUtama} h-11 text-[15px]`}>
              {t.keKotak}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
          <Link href="/cari" className={`${tombolGaris} h-11 text-[15px]`}>
            <ArrowLeft className="size-4" aria-hidden />
            {t.cariLagi}
          </Link>
        </div>
      </div>
    );
  }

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
        <h2 id="judul-minta" className="text-[18px] font-bold">{t.mintaJudul}</h2>
        <p className="text-[14px] text-muted">{t.mintaSub}</p>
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
            {HARI_PILIHAN.map((i) => <option key={i} value={i}>{formatTanggal(HARI_CARI[i])}</option>)}
          </select>
        </Bidang>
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
        {jalan ? t.mengirim : t.kirim}
      </button>
    </form>
  );
}
