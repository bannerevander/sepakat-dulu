"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ExternalLink, ImagePlus, ShieldCheck, Trash2 } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, Kabar, Kartu, KepalaHalaman, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { GambarUsaha } from "./GambarUsaha";
import { TabPengaturan } from "./TabPengaturan";
import { PRODUK_SEKTOR, type Produk } from "@/lib/cari/umum";
import { OpsiKota } from "@/components/ui/OpsiKota";
import { apiPemasok } from "@/lib/api";
import { useAkun } from "@/lib/akun";

const t = id.app.profilPublik;

type Profil = { slug: string; tampil: boolean; nama: string; kota: string; alamat: string; produk: Produk[]; minimum: number; deskripsi: string; foto: number | null };

// Diperkecil di browser (maks. 1200×900) agar unggahan ringan di HP dan di bawah batas server 300 KB.
async function perkecil(berkas: File): Promise<Blob> {
  const gambar = await createImageBitmap(berkas);
  const skala = Math.min(1, 1200 / gambar.width, 900 / gambar.height);
  const kanvas = document.createElement("canvas");
  kanvas.width = Math.round(gambar.width * skala);
  kanvas.height = Math.round(gambar.height * skala);
  kanvas.getContext("2d")!.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
  const jadi = (jenis: string, mutu: number) => new Promise<Blob | null>((r) => kanvas.toBlob(r, jenis, mutu));
  for (const mutu of [0.82, 0.7, 0.55, 0.4]) {
    const webp = await jadi("image/webp", mutu);
    // Peramban tanpa encoder WebP mengembalikan PNG; pakai JPEG.
    const blob = webp?.type === "image/webp" ? webp : await jadi("image/jpeg", mutu);
    if (blob && blob.size <= 290_000) return blob;
  }
  throw new Error("TERLALU_BESAR");
}

// S-23 (FR-CARI-01): profil publik usaha sendiri, disimpan lewat PUT /api/profil-publik.
export function ProfilPublikSaya() {
  const akun = useAkun();
  const [slug, setSlug] = useState("");
  // FR-CARI-01: profil baru tersembunyi sampai pemilik menyalakannya.
  const [tampil, setTampil] = useState(false);
  // null = belum diisi: tampilkan nama usaha sebagai nama tampil awal.
  const [isiNama, setNama] = useState<string | null>(null);
  const nama = isiNama ?? (akun.status === "ada" ? akun.usaha.nama : "");
  const [kota, setKota] = useState<string>("Medan");
  const [alamat, setAlamat] = useState("");
  const [produk, setProduk] = useState<Produk[]>([]);
  const [deskripsi, setDeskripsi] = useState("");
  const [minimum, setMinimum] = useState(0);
  const [kabar, setKabar] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [foto, setFoto] = useState<number | null>(null);
  const [pratinjau, setPratinjau] = useState("");

  useEffect(() => {
    apiPemasok<Profil | null>("/api/profil-publik")
      .then((p) => {
        if (!p) return;
        setSlug(p.slug);
        setFoto(p.foto);
        setTampil(p.tampil);
        setNama(p.nama);
        setKota(p.kota);
        setAlamat(p.alamat);
        setProduk(p.produk);
        setDeskripsi(p.deskripsi);
        setMinimum(p.minimum);
      })
      .catch(() => setKabar(t.galatSimpan));
  }, []);

  const unggah = async (berkas: File | undefined) => {
    if (!berkas) return;
    setSibuk(true);
    try {
      const blob = await perkecil(berkas);
      const r = await apiPemasok<{ versi: number }>("/api/profil-publik/foto", { method: "PUT", body: blob });
      setFoto(r.versi);
      setPratinjau(URL.createObjectURL(blob));
      setKabar(t.fotoTersimpan);
    } catch {
      setKabar(t.fotoGagal);
    } finally {
      setSibuk(false);
    }
  };

  const hapus = async () => {
    setSibuk(true);
    try {
      await apiPemasok("/api/profil-publik/foto", { method: "DELETE" });
      setFoto(null);
      setPratinjau("");
      setKabar(t.fotoTerhapus);
    } catch {
      setKabar(t.fotoGagal);
    } finally {
      setSibuk(false);
    }
  };

  const sektor = akun.status === "ada" && akun.usaha.sektor === "percetakan" ? "percetakan" : "konveksi";

  const simpan = async () => {
    setSibuk(true);
    try {
      const r = await apiPemasok<{ slug: string }>("/api/profil-publik", { method: "PUT", json: { tampil, nama: nama.trim(), kota, alamat: alamat.trim(), produk, minimum, deskripsi: deskripsi.trim() } });
      setSlug(r.slug);
      setKabar(t.tersimpan);
    } catch {
      setKabar(t.galatSimpan);
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="grid max-w-[880px] gap-6">
      <KepalaHalaman judul={id.app.nav.pengaturan} sub={t.sub} />
      <TabPengaturan aktif="profil" />
      <Kartu className="grid gap-4">
        <div className="grid gap-1">
          <p className="text-[15px] font-semibold">{t.foto}</p>
          <p id="p-foto-bantu" className="text-[13px] text-muted">{t.fotoBantu}</p>
        </div>
        <div className="max-w-[480px] overflow-hidden rounded-[var(--radius-md)] border border-line">
          {pratinjau ? (
            // eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal (blob:) sebelum muat ulang.
            <img src={pratinjau} alt={t.fotoAlt.replace("{nama}", nama)} className="aspect-[4/3] w-full object-cover" />
          ) : (
            <GambarUsaha slug={slug} foto={foto} src={foto ? `/api/profil-publik/foto?v=${foto}` : undefined} sektor={sektor} nama={nama} />
          )}
        </div>
        {!foto && <p className="text-[13px] text-muted">{t.fotoKosong}</p>}
        <div className="flex flex-wrap gap-2">
          <label className={`${tombolGaris} h-11 cursor-pointer text-[15px] has-[:focus-visible]:outline has-[:focus-visible]:outline-2`}>
            <ImagePlus className="size-4" aria-hidden />
            {foto ? t.gantiFoto : t.pilihFoto}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={sibuk} aria-describedby="p-foto-bantu" onChange={(e) => unggah(e.target.files?.[0])} />
          </label>
          {foto && (
            <button type="button" aria-disabled={sibuk} onClick={() => !sibuk && hapus()} className={`${tombolGaris} h-11 text-[15px]`}>
              <Trash2 className="size-4" aria-hidden />
              {t.hapusFoto}
            </button>
          )}
        </div>
      </Kartu>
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
            <OpsiKota />
          </select>
        </Bidang>
        <Bidang label={t.alamat} htmlFor="p-alamat" bantu={t.alamatBantu}>
          <textarea id="p-alamat" value={alamat} maxLength={300} rows={3} onChange={(e) => setAlamat(e.target.value)} placeholder={id.app.mulai.alamatContoh} className={`${isian.replace("h-12", "min-h-24")} py-2.5`} />
        </Bidang>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[15px] font-semibold">{t.produk}</legend>
          {PRODUK_SEKTOR[sektor].map((p) => (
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
        <Kabar teks={kabar} galat={[t.galatSimpan, t.fotoGagal].includes(kabar)} />
      </Kartu>
    </div>
  );
}
