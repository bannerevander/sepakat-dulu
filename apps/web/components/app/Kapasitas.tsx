"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, ChevronLeft, ChevronRight, CopyCheck } from "lucide-react";
import id from "@/i18n/id.json";
import { Lencana } from "@/components/ui/Lencana";
import { Kabar, Kartu, KepalaHalaman, Segmen, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { apiPemasok, GalatApi } from "@/lib/api";
import { useAkun } from "@/lib/akun";
import { formatTanggal } from "@/lib/format";
import type { HasilKapasitas } from "@/server/kontrak-pemasok";

const t = id.app.kapasitas;
type Tahap = HasilKapasitas["tahap"][number];
type Sel = Tahap["sel"][number];

const kerja = (s: Sel) => s.jenisHari === "kerja";
const tambahHari = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
// Senin = 1 … Minggu = 7, sama dengan isodow di server.
const isodow = (iso: string) => ((new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7) + 1;

export function Kapasitas() {
  // 14 hari mulai "hari ini" workspace (sama dengan mesin dan transaksi).
  const akun = useAkun();
  const hariIni = akun.status === "ada" ? akun.usaha.hariIni : null;
  const pola = akun.status === "ada" ? akun.usaha.polaHariKerja : 5;
  // FR-WS-03: bisa melihat dan mengisi sampai 8 minggu ke depan, 2 minggu per tampilan.
  const [geser, setGeser] = useState(0);
  const dari = hariIni ? tambahHari(hariIni, geser) : null;
  const [data, setData] = useState<HasilKapasitas | null>(null);
  const [kunciTahap, setKunciTahap] = useState("jahit");
  const [ketik, setKetik] = useState<Record<string, string>>({});
  const [ulang, setUlang] = useState<Set<string>>(new Set());
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [kabar, setKabar] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const muat = useCallback(() => apiPemasok<HasilKapasitas>(`/api/kapasitas?dari=${dari}&hari=14`).then(setData), [dari]);
  useEffect(() => {
    if (dari) muat().catch(() => setKabar(id.app.pesanan.gagal));
  }, [dari, muat]);

  const tahap = data?.tahap.find((x) => x.kunci === kunciTahap) ?? data?.tahap[0];
  const perkiraan = tahap?.sel.filter((s) => kerja(s) && s.status !== "sah") ?? [];

  const simpan = async (sel: Sel[], nilai: (s: Sel) => number, jenis: "kerja" | "libur" = "kerja") => {
    if (!tahap || !sel.length) return;
    setSibuk(true);
    setKabar("");
    try {
      await apiPemasok("/api/kapasitas", {
        method: "PUT",
        json: { sel: sel.map((s) => ({ idTahap: tahap.idTahap, tanggal: s.tanggal, jenisHari: jenis, kapasitasNormal: nilai(s), cadangan: Math.min(s.cadangan ?? 0, nilai(s)) })) },
      });
      setUlang((u) => new Set([...u, ...sel.filter((s) => s.status === "sah").map((s) => s.tanggal)]));
      await muat();
    } catch (e) {
      setKabar(e instanceof GalatApi && e.kode === "KAPASITAS_DI_BAWAH_JANJI" ? t.dibawahJanji : id.app.pesanan.gagal);
      await muat().catch(() => {});
    } finally {
      setSibuk(false);
    }
  };
  // R07-06: libur/hari kerja berlaku untuk SEMUA tahap pada tanggal itu agar jenis hari seragam.
  const ubahJenis = async (tanggal: string, jenis: "kerja" | "libur") => {
    if (!data) return;
    setSibuk(true);
    setKabar("");
    try {
      await apiPemasok("/api/kapasitas", {
        method: "PUT",
        json: {
          sel: data.tahap.map((x) => ({
            idTahap: x.idTahap, tanggal, jenisHari: jenis, cadangan: 0,
            kapasitasNormal: jenis === "libur" ? 0 : (x.sel.find((c) => kerja(c) && (c.kapasitasNormal ?? 0) > 0)?.kapasitasNormal ?? 0),
          })),
        },
      });
      await muat();
    } catch (e) {
      setKabar(e instanceof GalatApi && e.kode === "KAPASITAS_DI_BAWAH_JANJI" ? t.dibawahJanji : id.app.pesanan.gagal);
    } finally {
      setSibuk(false);
    }
  };
  // Hari kerja menurut pola usaha (Senin–Jumat atau Senin–Sabtu); Minggu tidak pernah hari kerja.
  const hariPola = (s: Sel) => isodow(s.tanggal) <= pola;

  const ubah = (s: Sel) => {
    const teks = ketik[s.tanggal];
    if (teks === undefined) return;
    const n = Math.max(0, Math.round(Number(teks)) || 0);
    setKetik((k) => Object.fromEntries(Object.entries(k).filter(([tgl]) => tgl !== s.tanggal)));
    if (n !== s.kapasitasNormal) simpan([s], () => n);
  };

  const samakan = () => {
    const acuan = tahap?.sel.find(kerja)?.kapasitasNormal;
    if (acuan == null || !tahap) return;
    simpan(tahap.sel.filter((s) => kerja(s) && s.kapasitasNormal !== acuan), () => acuan);
  };

  const sahkan = async () => {
    if (!tahap) return;
    setSibuk(true);
    try {
      await apiPemasok("/api/kapasitas/sahkan", { method: "POST", json: { sel: perkiraan.map((s) => ({ idTahap: tahap.idTahap, tanggal: s.tanggal })) } });
      setKabar(t.disahkan.replace("{n}", String(perkiraan.length)));
      setUlang(new Set());
      setKonfirmasi(false);
      await muat();
    } catch {
      setKabar(id.app.pesanan.gagal);
    } finally {
      setSibuk(false);
    }
  };

  const minggu = (m: number) => tahap?.sel.slice(m, m + 7) ?? [];

  return (
    <div className="grid gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />

      {!data || !tahap ? (
        <p role="status" className="flex items-center gap-2 text-[15px] text-muted"><Detak ukuran={20} berputar />{id.app.pesanan.memuat}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmen label={t.tahap} pilihan={data.tahap.map((x) => [x.kunci, x.nama] as const)} nilai={tahap.kunci} ubah={(k) => { setKunciTahap(k); setUlang(new Set()); setKonfirmasi(false); }} />
            <button type="button" onClick={samakan} aria-disabled={sibuk} className={`${tombolGaris} h-11 text-[14px]`} title={t.samakanKet}>
              <CopyCheck className="size-4" aria-hidden />
              {t.samakan}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => setGeser((g) => Math.max(0, g - 14))} disabled={geser === 0} className={`${tombolGaris} h-11 text-[14px] disabled:opacity-40`}>
              <ChevronLeft className="size-4" aria-hidden />{t.sebelumnya}
            </button>
            <button type="button" onClick={() => setGeser((g) => Math.min(42, g + 14))} disabled={geser >= 42} className={`${tombolGaris} h-11 text-[14px] disabled:opacity-40`}>
              {t.berikutnya}<ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
          {[0, 7].map((m) => minggu(m).length > 0 && (
            <Kartu key={m} rapat>
              <h2 className="num border-b border-line px-5 py-3 text-[15px] font-bold">
                {t.minggu.replace("{a}", formatTanggal(minggu(m)[0].tanggal, true)).replace("{b}", formatTanggal(minggu(m)[minggu(m).length - 1].tanggal, true))}
              </h2>
              <ul className="grid lg:grid-cols-7">
                {minggu(m).map((s) => (
                  <li key={s.tanggal} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-line px-4 py-3 sm:gap-3 sm:px-5 first:border-t-0 lg:grid-cols-1 lg:content-start lg:gap-2 lg:border-l lg:border-t-0 lg:px-3 lg:first:border-l-0 ${kerja(s) ? "" : "bg-sunken"}`}>
                    <span className="num text-[14px] font-semibold">{formatTanggal(s.tanggal, true)}</span>
                    {!kerja(s) && !(s.jenisHari === "tidak_diketahui" && hariPola(s)) ? (
                      <span className="grid justify-items-end gap-1 text-right text-[14px] text-muted lg:justify-items-start lg:text-left">
                        {s.jenisHari === "libur" ? t.libur : t.istirahat} · 0
                        {hariPola(s) && (
                          <button type="button" onClick={() => ubahJenis(s.tanggal, "kerja")} aria-disabled={sibuk} className="text-[13px] font-semibold text-primary hover:underline">{t.jadikanKerja}</button>
                        )}
                      </span>
                    ) : (
                      <>
                        <label className="row-span-2 flex items-center gap-1.5 lg:row-span-1">
                          <span className="sr-only">{t.angkaUntuk.replace("{t}", tahap.nama).replace("{h}", formatTanggal(s.tanggal))}</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={ketik[s.tanggal] ?? String(s.kapasitasNormal ?? 0)}
                            onChange={(e) => setKetik((k) => ({ ...k, [s.tanggal]: e.target.value }))}
                            onBlur={() => ubah(s)}
                            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                            className={`num h-11 w-20 rounded-[var(--radius-sm)] border bg-surface px-2 text-center text-[16px] font-bold outline-none focus-visible:border-primary ${s.status === "sah" ? "border-input" : "border-dashed border-[var(--netral-400)]"}`}
                          />
                        </label>
                        {s.status === "sah" ? (
                          <span className="inline-flex w-fit items-center gap-1 text-[13px] font-semibold text-aman">
                            <BadgeCheck className="size-4 text-aman-icon" aria-hidden />
                            {id.app.pengaturan.statusSah}
                          </span>
                        ) : (
                          <Lencana status="perkiraan" className="w-fit" />
                        )}
                        {s.terpakai > 0 && (
                          <span className="num col-span-2 text-[12px] text-muted lg:col-span-1">
                            {t.terpakai.replace("{a}", String(s.terpakai)).replace("{b}", String(Math.max(0, (s.kapasitasNormal ?? 0) - (s.cadangan ?? 0) - s.terpakai)))}
                          </span>
                        )}
                        {ulang.has(s.tanggal) && s.status !== "sah" && <span className="col-span-2 text-[12px] font-semibold text-rawan lg:col-span-1">{t.perluSahUlang}</span>}
                        {s.terpakai === 0 && kerja(s) && (
                          <button type="button" onClick={() => ubahJenis(s.tanggal, "libur")} aria-disabled={sibuk} className="col-span-2 w-fit text-[12px] font-semibold text-muted hover:text-foreground hover:underline lg:col-span-1">{t.liburkan}</button>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Kartu>
          ))}
          <p className="-mt-3 text-[13px] text-muted">{t.satuan.replace("{s}", tahap.satuan)}</p>

          <Kartu className="grid gap-3 lg:max-w-[520px]">
            {perkiraan.length === 0 ? (
              <p className="flex items-center gap-2 text-[15px] font-semibold text-aman">
                <BadgeCheck className="size-5 text-aman-icon" aria-hidden />
                {t.semuaSah}
              </p>
            ) : konfirmasi ? (
              <div className="anim-ganti grid gap-3">
                <p className="text-[17px] font-bold">{t.konfirmJudul.replace("{t}", tahap.nama)}</p>
                <p className="text-[14px]">{t.konfirmIsi.replace("{n}", String(perkiraan.length))}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={sahkan} aria-disabled={sibuk} className={tombolUtama}>
                    <BadgeCheck className="size-5" aria-hidden />
                    {t.konfirmTombol.replace("{n}", String(perkiraan.length))}
                  </button>
                  <button type="button" onClick={() => setKonfirmasi(false)} className={tombolGaris}>{id.app.umum.batal}</button>
                </div>
              </div>
            ) : (
              <>
                <button type="button" onClick={() => setKonfirmasi(true)} className={tombolUtama}>
                  <BadgeCheck className="size-5" aria-hidden />
                  {t.sahkan.replace("{n}", String(perkiraan.length))}
                </button>
              </>
            )}
          </Kartu>
        </>
      )}
      <Kabar teks={kabar} galat={[id.app.pesanan.gagal, t.dibawahJanji].includes(kabar)} />
    </div>
  );
}
