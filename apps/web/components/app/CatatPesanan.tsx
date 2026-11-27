"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { ChevronDown, CloudLightning, OctagonX } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, Kartu, KepalaHalaman, isian, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { apiPemasok, GalatApi } from "@/lib/api";
import { BATCH_KDEMO } from "@/lib/demo/mesin";
import { useAkun } from "@/lib/akun";
import { hariCari, hariIniWib } from "@/lib/cari/umum";
import { useDemo } from "@/lib/demo/state";
import { formatAngka, formatTanggal } from "@/lib/format";
import type { HasilCatatPesanan } from "@/server/kontrak-pemasok";

const t = id.app.catat;
const tu = id.app.umum;
type Slot = "pagi" | "sore";
interface Tenggat { hari: number; slot: Slot }

// AT-08: tenggat pagi = sebelum produksi hari itu (dihitung sampai sore sebelumnya).
const batas = (s: Slot) => (s === "pagi" ? "sebelum_produksi" : "setelah_produksi");
function PilihHari({ id: idPilih, hari, nilai, ubah, sampai = hari.length }: { id: string; hari: string[]; nilai: number; ubah: (n: number) => void; sampai?: number }) {
  return (
    <select id={idPilih} value={nilai} onChange={(e) => ubah(Number(e.target.value))} className={isian}>
      {hari.slice(0, sampai).map((h, i) => (
        <option key={h} value={i}>{formatTanggal(h)}</option>
      ))}
    </select>
  );
}

function PilihSlot({ nilai, ubah, label }: { nilai: Slot; ubah: (s: Slot) => void; label: string }) {
  return (
    <fieldset className="grid grid-cols-2 gap-2">
      <legend className="sr-only">{label}</legend>
      {(["pagi", "sore"] as const).map((s) => (
        <label key={s} className={`flex h-12 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border text-[15px] font-semibold ${nilai === s ? "border-2 border-primary bg-tint text-tint-fg" : "border-input bg-surface"}`}>
          <input type="radio" className="sr-only" checked={nilai === s} onChange={() => ubah(s)} />
          {s === "pagi" ? `${tu.pagi} ${tu.jamPagi}` : `${tu.sore} ${tu.jamSore}`}
        </label>
      ))}
    </fieldset>
  );
}

