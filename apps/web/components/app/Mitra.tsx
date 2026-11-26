"use client";

import { useState } from "react";
import { Copy, Handshake, Plus } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, Kabar, Kartu, KepalaHalaman, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { HARI_KDEMO } from "@/lib/demo/mesin";
import { formatAngka, formatRupiah, formatTanggal } from "@/lib/format";

const t = id.app.mitra;
interface Tawaran { nama: string; jumlah: number; siap: string; harga: number; berlaku: string; terpakai: number }

// [Data simulasi]. shortcut: daftar di memori halaman; disimpan di tabel tawaran_mitra setelah DB siap (FR-NET-00).
const AWAL: Tawaran[] = [{ nama: "Konveksi Binjai-B", jumlah: 100, siap: HARI_KDEMO[3], harga: 28_000, berlaku: HARI_KDEMO[2], terpakai: 0 }];

export function Mitra() {
  const [daftar, setDaftar] = useState(AWAL);
  const [buka, setBuka] = useState(false);
  const [nama, setNama] = useState("");
  const [jumlah, setJumlah] = useState(60);
  const [siap, setSiap] = useState(HARI_KDEMO[3]);
  const [harga, setHarga] = useState(28_000);
  const [berlaku, setBerlaku] = useState(HARI_KDEMO[2]);
  const [galat, setGalat] = useState("");
  const [kabar, setKabar] = useState("");

  const pesan = (x: Tawaran) =>
    t.pesan
      .replace("{nama}", x.nama)
      .replace("{n}", formatAngka(x.jumlah))
      .replace("{siap}", `${formatTanggal(x.siap)} ${id.app.umum.sore}`)
      .replace("{harga}", formatRupiah(x.harga))
      .replace("{berlaku}", formatTanggal(x.berlaku));

  const salin = async (x: Tawaran) => {
    try {
      await navigator.clipboard.writeText(pesan(x));
      setKabar(id.app.umum.disalin);
    } catch {
      setKabar("");
    }
  };

  const simpan = () => {
    if (!nama.trim()) return setGalat(t.namaBantu);
    setDaftar([{ nama: nama.trim(), jumlah, siap, harga, berlaku, terpakai: 0 }, ...daftar]);
    setBuka(false);
    setNama("");
    setGalat("");
    setKabar(t.tersimpan);
  };

  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />

      <Kartu rapat className="grid gap-3">
        <div className="flex items-center justify-between gap-3 px-5 pt-5">
          <h2 className="text-[17px] font-bold">{t.daftar}</h2>
          {!buka && (
            <button type="button" onClick={() => setBuka(true)} className={`${tombolGaris} h-11 text-[14px]`}>
              <Plus className="size-4" aria-hidden />
              {t.tambah}
            </button>
          )}
        </div>
        {daftar.length === 0 && <p className="px-5 pb-5 text-[15px] text-muted">{t.kosong}</p>}
        <ul>
          {daftar.map((x, i) => (
            <li key={`${x.nama}-${i}`} className="grid gap-2 border-t border-line px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <Handshake className="size-5 text-primary" aria-hidden />
                <b className="text-[16px]">{x.nama}</b>
                <span className="num ml-auto text-[13px] text-muted">
                  {x.terpakai ? t.terpakai.replace("{n}", String(x.terpakai)).replace("{m}", String(x.jumlah)) : t.belumDipakai}
                </span>
              </div>
              <dl className="num grid gap-1 text-[14px] sm:grid-cols-2">
                <div className="flex gap-2"><dt className="w-[120px] shrink-0 text-muted">{t.jumlah}</dt><dd className="font-semibold">{formatAngka(x.jumlah)} {id.umum.tas}</dd></div>
                <div className="flex gap-2"><dt className="w-[120px] shrink-0 text-muted">{t.siap}</dt><dd>{formatTanggal(x.siap)} {id.app.umum.sore}</dd></div>
                <div className="flex gap-2"><dt className="w-[120px] shrink-0 text-muted">{t.harga}</dt><dd>{formatRupiah(x.harga)}</dd></div>
                <div className="flex gap-2"><dt className="w-[120px] shrink-0 text-muted">{t.berlaku}</dt><dd>{formatTanggal(x.berlaku)}</dd></div>
              </dl>
              <button type="button" onClick={() => salin(x)} className="inline-flex h-11 w-fit items-center gap-2 rounded-xl text-[14px] font-semibold text-primary hover:underline">
                <Copy className="size-4" aria-hidden />
                {t.kabari}
              </button>
            </li>
          ))}
        </ul>
      </Kartu>

      {buka && (
        <Kartu className="anim-ganti grid gap-4">
          <h2 className="text-[17px] font-bold">{t.tambah}</h2>
          <Bidang label={t.nama} htmlFor="m-nama" bantu={t.namaBantu} galat={galat}>
            <input id="m-nama" value={nama} onChange={(e) => setNama(e.target.value)} className={isian} aria-invalid={!!galat} />
          </Bidang>
          <div className="grid gap-4 sm:grid-cols-2">
            <Bidang label={t.jumlah}>
              <IsianAngka nilai={jumlah} ubah={setJumlah} label={t.jumlah} satuan={id.umum.tas} langkah={20} min={20} max={1000} />
            </Bidang>
            <Bidang label={t.harga}>
              <IsianAngka nilai={harga} ubah={setHarga} label={t.harga} satuan="Rp" langkah={1000} max={1_000_000} />
            </Bidang>
            <Bidang label={t.siap} htmlFor="m-siap">
              <select id="m-siap" value={siap} onChange={(e) => setSiap(e.target.value)} className={isian}>
                {HARI_KDEMO.map((h) => <option key={h} value={h}>{formatTanggal(h)} {id.app.umum.sore}</option>)}
              </select>
            </Bidang>
            <Bidang label={t.berlaku} htmlFor="m-berlaku">
              <select id="m-berlaku" value={berlaku} onChange={(e) => setBerlaku(e.target.value)} className={isian}>
                {HARI_KDEMO.map((h) => <option key={h} value={h}>{formatTanggal(h)}</option>)}
              </select>
            </Bidang>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={simpan} className={tombolUtama}>{t.simpan}</button>
            <button type="button" onClick={() => setBuka(false)} className={tombolGaris}>{id.app.umum.batal}</button>
          </div>
        </Kartu>
      )}

      <div className="grid gap-2 rounded-xl bg-sunken p-4 text-[13px] text-muted">
        <p>{t.label}</p>
        <p>{t.sekaliPakai}</p>
      </div>
      <Kabar teks={kabar} />
    </div>
  );
}
