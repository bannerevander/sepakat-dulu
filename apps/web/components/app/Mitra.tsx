"use client";

import { useEffect, useState } from "react";
import { Copy, Handshake, Plus } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, Kabar, Kartu, KepalaHalaman, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { apiPemasok } from "@/lib/api";
import { useAkun } from "@/lib/akun";
import { hariCari, hariIniWib, PRODUK_SEKTOR } from "@/lib/cari/umum";
import { formatAngka, formatRupiah, formatTanggal } from "@/lib/format";
import type { HasilMitra, TawaranMitra } from "@/server/kontrak-pemasok";

const t = id.app.mitra;
const slot = (x: Pick<TawaranMitra, "tanggalSiap" | "slotSiap">) => `${formatTanggal(x.tanggalSiap)} ${x.slotSiap === "sebelum_produksi" ? id.app.umum.pagi : id.app.umum.sore}`;

export function Mitra() {
  const akun = useAkun();
  const usaha = akun.status === "ada" ? akun.usaha : null;
  // QA-07: pilihan tanggal = 10 hari kerja ke depan dari "hari ini" usaha; nama usaha & satuan dari akun.
  const hari = hariCari(usaha?.hariIni ?? hariIniWib());
  const namaUsaha = usaha?.nama ?? "";
  const produk = usaha?.produkUtama ?? PRODUK_SEKTOR[usaha?.sektor ?? "konveksi"][0];
  const satuan = (id.app.satuan as Record<string, string>)[produk] ?? "";
  const batch = usaha?.batch && usaha.batch > 0 ? usaha.batch : 20;
  const [daftar, setDaftar] = useState<TawaranMitra[] | null>(null);
  const [buka, setBuka] = useState(false);
  const [nama, setNama] = useState("");
  const [jumlah, setJumlah] = useState(batch * 3);
  const [siap, setSiap] = useState(hari[3]);
  const [harga, setHarga] = useState(28_000);
  const [berlaku, setBerlaku] = useState(hari[4]);
  const [galat, setGalat] = useState("");
  const [kabar, setKabar] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const muat = () => apiPemasok<HasilMitra>("/api/mitra").then((r) => setDaftar(r.tawaran));
  useEffect(() => {
    apiPemasok<HasilMitra>("/api/mitra").then((r) => setDaftar(r.tawaran)).catch(() => setKabar(id.app.pesanan.gagal));
  }, []);

  const pesan = (x: TawaranMitra) =>
    t.pesan.replace("{nama}", x.namaSamaran).replace("{n}", formatAngka(x.jumlah)).replace("{siap}", slot(x)).replace("{harga}", formatRupiah(x.hargaPerUnit)).replace("{berlaku}", formatTanggal(x.berlakuSampai)).replace("{usaha}", namaUsaha).replaceAll("{s}", satuan);

  const salin = async (x: TawaranMitra) => {
    try {
      await navigator.clipboard.writeText(pesan(x));
      setKabar(id.app.umum.disalin);
    } catch {
      setKabar("");
    }
  };

  const simpan = async () => {
    if (!nama.trim()) return setGalat(t.namaKosong);
    setSibuk(true);
    try {
      await apiPemasok("/api/mitra", {
        method: "POST",
        json: { namaSamaran: nama.trim(), jumlah, tanggalSiap: siap, slotSiap: "setelah_produksi", hargaPerUnit: harga, berlakuSampai: berlaku },
      });
      await muat();
      setBuka(false);
      setNama("");
      setGalat("");
      setKabar(t.tersimpan);
    } catch {
      setKabar(id.app.pesanan.gagal);
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="grid max-w-[880px] gap-6">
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
        {!daftar && <p role="status" className="flex items-center gap-2 px-5 pb-5 text-[15px] text-muted"><Detak ukuran={20} berputar />{id.app.pesanan.memuat}</p>}
        {daftar?.length === 0 && <p className="px-5 pb-5 text-[15px] text-muted">{t.kosong}</p>}
        <ul>
          {daftar?.map((x) => (
            <li key={x.id} className="grid gap-2 border-t border-line px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <Handshake className="size-5 text-primary" aria-hidden />
                <b className="text-[16px]">{x.namaSamaran}</b>
                <span className="num ml-auto text-[13px] text-muted">
                  {x.terpakai ? t.terpakai.replace("{n}", String(x.terpakai)).replace("{m}", String(x.jumlah)) : t.belumDipakai}
                </span>
              </div>
              <dl className="num grid gap-1 text-[14px] sm:grid-cols-2">
                <div className="flex gap-2"><dt className="w-[120px] shrink-0 text-muted">{t.jumlah}</dt><dd className="font-semibold">{formatAngka(x.jumlah)} {satuan}</dd></div>
                <div className="flex gap-2"><dt className="w-[120px] shrink-0 text-muted">{t.siap}</dt><dd>{slot(x)}</dd></div>
                <div className="flex gap-2"><dt className="w-[120px] shrink-0 text-muted">{t.harga.replace("{s}", satuan)}</dt><dd>{formatRupiah(x.hargaPerUnit)}</dd></div>
                <div className="flex gap-2"><dt className="w-[120px] shrink-0 text-muted">{t.berlaku}</dt><dd>{formatTanggal(x.berlakuSampai)}</dd></div>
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
            <input id="m-nama" value={nama} maxLength={100} onChange={(e) => setNama(e.target.value)} className={isian} aria-invalid={!!galat} />
          </Bidang>
          <div className="grid gap-4 sm:grid-cols-2">
            <Bidang label={t.jumlah}>
              <IsianAngka nilai={jumlah} ubah={setJumlah} label={t.jumlah} satuan={satuan} langkah={batch} min={batch} max={100000} />
            </Bidang>
            <Bidang label={t.harga.replace("{s}", satuan)}>
              <IsianAngka nilai={harga} ubah={setHarga} label={t.harga.replace("{s}", satuan)} awalan="Rp" langkah={1000} max={1_000_000} />
            </Bidang>
            <Bidang label={t.siap} htmlFor="m-siap">
              <select id="m-siap" value={siap} onChange={(e) => setSiap(e.target.value)} className={isian}>
                {hari.map((h) => <option key={h} value={h}>{formatTanggal(h)} {id.app.umum.sore}</option>)}
              </select>
            </Bidang>
            <Bidang label={t.berlaku} htmlFor="m-berlaku">
              <select id="m-berlaku" value={berlaku} onChange={(e) => setBerlaku(e.target.value)} className={isian}>
                {hari.map((h) => <option key={h} value={h}>{formatTanggal(h)}</option>)}
              </select>
            </Bidang>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={simpan} aria-disabled={sibuk} className={tombolUtama}>{sibuk && <Detak ukuran={20} berputar />}{t.simpan}</button>
            <button type="button" onClick={() => setBuka(false)} className={tombolGaris}>{id.app.umum.batal}</button>
          </div>
        </Kartu>
      )}

      <div className="grid gap-2 rounded-xl bg-sunken p-4 text-[13px] text-muted">
        <p>{t.label.replace("{usaha}", namaUsaha)}</p>
        <p>{t.sekaliPakai}</p>
      </div>
      <Kabar teks={kabar} galat={kabar === id.app.pesanan.gagal} />
    </div>
  );
}
