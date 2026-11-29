"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleCheck } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, Segmen, isian, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { apiPemasok, GalatApi } from "@/lib/api";
import { useAkun, type Usaha } from "@/lib/akun";
import { Detak } from "./Detak";
import { HalamanTunggal } from "./HalamanTunggal";
import { OpsiKota } from "@/components/ui/OpsiKota";

const t = id.app.mulai;
type Sektor = "konveksi" | "percetakan";

const KAP_AWAL: Record<Sektor, number[]> = { konveksi: [300, 140, 300], percetakan: [2000, 1500] };

// S-20 (FR-WS-01..03): menyimpan nama, zona, sektor (template), hari kerja, dan kapasitas perkiraan 28 hari ke akun.
export function WizardMulai() {
  const router = useRouter();
  const akun = useAkun();
  // Wajib login (D-16).
  useEffect(() => {
    if (akun.status === "tidak") router.replace("/masuk?ke=/mulai");
    if (akun.status === "pembeli") router.replace("/pembeli");
  }, [akun.status, router]);
  if (akun.status !== "ada") return <HalamanTunggal judul={t.judul}><p role="status" className="text-muted">{id.app.akun.memuat}</p></HalamanTunggal>;
  return <Wizard usaha={akun.usaha} />;
}

// Isian awal dari usaha yang sudah ada; nama bawaan "Usaha saya" dikosongkan.
function Wizard({ usaha }: { usaha: Usaha }) {
  const sektorAwal: Sektor = usaha.sektor === "percetakan" ? "percetakan" : "konveksi";
  const [langkah, setLangkah] = useState(1);
  const [nama, setNama] = useState(usaha.nama === "Usaha saya" ? "" : usaha.nama);
  const [zona, setZona] = useState(usaha.zonaWaktu);
  const [kota, setKota] = useState(usaha.kota ?? "");
  const [alamat, setAlamat] = useState(usaha.alamat ?? "");
  const [sektor, setSektor] = useState<Sektor>(sektorAwal);
  const [kap, setKap] = useState<number[]>(KAP_AWAL[sektorAwal]);
  const [pola, setPola] = useState<"5" | "6">(usaha.polaHariKerja === 5 ? "5" : "6");
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const simpan = async () => {
    setSibuk(true);
    try {
      await apiPemasok("/api/usaha", { method: "PUT", json: { nama: nama.trim(), zonaWaktu: zona, sektor, polaHariKerja: Number(pola), kapasitas: kap, kota, alamat: alamat.trim() } });
      setGalat("");
      setLangkah(4);
      requestAnimationFrame(() => judul.current?.focus());
    } catch (e) {
      setGalat(e instanceof GalatApi && e.kode === "SEKTOR_TERKUNCI" ? t.galatSektor : e instanceof GalatApi && e.kode === "HARI_KERJA_TERKUNCI" ? t.galatSabtu : t.galatSimpan);
    } finally {
      setSibuk(false);
    }
  };
  const judul = useRef<HTMLHeadingElement>(null);
  const tahap = sektor === "konveksi" ? t.tahapKonveksi : t.tahapPercetakan;

  const ke = (n: number) => {
    if (langkah === 1 && n > 1 && !nama.trim()) return setGalat(t.galatNama);
    if (langkah === 1 && n > 1 && !kota) return setGalat(t.galatKota);
    if (langkah === 1 && n > 1 && alamat.trim().length < 10) return setGalat(t.galatAlamat);
    if (n === 4) return simpan();
    setGalat("");
    setLangkah(n);
    requestAnimationFrame(() => judul.current?.focus());
  };

  const judulLangkah = [t.l1, t.l2, t.l3][langkah - 1];

  return (
    <HalamanTunggal judul={t.judul} kembali={langkah === 1 ? "/beranda" : undefined}>
      {langkah <= 3 && (
        <div className="flex items-center gap-3 text-[13px] text-muted">
          <div className="flex w-24 gap-1" aria-hidden>
            {[1, 2, 3].map((i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= langkah ? "bg-primary" : "bg-line"}`} />)}
          </div>
          <span className="num">{t.langkah.replace("{n}", String(langkah))}</span>
        </div>
      )}
      {langkah <= 3 ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            ke(langkah + 1);
          }}
          className="grid gap-5 rounded-[var(--radius-lg)] border border-line bg-surface p-5"
        >
          <h1 ref={judul} tabIndex={-1} className="text-[20px] font-bold outline-none">{judulLangkah}</h1>

          {langkah === 1 && (
            <>
              <Bidang label={t.nama} htmlFor="w-nama" galat={galat === t.galatNama ? galat : undefined}>
                <input id="w-nama" value={nama} onChange={(e) => setNama(e.target.value)} placeholder={t.namaContoh} className={isian} aria-invalid={galat === t.galatNama} aria-describedby={galat === t.galatNama ? "w-nama-galat" : undefined} />
              </Bidang>
              <Bidang label={t.kota} htmlFor="w-kota" galat={galat === t.galatKota ? galat : undefined}>
                <select id="w-kota" value={kota} onChange={(e) => setKota(e.target.value)} className={isian} aria-invalid={galat === t.galatKota} aria-describedby={galat === t.galatKota ? "w-kota-galat" : undefined}>
                  <option value="">{t.pilihKota}</option>
                  <OpsiKota />
                </select>
              </Bidang>
              <Bidang label={t.alamat} htmlFor="w-alamat" bantu={t.alamatBantu} galat={galat === t.galatAlamat ? galat : undefined}>
                <textarea id="w-alamat" value={alamat} maxLength={300} rows={3} onChange={(e) => setAlamat(e.target.value)} placeholder={t.alamatContoh} className={`${isian.replace("h-12", "min-h-24")} py-2.5`} aria-invalid={galat === t.galatAlamat} aria-describedby={galat === t.galatAlamat ? "w-alamat-galat" : undefined} />
              </Bidang>
              <Bidang label={t.zona} htmlFor="w-zona">
                <select id="w-zona" value={zona} onChange={(e) => setZona(e.target.value)} className={isian}>
                  <option value="Asia/Jakarta">{t.wib}</option>
                  <option value="Asia/Makassar">{t.wita}</option>
                  <option value="Asia/Jayapura">{t.wit}</option>
                </select>
              </Bidang>
            </>
          )}

          {langkah === 2 && (
            <fieldset className="grid gap-2.5">
              <legend className="sr-only">{t.l2}</legend>
              {(["konveksi", "percetakan"] as const).map((s) => (
                <label key={s} className="grid cursor-pointer grid-cols-[auto_1fr] items-start gap-x-3 rounded-[var(--radius-md)] border border-input p-4 has-[:checked]:border-2 has-[:checked]:border-primary has-[:checked]:p-[15px]">
                  <input
                    type="radio"
                    name="sektor"
                    checked={sektor === s}
                    onChange={() => {
                      setSektor(s);
                      setKap(KAP_AWAL[s]);
                    }}
                    className="mt-1 size-5 accent-[var(--primary)]"
                  />
                  <span className="font-semibold">{s === "konveksi" ? t.konveksi : t.percetakan}</span>
                  <span className="col-start-2 text-[13px] text-muted">{s === "konveksi" ? t.konveksiKet : t.percetakanKet}</span>
                </label>
              ))}
            </fieldset>
          )}

          {langkah === 3 && (
            <>
              <p className="-mt-2 text-[14px] text-muted">{t.l3Ket}</p>
              {tahap.map((nm, i) => (
                <Bidang key={nm} label={nm}>
                  <IsianAngka nilai={kap[i]} ubah={(n) => setKap(kap.map((v, j) => (j === i ? n : v)))} label={nm} satuan="/hari" langkah={10} max={99990} />
                </Bidang>
              ))}
              <div className="grid gap-2">
                <p className="text-[15px] font-semibold">{t.hariKerja}</p>
                <Segmen label={t.hariKerja} nilai={pola} ubah={setPola} pilihan={[["5", t.limaHari], ["6", t.enamHari]] as const} />
              </div>
              {galat && <p role="alert" className="text-[14px] font-semibold text-kurang">{galat}</p>}
            </>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="submit" aria-disabled={sibuk} className={`${tombolUtama} flex-1`}>
              {sibuk && <Detak ukuran={20} berputar />}
              {langkah === 3 ? t.selesai : t.lanjut}
              <ArrowRight className="size-4" aria-hidden />
            </button>
            {langkah > 1 && (
              <button type="button" onClick={() => ke(langkah - 1)} className={tombolGaris}>
                <ArrowLeft className="size-4" aria-hidden />
                {t.kembali}
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="anim-ganti grid justify-items-center gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-8 text-center">
          <CircleCheck className="size-12 text-aman-icon" aria-hidden />
          <h1 ref={judul} tabIndex={-1} className="text-[20px] font-bold outline-none">{t.siapJudul.replace("{nama}", nama.trim())}</h1>
          <p className="text-[15px] text-muted">{t.siapIsi}</p>
          {/* Muat ulang penuh agar nama usaha baru tampil di bilah akun. */}
          <a href="/kapasitas" className={`${tombolUtama} mt-2`}>{t.keKapasitas}</a>
        </div>
      )}
    </HalamanTunggal>
  );
}
