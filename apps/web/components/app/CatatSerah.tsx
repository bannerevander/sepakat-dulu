"use client";

import { useState } from "react";
import { CircleCheck, PackageCheck, TriangleExclamationPoint } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, Kartu, isian, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { apiPemasok } from "@/lib/api";
import { formatAngka, formatTanggal } from "@/lib/format";
import type { RealisasiTenggat, SlotTenggat } from "@/server/kontrak";

const t = id.app.serah;
type Tenggat = SlotTenggat & { jumlah: number };
const slot = (s: SlotTenggat) => `${formatTanggal(s.tanggal, true)} ${s.batas === "sebelum_produksi" ? id.app.umum.pagi : id.app.umum.sore}`;
// Tepat = jumlah ≥ janji dan siap tidak melewati batas tenggat (tanggal + pagi/sore).
const tepat = (j: Tenggat, r: RealisasiTenggat) =>
  r.jumlah >= j.jumlah && (r.tanggal < j.tanggal || (r.tanggal === j.tanggal && (r.batas === "sebelum_produksi" || j.batas === "setelah_produksi")));

/** FR-REAL-01: catat serah terima per tenggat setelah janji dikunci; mengisi angka "janji ditepati". */
export function CatatSerah({ idPenawaran, tenggat, realisasi, satuan, selesai }: { idPenawaran: string; tenggat: Tenggat[]; realisasi: RealisasiTenggat[]; satuan: string; selesai: () => Promise<unknown> }) {
  const belum = tenggat.findIndex((_, i) => !realisasi.some((r) => r.urutan === i + 1));
  const [urutan, setUrutan] = useState(Math.max(0, belum));
  const j = tenggat[urutan];
  const [jumlah, setJumlah] = useState(j?.jumlah ?? 0);
  const [tanggal, setTanggal] = useState(j?.tanggal ?? "");
  const [batas, setBatas] = useState<SlotTenggat["batas"]>(j?.batas ?? "setelah_produksi");
  const [alasan, setAlasan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");

  const pilih = (i: number) => {
    setUrutan(i);
    setJumlah(tenggat[i].jumlah);
    setTanggal(tenggat[i].tanggal);
    setBatas(tenggat[i].batas);
    setAlasan("");
  };
  const selisih = !!j && !tepat(j, { urutan: urutan + 1, jumlah, tanggal, batas, alasan: null });

  const simpan = async () => {
    if (!j || sibuk) return;
    if (selisih && !alasan) return setGalat(t.alasanWajib);
    setSibuk(true);
    setGalat("");
    try {
      await apiPemasok(`/api/penawaran/${idPenawaran}/realisasi`, { method: "POST", json: { urutan: urutan + 1, jumlah, tanggal, batas, alasan: alasan || null } });
      await selesai();
      const lanjut = tenggat.findIndex((_, i) => i !== urutan && !realisasi.some((r) => r.urutan === i + 1));
      if (lanjut >= 0) pilih(lanjut);
    } catch {
      setGalat(id.app.pesanan.gagal);
    } finally {
      setSibuk(false);
    }
  };

  return (
    <Kartu className="grid gap-4">
      <h2 className="flex items-center gap-2 text-[17px] font-bold"><PackageCheck className="size-5 text-primary" aria-hidden />{t.judul}</h2>
      <ul className="grid gap-2 text-[14px]">
        {tenggat.map((x, i) => {
          const r = realisasi.find((y) => y.urutan === i + 1);
          return (
            <li key={i} className="grid gap-0.5 rounded-xl border border-line px-3 py-2">
              <span className="num font-semibold">{t.tenggatKe.replace("{n}", String(i + 1))} · {formatAngka(x.jumlah)} {satuan} · {slot(x)}</span>
              {r ? (
                <span className={`num inline-flex items-center gap-1.5 text-[13px] font-semibold ${tepat(x, r) ? "text-aman" : "text-rawan"}`}>
                  {tepat(x, r) ? <CircleCheck className="size-4 text-aman-icon" aria-hidden /> : <TriangleExclamationPoint className="size-4 text-rawan-icon" aria-hidden />}
                  {(tepat(x, r) ? t.tepat : t.meleset).replace("{n}", formatAngka(r.jumlah)).replace("{s}", satuan).replace("{t}", slot(r))}
                </span>
              ) : (
                <span className="text-[13px] text-muted">{t.belum}</span>
              )}
            </li>
          );
        })}
      </ul>
      {j && (
        <div className="grid gap-3 border-t border-line pt-4">
          {tenggat.length > 1 && (
            <Bidang label={t.pilihTenggat} htmlFor="s-urutan">
              <select id="s-urutan" value={urutan} onChange={(e) => pilih(Number(e.target.value))} className={isian}>
                {tenggat.map((x, i) => <option key={i} value={i}>{t.tenggatKe.replace("{n}", String(i + 1))} · {slot(x)}</option>)}
              </select>
            </Bidang>
          )}
          <Bidang label={t.jumlah}>
            <IsianAngka nilai={jumlah} ubah={setJumlah} label={t.jumlah} satuan={satuan} max={1_000_000} />
          </Bidang>
          <div className="grid gap-3 sm:grid-cols-2">
            <Bidang label={t.tanggal} htmlFor="s-tanggal">
              <input id="s-tanggal" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className={isian} />
            </Bidang>
            <Bidang label={t.waktu} htmlFor="s-batas">
              <select id="s-batas" value={batas} onChange={(e) => setBatas(e.target.value as SlotTenggat["batas"])} className={isian}>
                <option value="sebelum_produksi">{id.app.umum.pagi}</option>
                <option value="setelah_produksi">{id.app.umum.sore}</option>
              </select>
            </Bidang>
          </div>
          {selisih && (
            <Bidang label={t.alasan} htmlFor="s-alasan">
              <select id="s-alasan" value={alasan} onChange={(e) => setAlasan(e.target.value)} className={isian}>
                <option value="">{t.pilihAlasan}</option>
                {Object.entries(t.alasanIsi).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Bidang>
          )}
          {galat && <p role="alert" className="text-[14px] font-semibold text-kurang">{galat}</p>}
          <button type="button" onClick={simpan} aria-disabled={sibuk} className={`${tombolUtama} w-full`}>
            {sibuk ? <Detak ukuran={20} berputar /> : <PackageCheck className="size-5" aria-hidden />}
            {t.simpan}
          </button>
        </div>
      )}
    </Kartu>
  );
}
