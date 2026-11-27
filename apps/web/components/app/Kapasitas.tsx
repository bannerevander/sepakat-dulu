"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, CopyCheck } from "lucide-react";
import id from "@/i18n/id.json";
import { Lencana } from "@/components/ui/Lencana";
import { Kabar, Kartu, KepalaHalaman, Segmen, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { apiPemasok } from "@/lib/api";
import { useDemo } from "@/lib/demo/state";
import { useAkun } from "@/lib/akun";
import { formatTanggal } from "@/lib/format";
import type { HasilKapasitas } from "@/server/kontrak-pemasok";

const t = id.app.kapasitas;
type Tahap = HasilKapasitas["tahap"][number];
type Sel = Tahap["sel"][number];

const kerja = (s: Sel) => s.jenisHari === "kerja";

export function Kapasitas() {
  const demo = useDemo();
  // 14 hari mulai "hari ini" workspace (sama dengan mesin dan transaksi).
  const akun = useAkun();
  const dari = akun.status === "ada" ? akun.usaha.hariIni : null;
  const kepala = demo.peran === "kepala";
  const peran = kepala ? "kepala_produksi" : "pemilik";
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

  const simpan = async (sel: Sel[], nilai: (s: Sel) => number) => {
    if (!tahap || !sel.length) return;
    setSibuk(true);
    try {
      await apiPemasok("/api/kapasitas", {
        method: "PUT",
        json: { peran, sel: sel.map((s) => ({ idTahap: tahap.idTahap, tanggal: s.tanggal, jenisHari: "kerja", kapasitasNormal: nilai(s), cadangan: Math.min(s.cadangan ?? 0, nilai(s)) })) },
      });
      setUlang((u) => new Set([...u, ...sel.filter((s) => s.status === "sah").map((s) => s.tanggal)]));
      await muat();
    } catch {
      setKabar(id.app.pesanan.gagal);
    } finally {
      setSibuk(false);
    }
  };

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
      await apiPemasok("/api/kapasitas/sahkan", { method: "POST", json: { peran: "kepala_produksi", sel: perkiraan.map((s) => ({ idTahap: tahap.idTahap, tanggal: s.tanggal })) } });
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
    <div className="mx-auto grid max-w-[1080px] gap-6">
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

          {[0, 7].map((m) => minggu(m).length > 0 && (
            <Kartu key={m} rapat>
              <h2 className="num border-b border-line px-5 py-3 text-[15px] font-bold">
                {t.minggu.replace("{a}", formatTanggal(minggu(m)[0].tanggal, true)).replace("{b}", formatTanggal(minggu(m)[minggu(m).length - 1].tanggal, true))}
              </h2>
              <ul className="grid lg:grid-cols-7">
                {minggu(m).map((s) => (
                  <li key={s.tanggal} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-line px-4 py-3 sm:gap-3 sm:px-5 first:border-t-0 lg:grid-cols-1 lg:content-start lg:gap-2 lg:border-l lg:border-t-0 lg:px-3 lg:first:border-l-0 ${kerja(s) ? "" : "bg-sunken"}`}>
                    <span className="num text-[14px] font-semibold">{formatTanggal(s.tanggal, true)}</span>
                    {!kerja(s) ? (
                      <span className="text-right text-[14px] text-muted lg:text-left">{t.libur} · 0</span>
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
                        {ulang.has(s.tanggal) && s.status !== "sah" && <span className="col-span-2 text-[12px] font-semibold text-rawan lg:col-span-1">{t.perluSahUlang}</span>}
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Kartu>
          ))}
          <p className="-mt-3 text-[13px] text-muted">{t.satuan}</p>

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
                <button type="button" disabled={!kepala} onClick={() => setKonfirmasi(true)} className={tombolUtama}>
                  <BadgeCheck className="size-5" aria-hidden />
                  {t.sahkan.replace("{n}", String(perkiraan.length))}
                </button>
                {!kepala && <p className="text-[13px] text-muted">{id.app.umum.hanyaKepala}</p>}
              </>
            )}
          </Kartu>
        </>
      )}
      <Kabar teks={kabar} />
    </div>
  );
}
