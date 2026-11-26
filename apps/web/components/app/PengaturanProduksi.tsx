"use client";

import { useState } from "react";
import { BadgeCheck, Lightbulb, Scale, Send } from "lucide-react";
import { PROFIL_YURISDIKSI_ID } from "@sepakat/engine";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, Kabar, Kartu, KepalaHalaman, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { useDemo } from "@/lib/demo/state";

const t = id.app.pengaturan;
// Batas keras dari profil yurisdiksi mesin (H-03): stepper tidak bisa melewatinya.
const BATAS = PROFIL_YURISDIKSI_ID.batasLembur;
const TAHAP = ["Potong", "Jahit", "QC"] as const;

export function PengaturanProduksi() {
  const demo = useDemo();
  const kepala = demo.peran === "kepala";
  const [delta, setDelta] = useState<Record<string, number>>({ Potong: 0, Jahit: 40, QC: 0 });
  const [saran, setSaran] = useState<"ada" | "dipakai" | "diabaikan">("ada");
  const [izin, setIzin] = useState(true);
  const [jamHari, setJamHari] = useState(2);
  const [jamMinggu, setJamMinggu] = useState(10);
  const [laju, setLaju] = useState(20);
  const [tarif1, setTarif1] = useState(75_000);
  const [tarif2, setTarif2] = useState(75_000);
  const [status, setStatus] = useState<"sah" | "usul" | "ubah">("sah");
  const [kabar, setKabar] = useState("");
  const ubah = <T,>(f: (v: T) => void) => (v: T) => {
    f(v);
    setStatus("ubah");
    setKabar("");
  };

  const kirim = () => {
    setStatus(kepala ? "sah" : "usul");
    setKabar(kepala ? t.disahkan : t.diusulkan);
  };

  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <KepalaHalaman
        judul={t.judul}
        sub={t.sub}
        kanan={
          status === "sah" ? (
            <span className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-aman-line bg-aman-bg px-2.5 py-0.5 text-[13px] font-semibold text-aman">
              <BadgeCheck className="size-4 text-aman-icon" aria-hidden />
              {t.statusSah}
            </span>
          ) : status === "usul" ? (
            <span className="mt-1 rounded-full border border-dashed border-[var(--netral-400)] px-2.5 py-0.5 text-[13px] font-semibold text-muted">{t.statusUsul}</span>
          ) : null
        }
      />

      <Kartu className="grid gap-5">
        <h2 className="text-[17px] font-bold">{t.apesJudul}</h2>
        {TAHAP.map((nama) => (
          <Bidang key={nama} label={t.apesTanya.replace("{t}", nama)}>
            <div className="max-w-[280px]">
              <IsianAngka nilai={delta[nama]} ubah={ubah((n: number) => setDelta({ ...delta, [nama]: n }))} label={t.apesTanya.replace("{t}", nama)} satuan={id.umum.tas} langkah={10} max={500} />
            </div>
          </Bidang>
        ))}
        <p className="text-[13px] text-muted">{t.apesAcuan}</p>

        {saran === "ada" ? (
          <div className="grid gap-3 rounded-xl border border-indigo-200 bg-tint p-4">
            <p className="flex items-center gap-2 font-bold text-tint-fg">
              <Lightbulb className="size-5 text-primary" aria-hidden />
              {t.saranJudul}
            </p>
            <p className="text-[15px]">{t.saranIsi.replace("{n}", "40").replace("{d}", "12").replace("{r}", t.saranRentang)}</p>
            <p className="text-[13px] text-muted">{t.saranKet}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setDelta({ ...delta, Jahit: 40 });
                  setSaran("dipakai");
                  setStatus("ubah");
                  setKabar(t.saranDipakai);
                }}
                className={`${tombolUtama} h-11 text-[15px]`}
              >
                {t.pakaiSaran}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSaran("diabaikan");
                  setKabar(t.saranDiabaikan);
                }}
                className={`${tombolGaris} h-11 text-[15px]`}
              >
                {t.abaikan}
              </button>
            </div>
          </div>
        ) : null}
      </Kartu>

      <Kartu className="grid gap-5">
        <h2 className="text-[17px] font-bold">{t.lemburJudul.replace("{t}", "Jahit")}</h2>
        <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3">
          <span className="font-semibold">{t.izinkan.replace("{t}", "Jahit")}</span>
          <input type="checkbox" role="switch" checked={izin} onChange={(e) => ubah(setIzin)(e.target.checked)} className="size-6 accent-[var(--primary)]" />
        </label>

        {izin ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Bidang label={t.jamHari}>
              <IsianAngka nilai={jamHari} ubah={ubah(setJamHari)} label={t.jamHari} satuan="jam" max={BATAS.hari ?? 4} />
            </Bidang>
            <Bidang label={t.jamMinggu}>
              <IsianAngka nilai={jamMinggu} ubah={ubah(setJamMinggu)} label={t.jamMinggu} satuan="jam" max={BATAS.minggu ?? 18} />
            </Bidang>
            <Bidang label={t.laju}>
              <IsianAngka nilai={laju} ubah={ubah(setLaju)} label={t.laju} satuan={id.umum.tas} langkah={5} max={200} />
            </Bidang>
            <div />
            <Bidang label={t.tarif1} bantu={t.rpJam}>
              <IsianAngka nilai={tarif1} ubah={ubah(setTarif1)} label={t.tarif1} satuan="Rp" langkah={5000} max={1_000_000} />
            </Bidang>
            <Bidang label={t.tarif2} bantu={t.rpJam}>
              <IsianAngka nilai={tarif2} ubah={ubah(setTarif2)} label={t.tarif2} satuan="Rp" langkah={5000} max={1_000_000} />
            </Bidang>
          </div>
        ) : (
          <p className="text-[14px] text-muted">{t.lemburMati}</p>
        )}

        <div className="grid gap-1 rounded-xl bg-sunken p-4 text-[14px]">
          <p className="flex items-start gap-2 font-semibold">
            <Scale className="size-4 shrink-0" aria-hidden />
            {t.batasHukum}
          </p>
          <p className="text-muted">{t.istirahat}</p>
        </div>
      </Kartu>

      <div className="grid gap-2 sm:justify-items-start">
        <button type="button" onClick={kirim} disabled={status === "sah"} className={`${tombolUtama} w-full sm:w-auto`}>
          {kepala ? <BadgeCheck className="size-5" aria-hidden /> : <Send className="size-5" aria-hidden />}
          {kepala ? t.sahkan : t.usulkan}
        </button>
        <Kabar teks={kabar} />
      </div>
    </div>
  );
}
