"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Lightbulb, Scale } from "lucide-react";
import { PROFIL_YURISDIKSI_ID } from "@sepakat/engine";
import id from "@/i18n/id.json";
import { Bidang, IsianAngka, Kabar, Kartu, KepalaHalaman, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { TabPengaturan } from "./TabPengaturan";
import { LencanaTeks } from "@/components/ui/Lencana";
import { Detak } from "./Detak";
import { apiPemasok, GalatApi } from "@/lib/api";
import { formatTanggal } from "@/lib/format";
import { useAkun } from "@/lib/akun";
import { PRODUK_SEKTOR } from "@/lib/cari/umum";
import type { HasilPengaturanProduksi, HasilSaran } from "@/server/kontrak-pemasok";

const t = id.app.pengaturan;
// Batas keras dari profil yurisdiksi mesin (H-03): stepper tidak bisa melewatinya; server dan DB menegakkan lagi.
const BATAS = PROFIL_YURISDIKSI_ID.batasLembur;
type Tahap = HasilPengaturanProduksi["tahap"][number];

const sah = (x: Tahap) => !!x.deltaDisahkanPada && (!x.lembur.aktif || !!x.lembur.disahkanPada);

export function PengaturanProduksi() {
  const [tahap, setTahap] = useState<Tahap[] | null>(null);
  const [saran, setSaran] = useState<HasilSaran["tahap"]>([]);
  const [abaikan, setAbaikan] = useState<Set<string>>(new Set());
  const [diubah, setDiubah] = useState(false);
  const [kabar, setKabar] = useState("");
  const [sibuk, setSibuk] = useState(false);

  // Saran Δ dari Lapor Harian produk utama usaha (QA-11), bukan selalu "tas".
  const akunSaran = useAkun();
  const usahaSaran = akunSaran.status === "ada" ? akunSaran.usaha : null;
  const produkSaran = usahaSaran?.produkUtama ?? PRODUK_SEKTOR[usahaSaran?.sektor ?? "konveksi"][0];
  useEffect(() => {
    apiPemasok<HasilPengaturanProduksi>("/api/pengaturan-produksi").then((r) => setTahap(r.tahap)).catch(() => setKabar(id.app.pesanan.gagal));
    apiPemasok<HasilSaran>(`/api/lapor-harian/saran?keluargaProduk=${produkSaran}`).then((r) => setSaran(r.tahap)).catch(() => {});
  }, [produkSaran]);

  const ubah = (idTahap: string, f: (x: Tahap) => Tahap) => {
    setTahap((d) => d?.map((x) => (x.idTahap === idTahap ? f(x) : x)) ?? null);
    setDiubah(true);
    setKabar("");
  };

  const kirim = async () => {
    if (!tahap) return;
    setSibuk(true);
    try {
      await apiPemasok("/api/pengaturan-produksi", {
        method: "PUT",
        json: {
          tahap: tahap.map((x) => ({
            idTahap: x.idTahap,
            delta: x.delta,
            lembur: { jamPerHari: x.lembur.jamPerHari, jamPerMinggu: x.lembur.jamPerMinggu, unitPerJam: x.lembur.unitPerJam, tarifJamPertama: x.lembur.tarifJamPertama, tarifJamBerikutnya: x.lembur.tarifJamBerikutnya, aktif: x.lembur.aktif },
          })),
        },
      });
      const r = await apiPemasok<HasilPengaturanProduksi>("/api/pengaturan-produksi");
      setTahap(r.tahap);
      setDiubah(false);
      setKabar(t.disahkan);
    } catch (e) {
      setKabar(e instanceof GalatApi && e.kode === "INPUT_TIDAK_VALID" ? t.batasHukum : id.app.pesanan.gagal);
    } finally {
      setSibuk(false);
    }
  };

  const semuaSah = !!tahap && tahap.every(sah);

  return (
    <div className="grid max-w-[880px] gap-6">
      <KepalaHalaman
        judul={id.app.nav.pengaturan}
        sub={t.sub}
        kanan={
          tahap && !diubah ? (
            semuaSah ? (
              <span className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-aman-line bg-aman-bg px-2.5 py-0.5 text-[13px] font-semibold text-aman">
                <BadgeCheck className="size-4 text-aman-icon" aria-hidden />
                {t.statusSah}
              </span>
            ) : (
              <LencanaTeks status="perkiraan" teks={t.statusUsul} className="mt-1" />
            )
          ) : null
        }
      />
      <TabPengaturan aktif="produksi" />

      {!tahap ? (
        <p role="status" className="flex items-center gap-2 text-[15px] text-muted"><Detak ukuran={20} berputar />{id.app.pesanan.memuat}</p>
      ) : (
        <>
          <Kartu className="grid gap-5">
            <h2 className="text-[17px] font-bold">{t.apesJudul}</h2>
            {tahap.map((x) => (
              <Bidang key={x.idTahap} label={t.apesTanya.replace("{t}", x.nama).replace("{s}", x.satuan)}>
                <div className="max-w-[280px]">
                  <IsianAngka nilai={x.delta} ubah={(n) => ubah(x.idTahap, (v) => ({ ...v, delta: n }))} label={t.apesTanya.replace("{t}", x.nama).replace("{s}", x.satuan)} satuan={x.satuan} langkah={10} max={100000} />
                </div>
              </Bidang>
            ))}
            {saran.filter((s) => s.saran !== null && !abaikan.has(s.idTahap)).map((s) => (
              <div key={s.idTahap} className="grid gap-3 rounded-xl border border-indigo-200 bg-tint p-4">
                <p className="flex items-center gap-2 font-bold text-tint-fg">
                  <Lightbulb className="size-5 text-primary" aria-hidden />
                  {t.saranJudul}
                </p>
                <p className="text-[15px]">
                  {t.saranIsi.replace("{n}", String(s.saran)).replace("{s}", s.satuan).replace("{t}", s.nama).replace("{d}", String(s.n)).replace("{r}", s.dari && s.sampai ? `${formatTanggal(s.dari, true)} – ${formatTanggal(s.sampai, true)}` : "")}
                </p>
                <p className="text-[13px] text-muted">{t.saranKet}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => { ubah(s.idTahap, (v) => ({ ...v, delta: s.saran ?? v.delta })); setKabar(t.saranDipakai); }} className={`${tombolUtama} h-11 text-[15px]`}>
                    {t.pakaiSaran}
                  </button>
                  <button type="button" onClick={() => { setAbaikan((a) => new Set(a).add(s.idTahap)); setKabar(t.saranDiabaikan); }} className={`${tombolGaris} h-11 text-[15px]`}>
                    {t.abaikan}
                  </button>
                </div>
              </div>
            ))}
          </Kartu>

          {tahap.map((x) => (
            <Kartu key={x.idTahap} className="grid gap-5">
              <h2 className="text-[17px] font-bold">{t.lemburJudul.replace("{t}", x.nama)}</h2>
              <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3">
                <span className="font-semibold">{t.izinkan.replace("{t}", x.nama)}</span>
                <input type="checkbox" role="switch" checked={x.lembur.aktif} onChange={(e) => ubah(x.idTahap, (v) => ({ ...v, lembur: { ...v.lembur, aktif: e.target.checked } }))} className="size-6 accent-[var(--primary)]" />
              </label>
              {x.lembur.aktif ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {([
                    ["jamPerHari", t.jamHari, id.app.kotak.jam, 1, BATAS.hari ?? 4],
                    ["jamPerMinggu", t.jamMinggu, id.app.kotak.jam, 1, BATAS.minggu ?? 18],
                    ["unitPerJam", t.laju.replace("{s}", x.satuan), x.satuan, 5, 100000],
                    ["tarifJamPertama", t.tarif1, "Rp", 5000, 10_000_000],
                    ["tarifJamBerikutnya", t.tarif2, "Rp", 5000, 10_000_000],
                  ] as const).map(([k, label, satuan, langkah, max]) => (
                    <Bidang key={k} label={label} bantu={k.startsWith("tarif") ? t.rpJam : undefined}>
                      <IsianAngka nilai={x.lembur[k]} ubah={(n) => ubah(x.idTahap, (v) => ({ ...v, lembur: { ...v.lembur, [k]: n } }))} label={`${label} · ${x.nama}`} satuan={satuan === "Rp" ? undefined : satuan} awalan={satuan === "Rp" ? "Rp" : undefined} langkah={langkah} max={max} />
                    </Bidang>
                  ))}
                </div>
              ) : (
                <p className="text-[14px] text-muted">{t.lemburMati}</p>
              )}
            </Kartu>
          ))}

          <div className="grid gap-1 rounded-xl bg-sunken p-4 text-[14px]">
            <p className="flex items-start gap-2 font-semibold">
              <Scale className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t.batasHukum}
            </p>
            <p className="text-muted">{t.istirahat}</p>
          </div>

          <div className="grid gap-2 sm:justify-items-start">
            <button type="button" onClick={kirim} disabled={!diubah && semuaSah} aria-disabled={sibuk} className={`${tombolUtama} w-full sm:w-auto`}>
              {sibuk ? <Detak ukuran={20} berputar /> : <BadgeCheck className="size-5" aria-hidden />}
              {t.sahkan}
            </button>
          </div>
        </>
      )}
      <Kabar teks={kabar} galat={[id.app.pesanan.gagal, t.batasHukum].includes(kabar)} />
    </div>
  );
}