export function CatatPesanan() {
  // Terisi dari "Catat dan uji" pada Permintaan baru (FR-CARI-03): satu tenggat, hari dari pencarian bila masih dalam horizon.
  const q = useSearchParams();
  // 10 hari kerja mulai hari kerja setelah "hari ini" workspace.
  const akun = useAkun();
  const hari = hariCari(akun.status === "ada" ? akun.usaha.hariIni : hariIniWib());
  const dariPermintaan = q.has("jumlah");
  const hariMinta = hari.indexOf(q.get("tanggal") ?? "");
  const [label, setLabel] = useState(q.get("label") ?? "");
  const [jumlah, setJumlah] = useState(() => (Number(q.get("jumlah")) > 0 ? Number(q.get("jumlah")) : 500));
  const [terserah, setTerserah] = useState(0);
  const [stok, setStok] = useState(0);
  const [mulai, setMulai] = useState(1);
  const [dua, setDua] = useState(!dariPermintaan);
  const [t1, setT1] = useState<Tenggat>({ hari: dariPermintaan && hariMinta >= 0 ? hariMinta : 3, slot: "sore" });
  const [j1, setJ1] = useState(400);
  const [t2, setT2] = useState<Tenggat>({ hari: 4, slot: "sore" });
  const [geser, setGeser] = useState(false);
  const [minimum, setMinimum] = useState("");
  const [aturan, setAturan] = useState<"bertahap" | "wajib_lengkap">("bertahap");
  const [galat, setGalat] = useState<string[]>([]);
  const [sibuk, setSibuk] = useState(false);
  const ringkas = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const demo = useDemo();

  const sisa = Math.max(0, jumlah - terserah);
  const pakaiDua = dua && aturan === "bertahap";

  const tampilGalat = (daftar: string[]) => {
    setGalat(daftar);
    requestAnimationFrame(() => ringkas.current?.focus());
  };

  // Disimpan sebagai pesanan + penawaran draf (tidak menahan kapasitas), lalu diuji server dengan kapasitas sesi.
  const uji = async () => {
    const daftar: string[] = [];
    if (!label.trim()) daftar.push(t.galat.labelKosong);
    if (!(jumlah > 0)) daftar.push(t.galat.jumlahKosong);
    if (daftar.length) return tampilGalat(daftar);
    const tenggat = (h: Tenggat, n: number, digeser: boolean) => ({ tanggal: hari[h.hari], batas: batas(h.slot), jumlah: n, bolehDigeser: digeser });
    setSibuk(true);
    try {
      const r = await apiPemasok<HasilCatatPesanan>("/api/pesanan", {
        method: "POST",
        json: {
          peran: demo.peran === "kepala" ? "kepala_produksi" : "pemilik",
          labelPembeli: label.trim(),
          keluargaProduk: "tas",
          jumlahTotal: jumlah,
          jumlahTerserah: terserah,
          stokJadi: stok,
          prasyarat: hari[mulai],
          aturanSerah: aturan,
          minimumWajib: minimum === "" ? null : Number(minimum),
          prasyaratBisaDimajukan: true,
          tenggat: pakaiDua ? [tenggat(t1, j1, false), tenggat(t2, sisa - j1, geser)] : [tenggat(t1, sisa, geser)],
        },
      });
      router.push(`/pesanan/${r.idPenawaran}`);
    } catch (e) {
      const mesin = e instanceof GalatApi && Array.isArray(e.isi.mesin) ? (e.isi.mesin as string[]) : [];
      const kamus = t.galat as Record<string, string>;
      tampilGalat(mesin.length ? [...new Set(mesin.map((k) => kamus[k] ?? t.galat.umum))] : [t.galat.umum]);
      setSibuk(false);
    }
  };

  const kelipatanSalah = galat.includes(t.galat.TENGGAT_BUKAN_KELIPATAN_BATCH);

  return (
    <div className="mx-auto grid max-w-[1080px] gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />

      <div className="grid gap-6 lg:max-w-[720px]">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            uji();
          }}
          className="grid gap-5"
        >
          {galat.length > 0 && (
            <div ref={ringkas} tabIndex={-1} role="alert" className="rounded-[var(--radius-lg)] border border-kurang-line bg-kurang-bg p-4 text-kurang outline-none">
              <p className="flex items-center gap-2 font-bold">
                <OctagonX className="size-5 text-kurang-icon" aria-hidden />
                {t.ringkasGalat.replace("{n}", String(galat.length))}
              </p>
              <ul className="mt-2 list-disc pl-6 text-[14px]">
                {galat.map((g) => <li key={g}>{g}</li>)}
              </ul>
            </div>
          )}

          <Kartu className="grid gap-4">
            <Bidang label={t.pembeli} htmlFor="c-label" bantu={t.pembeliBantu}>
              <input id="c-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t.pembeliContoh} className={isian} aria-describedby="c-label-bantu" />
            </Bidang>
            <Bidang label={t.produk} htmlFor="c-produk">
              <select id="c-produk" className={isian} defaultValue="tas">
                <option value="tas">{t.produkIsi}</option>
              </select>
            </Bidang>
            <Bidang label={t.jumlah}>
              <IsianAngka nilai={jumlah} ubah={setJumlah} label={t.jumlah} satuan={id.umum.tas} langkah={BATCH_KDEMO} min={BATCH_KDEMO} max={2000} />
            </Bidang>
            <details className="group rounded-xl border border-line">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-[15px] font-semibold text-primary">
                {t.sebagian}
                <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <div className="grid gap-4 border-t border-line p-4 sm:grid-cols-2">
                <Bidang label={t.terserah}>
                  <IsianAngka nilai={terserah} ubah={setTerserah} label={t.terserah} satuan={id.umum.tas} max={jumlah} kecil />
                </Bidang>
                <Bidang label={t.stokJadi}>
                  <IsianAngka nilai={stok} ubah={setStok} label={t.stokJadi} satuan={id.umum.tas} max={sisa} kecil />
                </Bidang>
              </div>
            </details>
            <Bidang label={t.syarat} htmlFor="c-mulai" bantu={t.syaratBantu}>
              <PilihHari id="c-mulai" hari={hari} nilai={mulai} ubah={setMulai} sampai={3} />
            </Bidang>
          </Kartu>

          <Kartu className="grid gap-4">
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 text-[15px] font-semibold">{t.aturan}</legend>
              {(["bertahap", "wajib_lengkap"] as const).map((a) => (
                <label key={a} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border border-input px-3.5 has-[:checked]:border-2 has-[:checked]:border-primary">
                  <input type="radio" name="aturan" checked={aturan === a} onChange={() => setAturan(a)} className="size-5 accent-[var(--primary)]" />
                  {a === "bertahap" ? t.bertahap : t.lengkap}
                </label>
              ))}
            </fieldset>

            <h2 className="pt-1 text-[17px] font-bold">{t.tenggat1}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Bidang label={t.hari} htmlFor="c-t1">
                <PilihHari id="c-t1" hari={hari} nilai={t1.hari} ubah={(hari) => setT1({ ...t1, hari })} />
              </Bidang>
              <Bidang label={t.waktu}>
                <PilihSlot nilai={t1.slot} ubah={(slot) => setT1({ ...t1, slot })} label={`${t.tenggat1} · ${t.waktu}`} />
              </Bidang>
            </div>
            {pakaiDua ? (
              <Bidang label={t.jumlahTenggat} galat={kelipatanSalah ? t.galat.TENGGAT_BUKAN_KELIPATAN_BATCH : undefined}>
                <IsianAngka nilai={j1} ubah={setJ1} label={`${t.tenggat1} · ${t.jumlahTenggat}`} satuan={id.umum.tas} langkah={1} min={1} max={sisa} />
              </Bidang>
            ) : (
              <p className="num text-[14px] text-muted">{t.jumlahTenggat}: <b className="text-foreground">{formatAngka(sisa)} {id.umum.tas}</b></p>
            )}
            <Bidang label={t.minimum} htmlFor="c-min" bantu={t.minimumBantu}>
              <input id="c-min" type="number" inputMode="numeric" min={0} value={minimum} onChange={(e) => setMinimum(e.target.value)} className={`${isian} num`} aria-describedby="c-min-bantu" />
            </Bidang>

            {aturan === "bertahap" && (
              <label className="flex min-h-12 cursor-pointer items-center gap-3">
                <input type="checkbox" checked={dua} onChange={(e) => setDua(e.target.checked)} className="size-5 accent-[var(--primary)]" />
                <span className="font-semibold">{t.tenggat2Tambah}</span>
              </label>
            )}
            {pakaiDua && (
              <div className="grid gap-3 rounded-xl border border-line bg-background p-4">
                <h2 className="text-[17px] font-bold">{t.tenggat2}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Bidang label={t.hari} htmlFor="c-t2">
                    <PilihHari id="c-t2" hari={hari} nilai={t2.hari} ubah={(hari) => setT2({ ...t2, hari })} />
                  </Bidang>
                  <Bidang label={t.waktu}>
                    <PilihSlot nilai={t2.slot} ubah={(slot) => setT2({ ...t2, slot })} label={`${t.tenggat2} · ${t.waktu}`} />
                  </Bidang>
                </div>
                <p className="num text-[14px] text-muted">{t.sisaOtomatis.replace("{n}", formatAngka(Math.max(0, sisa - j1)))}</p>
              </div>
            )}
            <label className="flex min-h-12 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={geser} onChange={(e) => setGeser(e.target.checked)} className="size-5 accent-[var(--primary)]" />
              {t.bolehGeser}
            </label>
          </Kartu>

          <button type="submit" aria-disabled={sibuk} className={`${tombolUtama} w-full sm:w-auto sm:justify-self-start`}>
            {sibuk ? <Detak ukuran={20} berputar /> : <CloudLightning className="size-5" aria-hidden />}
            {t.uji}
          </button>
        </form>

      </div>
    </div>
  );
}
