"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ExternalLink, ShieldCheck } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, Kabar, Kartu, KepalaHalaman, isian, tombolUtama } from "@/components/ui/dasar";
import { KOTA, PRODUK, type Produk } from "@/lib/cari/umum";
import { apiPemasok } from "@/lib/api";
import { useAkun } from "@/lib/akun";

const t = id.app.profilPublik;

type Profil = { slug: string; tampil: boolean; nama: string; kota: string; produk: Produk[]; minimum: number; deskripsi: string };

// S-23 (FR-CARI-01): profil publik usaha sendiri, disimpan lewat PUT /api/profil-publik.
export function ProfilPublikSaya() {
  const akun = useAkun();
  const [slug, setSlug] = useState("");
  const [tampil, setTampil] = useState(true);
  // null = belum diisi: tampilkan nama usaha sebagai nama tampil awal.
  const [isiNama, setNama] = useState<string | null>(null);
  const nama = isiNama ?? (akun.status === "ada" ? akun.usaha.nama : "");
  const [kota, setKota] = useState<string>(KOTA[0]);
  const [produk, setProduk] = useState<Produk[]>([]);
  const [deskripsi, setDeskripsi] = useState("");
  const [minimum, setMinimum] = useState(0);
  const [kabar, setKabar] = useState("");
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    apiPemasok<Profil | null>("/api/profil-publik")
      .then((p) => {
        if (!p) return;
        setSlug(p.slug);
        setTampil(p.tampil);
        setNama(p.nama);
        setKota(p.kota);
        setProduk(p.produk);
        setDeskripsi(p.deskripsi);
        setMinimum(p.minimum);
      })
      .catch(() => setKabar(t.galatSimpan));
  }, []);

  const simpan = async () => {
    setSibuk(true);
    try {
      const r = await apiPemasok<{ slug: string }>("/api/profil-publik", { method: "PUT", json: { tampil, nama: nama.trim(), kota, produk, minimum, deskripsi: deskripsi.trim() } });
      setSlug(r.slug);
      setKabar(t.tersimpan);
    } catch {
      setKabar(t.galatSimpan);
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-[640px] gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />
      <Kartu className="grid gap-5">
        <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3">
          <span>
            <span className="block font-semibold">{t.tampil}</span>
            <span className="block text-[13px] text-muted">{t.tampilKet}</span>
          </span>
          <input type="checkbox" role="switch" checked={tampil} onChange={(e) => setTampil(e.target.checked)} className="size-6 shrink-0 accent-[var(--primary)]" />
        </label>
        <Bidang label={t.nama} htmlFor="p-nama" bantu={t.namaBantu}>
          <input id="p-nama" value={nama} maxLength={60} onChange={(e) => setNama(e.target.value)} className={isian} />
        </Bidang>
        <Bidang label={t.kota} htmlFor="p-kota">
          <select id="p-kota" value={kota} onChange={(e) => setKota(e.target.value)} className={isian}>
            {KOTA.map((k) => <option key={k}>{k}</option>)}
          </select>
        </Bidang>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[15px] font-semibold">{t.produk}</legend>
          {PRODUK.map((p) => (
            <label key={p} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={produk.includes(p)}
                onChange={(e) => setProduk(e.target.checked ? [...produk, p] : produk.filter((x) => x !== p))}
                className="size-5 accent-[var(--primary)]"
              />
              {id.app.produk[p]}
            </label>
          ))}
        </fieldset>
        <Bidang label={t.minimum}>
          <div className="max-w-[280px]">
            <IsianAngka nilai={minimum} ubah={setMinimum} label={t.minimum} langkah={10} max={10000} />
          </div>
        </Bidang>
        <Bidang label={t.deskripsi} htmlFor="p-desk">
          <input id="p-desk" value={deskripsi} maxLength={120} onChange={(e) => setDeskripsi(e.target.value)} className={isian} />
        </Bidang>
        <p className="flex gap-2 rounded-xl bg-sunken p-3 text-[13px]">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-aman-icon" aria-hidden />
          {t.privasi}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" aria-disabled={sibuk} onClick={() => !sibuk && simpan()} className={tombolUtama}>{t.simpan}</button>
          {slug && tampil ? (
            <Link href={`/bengkel/${slug}`} className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
              {t.lihat}
              <ExternalLink className="size-3.5" aria-hidden />
            </Link>
          ) : (
            <span className="text-[13px] text-muted">{t.belumSimpan}</span>
          )}
        </div>
        <Kabar teks={kabar} />
      </Kartu>
    </div>
  );
}
