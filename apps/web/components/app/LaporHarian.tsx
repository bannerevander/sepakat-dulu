"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck, ClipboardCheck, TriangleExclamationPoint } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, Kabar, Kartu, KepalaHalaman, Segmen, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { DaftarPeringatan } from "./DaftarPeringatan";
import { apiPemasok } from "@/lib/api";
import { useAkun } from "@/lib/akun";
import { formatAngka, formatTanggal } from "@/lib/format";
import { PRODUK_SEKTOR, type Produk } from "@/lib/cari/umum";
import type { HasilKapasitas } from "@/server/kontrak-pemasok";

const t = id.app.lapor;
const CHIP = [0, 30, 60, 120];
type Tahap = HasilKapasitas["tahap"][number];

export function LaporHarian() {
  // Laporan untuk "hari ini" workspace; rencana = kapasitas normal hari itu.
  const akun = useAkun();
  const usaha = akun.status === "ada" ? akun.usaha : null;
  // QA-08: tanggal laporan = "hari ini" workspace, boleh diganti ke 6 hari sebelumnya untuk laporan susulan.
  const pilihanTanggal = usaha ? Array.from({ length: 7 }, (_, i) => {
    const d = new Date(usaha.hariIni + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - i);
    return d.toISOString().slice(0, 10);
  }) : [];
  const [tanggalPilih, setTanggal] = useState<string | null>(null);
  const tanggal = tanggalPilih ?? usaha?.hariIni ?? null;
  const pilihanProduk = PRODUK_SEKTOR[usaha?.sektor ?? "konveksi"];
  const [produk, setProduk] = useState<Produk>(() => pilihanProduk.find((p) => p === usaha?.produkUtama) ?? pilihanProduk[0]);
  const [daftar, setDaftar] = useState<Tahap[] | null>(null);
  const [kunci, setKunci] = useState("jahit");
  const [aktual, setAktual] = useState(0);
  const [menit, setMenit] = useState(0);
  const [sibuk, setSibuk] = useState(false);
  const [kabar, setKabar] = useState("");
  const [tersimpan, setTersimpan] = useState<{ nama: string; selisih: number; menit: number } | null>(null);
  const judulHasil = useRef<HTMLHeadingElement>(null);

  const rencanaDari = (x?: Tahap) => x?.sel[0]?.kapasitasNormal ?? 0;
  useEffect(() => {
    if (!tanggal) return;
    apiPemasok<HasilKapasitas>(`/api/kapasitas?dari=${tanggal}&hari=1`)
      .then((r) => {
        setDaftar(r.tahap);
        setAktual(rencanaDari(r.tahap.find((x) => x.kunci === "jahit") ?? r.tahap[0]));
      })
      .catch(() => setKabar(id.app.pesanan.gagal));
  }, [tanggal]);

  const tahap = daftar?.find((x) => x.kunci === kunci) ?? daftar?.[0];
  const rencana = rencanaDari(tahap);

  // FR-REAL-03: setelah laporan tersimpan, janji aktif diuji ulang (DaftarPeringatan di layar hasil).
  const simpan = async () => {
    if (!tahap || !tanggal) return;
    setSibuk(true);
    try {
      await apiPemasok("/api/lapor-harian", {
        method: "POST",
        json: { idTahap: tahap.idTahap, tanggal, keluargaProduk: produk, rencana, aktualLolosQc: aktual, menitLembur: menit },
      });
      setTersimpan({ nama: tahap.nama, selisih: aktual - rencana, menit });
      requestAnimationFrame(() => judulHasil.current?.focus());
    } catch {
      setKabar(t.gagal);
    } finally {
      setSibuk(false);
    }
  };

  if (tersimpan) {
    const kurang = tersimpan.selisih < 0;
    return (
      <div className="grid max-w-[720px] gap-6">
        <KepalaHalaman judul={t.judul} />
        <Kartu className="anim-ganti grid gap-3">
          <h2 ref={judulHasil} tabIndex={-1} className="flex items-center gap-2 text-[19px] font-bold text-aman outline-none">
            <CircleCheck className="size-6 text-aman-icon" aria-hidden />
            {t.tersimpan.replace("{t}", tersimpan.nama)}
          </h2>
          <p className={`flex gap-2 rounded-xl p-3 text-[14px] ${kurang ? "border border-rawan-line bg-rawan-bg text-rawan" : "bg-background"}`}>
            {kurang && <TriangleExclamationPoint className="mt-0.5 size-5 shrink-0 text-rawan-icon" aria-hidden />}
            {kurang
              ? t.kurangIsi.replace("{t}", tersimpan.nama).replace("{n}", formatAngka(-tersimpan.selisih)).replace("{s}", tahap?.satuan ?? "")
              : tersimpan.selisih > 0
                ? t.lebihIsi.replace("{n}", formatAngka(tersimpan.selisih)).replace("{s}", tahap?.satuan ?? "")
                : t.sesuaiIsi}
          </p>
          {tersimpan.menit > 0 && <p className="text-[14px] text-muted">{t.lemburCatat.replace("{m}", String(tersimpan.menit))}</p>}
          <DaftarPeringatan judulSaatKosong={t.janjiAman} />
          <button type="button" onClick={() => setTersimpan(null)} className={`${tombolGaris} mt-1`}>{t.lagi}</button>
        </Kartu>
      </div>
    );
  }

  return (
    <div className="grid max-w-[720px] gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />
      {!daftar || !tahap ? (
        <p role="status" className="flex items-center gap-2 text-[15px] text-muted"><Detak ukuran={20} berputar />{id.app.pesanan.memuat}</p>
      ) : (
        <Kartu className="grid gap-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Bidang label={t.tanggal} htmlFor="l-tanggal">
              <select id="l-tanggal" value={tanggal ?? ""} onChange={(e) => setTanggal(e.target.value)} className={isian}>
                {pilihanTanggal.map((d, i) => <option key={d} value={d}>{formatTanggal(d)}{i === 0 ? ` · ${t.hariIni}` : ""}</option>)}
              </select>
            </Bidang>
            {pilihanProduk.length > 1 && (
              <Bidang label={t.produk} htmlFor="l-produk">
                <select id="l-produk" value={produk} onChange={(e) => setProduk(e.target.value as Produk)} className={isian}>
                  {pilihanProduk.map((p) => <option key={p} value={p}>{id.app.produk[p]}</option>)}
                </select>
              </Bidang>
            )}
          </div>
          <p className="num -mt-2 text-[14px] text-muted">{t.rencana}: <b className="text-foreground">{formatAngka(rencana)} {tahap.satuan}</b>{rencana === 0 && ` · ${t.libur}`}</p>
          <div className="grid gap-1.5">
            <span className="text-[15px] font-semibold">{t.tahap}</span>
            <Segmen
              label={t.tahap}
              pilihan={daftar.map((x) => [x.kunci, x.nama] as const)}
              nilai={tahap.kunci}
              ubah={(k) => {
                setKunci(k);
                setAktual(rencanaDari(daftar.find((x) => x.kunci === k)));
              }}
            />
          </div>
          <Bidang label={t.aktual}>
            <IsianAngka nilai={aktual} ubah={setAktual} label={t.aktual} satuan={tahap.satuan} max={100000} />
          </Bidang>
          <button type="button" onClick={() => setAktual(rencana)} className="-mt-2 h-11 w-fit rounded-xl bg-tint px-4 text-[14px] font-semibold text-tint-fg hover:bg-indigo-100">
            {t.sesuai}
          </button>
          <fieldset className="grid gap-2">
            <legend className="text-[15px] font-semibold">{t.lembur}</legend>
            <p className="text-[13px] text-muted">{t.lemburBantu}</p>
            <div className="flex flex-wrap gap-2">
              {CHIP.map((m) => (
                <button key={m} type="button" aria-pressed={menit === m} onClick={() => setMenit(m)} className={`num h-11 min-w-14 rounded-[var(--radius-sm)] border px-3 text-[15px] font-semibold ${menit === m ? "border-2 border-primary bg-tint text-tint-fg" : "border-input bg-surface"}`}>
                  {m}
                </button>
              ))}
            </div>
            <div className="max-w-[240px]">
              <IsianAngka nilai={menit} ubah={setMenit} label={t.lembur} satuan={t.menit} langkah={15} max={240} kecil />
            </div>
          </fieldset>
          <button type="button" onClick={simpan} aria-disabled={sibuk} className={tombolUtama}>
            {sibuk ? <Detak ukuran={20} berputar /> : <ClipboardCheck className="size-5" aria-hidden />}
            {t.simpan}
          </button>
        </Kartu>
      )}
      <Kabar teks={kabar} galat={[id.app.pesanan.gagal, t.gagal].includes(kabar)} />
    </div>
  );
}
