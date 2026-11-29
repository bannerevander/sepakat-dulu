"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, BadgeCheck, ChevronDown, CircleCheck, CircleDashed, ReceiptText, CloudLightning, Copy, ExternalLink, Lock, Share2, ShieldCheck, TriangleExclamationPoint, X } from "lucide-react";
import type { PemilikTindakan, RincianTuas } from "@sepakat/engine";
import id from "@/i18n/id.json";
import { Lencana } from "@/components/ui/Lencana";
import { IkonWhatsApp } from "@/components/ui/IkonWhatsApp";
import { UndanganLembur } from "./UndanganLembur";
import { TombolChat } from "./TombolChat";
import { IsianAngka, Kartu, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { KodeQR } from "@/components/ui/KodeQR";
import { CatatSerah } from "./CatatSerah";
import { apiPemasok, GalatApi } from "@/lib/api";
import { useAkun } from "@/lib/akun";
import { formatAngka, formatRupiah, formatTanggal } from "@/lib/format";
import type { RingkasanPenawaran, SlotTenggat, TautanTerbit } from "@/server/kontrak";
import type { HasilUjiPenawaran } from "@/server/kontrak-pemasok";
import type { DataKotakMasuk } from "@/server/data/kontrak-kotak-masuk";

const t = id.app.pesanan;
const tb = id.app.bagikan;
const tc = id.app.catat;
type InfoPesanan = DataKotakMasuk["pesanan"][number];

const slot = (s: SlotTenggat) => `${formatTanggal(s.tanggal, true)} ${s.batas === "sebelum_produksi" ? id.app.umum.pagi : id.app.umum.sore}`;
const pelaku = (p: PemilikTindakan[]) => [...new Set(p.map((x) => tc.pelaku[x]))].join(", ");

function judulTuas(r: RincianTuas, satuan: string, tenggat2?: SlotTenggat) {
  if (r.kode === "L1") return tc.tuas.L1.replace("{n}", formatAngka(r.jumlahUnit)).replace("{s}", satuan).replace("{t}", tenggat2 ? slot(tenggat2) : "");
  if (r.kode === "L2") return tc.tuas.L2.replace("{t}", formatTanggal(r.tanggalBaru));
  if (r.kode === "L3") return tc.tuas.L3.replace("{t}", slot({ tanggal: r.tanggalBaru, batas: r.batasBaru }));
  if (r.kode === "L4") {
    // UX-22: sebut tahap dan hari lembur, bukan hanya total jam.
    const rinci = [...new Set(r.penempatan.map((p) => `${p.namaTahap} ${formatTanggal(p.tanggal, true)}`))].join(", ");
    return tc.tuas.L4.replace("{j}", String(r.totalJam)) + (rinci ? ` · ${rinci}` : "");
  }
  if (r.kode === "L6") return tc.tuas.L6.replace("{m}", r.namaMitra).replace("{n}", formatAngka(r.jumlahUnit)).replace("{s}", satuan);
  return "";
}

const kunciTautan = (idp: string) => `sd-tautan-${idp}`;
const bacaTautan = (idp: string) => {
  try {
    return JSON.parse(sessionStorage.getItem(kunciTautan(idp)) ?? "null") as TautanTerbit | null;
  } catch {
    return null;
  }
};

// Pengambil data murni (tanpa state) agar efek hanya memasang hasilnya.
const ambil = (idp: string) =>
  Promise.all([
    apiPemasok<HasilUjiPenawaran>(`/api/penawaran/${idp}/uji`),
    apiPemasok<RingkasanPenawaran>(`/api/penawaran/${idp}`),
    apiPemasok<DataKotakMasuk>("/api/kotak-masuk"),
  ]);

export function DetailPesanan({ id: idp }: { id: string }) {
  const akun = useAkun();
  const namaUsaha = akun.status === "ada" ? akun.usaha.nama : "";
  const [info, setInfo] = useState<InfoPesanan | null>(null);
  const [uji, setUji] = useState<HasilUjiPenawaran | null>(null);
  const [st, setSt] = useState<RingkasanPenawaran | null>(null);
  const [tidakAda, setTidakAda] = useState(false);
  const [tampilUji, setTampilUji] = useState(false);
  const [tautan, setTautan] = useState<TautanTerbit | null>(null);
  const [lembar, setLembar] = useState(false);
  const [salin, setSalin] = useState("");
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [atestasi, setAtestasi] = useState([false, false, false]);
  const [pekerja, setPekerja] = useState(4);
  const kunci = useRef("");
  const dialog = useRef<HTMLDialogElement>(null);

  const pasang = useCallback(([u, s, k]: Awaited<ReturnType<typeof ambil>>) => {
    setUji(u);
    setSt(s);
    setInfo(k.pesanan.find((p) => p.idPenawaran === idp) ?? null);
    if (s.status !== "draf") setTampilUji(true);
    setTautan(bacaTautan(idp));
  }, [idp]);
  const muat = useCallback(() => ambil(idp).then(pasang), [idp, pasang]);

  useEffect(() => {
    ambil(idp).then(pasang).catch((e) => (e instanceof GalatApi && ["AKSES_DITOLAK", "INPUT_TIDAK_VALID"].includes(e.kode) ? setTidakAda(true) : setPesan(t.gagal)));
  }, [idp, pasang]);

  // Saat menunggu pembeli atau kunci, perbarui status sendiri.
  useEffect(() => {
    if (!st || !["dibagikan", "diusulkan_pembeli"].includes(st.status)) return;
    const i = window.setInterval(() => apiPemasok<RingkasanPenawaran>(`/api/penawaran/${idp}`).then(setSt).catch(() => {}), 8000);
    return () => window.clearInterval(i);
  }, [st, idp]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (lembar && !d.open) d.showModal();
    if (!lembar && d.open) d.close();
  }, [lembar]);
  // Next 16 menyimpan halaman lama tersembunyi (Activity); dialog modal yang tertinggal membuat dokumen inert.
  useEffect(() => () => dialog.current?.close(), []);

  const satuan = info ? (id.app.satuan as Record<string, string>)[info.produk] ?? "" : "";

  const terbitkan = async () => {
    setSibuk(true);
    setPesan("");
    try {
      const r = await apiPemasok<TautanTerbit>(`/api/penawaran/${idp}/tautan`, { method: "POST", json: {} });
      sessionStorage.setItem(kunciTautan(idp), JSON.stringify(r));
      setTautan(r);
      setLembar(true);
      apiPemasok<RingkasanPenawaran>(`/api/penawaran/${idp}`).then(setSt).catch(() => {});
    } catch (e) {
      setPesan(e instanceof GalatApi && e.kode === "DATA_BELUM_SAH" ? t.belumSahGalat : t.gagal);
    } finally {
      setSibuk(false);
    }
  };

  const urlPembeli = tautan ? `${typeof window !== "undefined" ? window.location.origin : ""}/b/${tautan.token}` : "";
  const pesanWa = tautan && info
    ? t.pesanIsi.replace("{n}", formatAngka(info.jumlah)).replace("{s}", satuan).replace("{usaha}", namaUsaha).replace("{url}", urlPembeli).replace("{t}", formatTanggal(tautan.kedaluwarsaPada.slice(0, 10)))
    : "";

  const salinPesan = async () => {
    try {
      await navigator.clipboard.writeText(pesanWa);
      setSalin(tb.disalin);
    } catch {
      setSalin("");
    }
  };

  // FR-PROOF-05: teks saksi di luar server berisi tautan cek dan 8 karakter awal sidik jari.
  const teksSaksi = (b: { hash: string; sidikJari8: string }) =>
    t.saksiIsi
      .replace("{usaha}", namaUsaha)
      .replace("{jadwal}", (st?.respons?.pilihan?.tenggat ?? []).map((x) => `${formatAngka(x.jumlah)} ${satuan} · ${slot(x)}`).join("\n"))
      .replace("{h}", b.sidikJari8)
      .replace("{url}", `${window.location.origin}/cek/${b.hash}`);

  const perluAtestasi = !!st?.perluAtestasi;
  const atestasiLengkap = atestasi[0] && atestasi[1];
  const usulanTidakAman = st?.respons?.jenis === "usul" && st.respons.usulanAman === false;
  const bolehKunci = !!st?.respons && st.respons.jenis !== "tolak" && !usulanTidakAman && (!perluAtestasi || atestasiLengkap);

  // FR-BUY-01: cabut tautan yang salah kirim; pembeli tidak bisa membukanya lagi, UMKM bisa membagikan ulang.
  const cabut = async () => {
    if (!window.confirm(tb.cabutYakin)) return;
    setSibuk(true);
    try {
      await apiPemasok(`/api/penawaran/${idp}/tautan`, { method: "DELETE" });
      sessionStorage.removeItem(kunciTautan(idp));
      setTautan(null);
      setLembar(false);
      setPesan(tb.dicabut);
      await muat();
    } catch {
      setPesan(t.gagal);
    } finally {
      setSibuk(false);
    }
  };

  const kunciJanji = async () => {
    if (!st?.respons || !bolehKunci || sibuk) return;
    setSibuk(true);
    setPesan("");
    kunci.current ||= crypto.randomUUID();
    try {
      await apiPemasok(`/api/penawaran/${idp}/konfirmasi`, {
        method: "POST",
        kunci: kunci.current,
        json: {
          idRespons: st.respons.idRespons,
          ...(perluAtestasi ? { atestasi: { sebagaiKepalaProduksi: true, persetujuanPekerja: true, upah: true, konsumsi: atestasi[2], jumlahPekerja: pekerja } } : {}),
        },
      });
      kunci.current = "";
      await muat();
    } catch (e) {
      const kode = e instanceof GalatApi ? e.kode : "";
      if (kode !== "LAYANAN_TIDAK_TERSEDIA") kunci.current = "";
      setPesan(kode === "DATA_BERUBAH" ? t.dataBerubah : kode === "ATESTASI_DIPERLUKAN" ? t.atestasiKurang : kode === "DATA_BELUM_SAH" ? t.belumSahGalat : t.gagal);
      if (kode === "DATA_BERUBAH") muat().catch(() => {});
    } finally {
      setSibuk(false);
    }
  };

  if (tidakAda) {
    return (
      <div className="grid max-w-[880px] gap-4">
        <Link href="/beranda" className="inline-flex w-fit items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
          <ArrowLeft className="size-4" aria-hidden />
          {t.kembali}
        </Link>
        <p className="rounded-[var(--radius-lg)] border border-line bg-surface p-5 text-[15px]">{t.tidakDitemukan}</p>
      </div>
    );
  }

  const b0 = uji?.tenggat[0];
  const terkunci = !!st?.kesepakatan;
  const tenggatJanji = st?.kesepakatan?.tenggat ?? st?.respons?.pilihan?.tenggat;
  const status = terkunci ? "terkunci" : st?.respons && st.respons.jenis !== "tolak" ? "diterima" : st?.status === "dibagikan" ? "menungguPembeli" : tampilUji && uji ? (uji.statusAsli === "butuh_data_kalender" ? "perkiraan" : uji.statusAsli) : "belumDiuji";
  const tahapUji = b0?.skenarioTerburuk?.namaTahap ?? b0?.tahapPembatas.namaTahap ?? "";
  const deltaUji = Math.max(0, ...Object.values(uji?.delta ?? {}));

  return (
    <div className="grid gap-5">
      <Link href="/beranda" className="inline-flex w-fit items-center gap-1.5 rounded-lg text-[14px] font-semibold text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        {t.kembali}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.7rem,3.6vw,2.4rem)] leading-[1.05] tracking-[-0.03em] text-navy">
            {info ? `${info.label} · ${formatAngka(info.jumlah)} ${satuan}` : t.memuat}
          </h1>
          {uji && <p className="num mt-1 text-[15px] text-muted">{t.permintaan}: {uji.tenggatDiminta.map((x) => `${formatAngka(x.jumlah)} ${slot(x)}`).join(" + ")}</p>}
        </div>
        <Lencana status={status} className="mt-1" />
      </div>

      {pesan && (
        <p role="alert" className="flex gap-2 rounded-xl border border-rawan-line bg-rawan-bg p-3.5 text-[14px] font-semibold text-rawan">
          <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-rawan-icon" aria-hidden />
          {pesan}
        </p>
      )}

      {/* D-28: chat dengan pembeli ada di menu Chat; penawaran juga bisa dikirim dari sana. */}
      {st && info && ["dibagikan", "diusulkan_pembeli", "disepakati", "ditolak", "kedaluwarsa"].includes(st.status) && (
        <TombolChat mulai={{ idPesanan: info.id }} label={id.app.ruangChat.chatPembeli} className="justify-items-start" />
      )}

      {!uji || !st ? (
        <p role="status" className="flex items-center gap-2 text-[15px] text-muted"><Detak ukuran={20} berputar />{t.memuat}</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px] lg:items-start">
          <div className="grid gap-5">
            <Kartu>
              <p className="text-[14px] text-muted">{t.ujiKetIsi.replace("{tahap}", tahapUji).replace("{d}", formatAngka(deltaUji)).replace("{s}", satuan)}</p>
              {!tampilUji && (
                <button type="button" onClick={() => setTampilUji(true)} className={`${tombolUtama} mt-4 w-full sm:w-auto`}>
                  <CloudLightning className="size-5" aria-hidden />
                  {t.uji}
                </button>
              )}
              {tampilUji && b0 && (
                <div className="anim-ganti mt-4 grid gap-4" role="status" aria-live="polite">
                  <p className="text-[15px] font-semibold">{tc.hasil[uji.statusAsli]}</p>
                  <div className="num grid grid-cols-3 gap-2">
                    {[
                      [b0.siapNominal, t.statLancarIsi.replace("{t}", slot(b0)), ""],
                      [b0.siapTerburuk, t.statApes, b0.kekurangan > 0 ? "text-rawan" : ""],
                      [b0.dibutuhkan, t.statButuhIsi.replace("{t}", slot(b0)), ""],
                    ].map(([n, l, k]) => (
                      <div key={l as string}>
                        <p className={`font-display text-[30px] leading-none tracking-[-0.02em] ${k || "text-navy"}`}>{formatAngka(n as number)}</p>
                        <p className="mt-1 text-[12px] leading-4 text-muted">{l}</p>
                      </div>
                    ))}
                  </div>
                  <div className="num grid gap-2.5 rounded-xl border border-line bg-background p-4">
                    {([[t.barLancar, b0.siapNominal, "bg-primary"], [t.barApes, b0.siapTerburuk, "bg-rawan-icon"]] as const).map(([label, n, warna]) => (
                      <div key={label} className="grid grid-cols-[92px_1fr_44px] items-center gap-2 text-[13px]">
                        <span className="text-muted">{label}</span>
                        <span className="relative h-3.5 rounded-full bg-sunken">
                          <span className={`absolute inset-y-0 left-0 rounded-full ${warna} transition-[width] duration-300`} style={{ width: `${Math.min(100, (n / Math.max(1, b0.dibutuhkan)) * 100)}%` }} />
                        </span>
                        <b className="text-right">{formatAngka(n)}</b>
                      </div>
                    ))}
                    {b0.kekurangan > 0 && <p className="text-right text-[12px] font-bold text-rawan">{t.kurang.replace("{n}", formatAngka(b0.kekurangan)).replace("tas", satuan)}</p>}
                  </div>
                  <details className="group rounded-xl border border-line">
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[14px] font-semibold text-primary">
                      {t.rincian}
                      <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" aria-hidden />
                    </summary>
                    <div className="grid gap-2 border-t border-line px-4 py-3 text-[14px]">
                      {uji.tenggat.map((x) => (
                        <p key={x.tanggal + x.batas} className="num">
                          {t.rincianKalimatIsi.replace("{t}", slot(x)).replace("{a}", formatAngka(x.siapNominal)).replace("{b}", formatAngka(x.siapTerburuk)).replace("{c}", formatAngka(x.dibutuhkan))}
                        </p>
                      ))}
                      {b0.skenarioTerburuk && <p className="text-[12px] text-muted">{t.hariApesIsi.replace("{t}", formatTanggal(b0.skenarioTerburuk.tanggal)).replace("{tahap}", b0.skenarioTerburuk.namaTahap)}</p>}
                      {!!uji.cadanganPemulihanMaksTahap && <p className="text-[12px] text-muted">{t.cadanganIsi.replace("{n}", formatAngka(uji.cadanganPemulihanMaksTahap)).replace("{s}", satuan)}</p>}
                      <p className="text-[12px] text-muted">{tc.sidik}: <span className="rounded bg-sunken px-1.5 font-mono font-semibold tracking-wider">{uji.sidikJari.slice(0, 8).toUpperCase()}</span></p>
                    </div>
                  </details>
                </div>
              )}
            </Kartu>

            {tampilUji && uji.status === "aman" && (
              <Kartu>
                {uji.perluPerubahan ? (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <h2 className="text-[17px] font-bold">{t.caraJudul.replace("{n}", String(uji.opsi.length))}</h2>
                      <span className="text-[13px] text-muted">{t.caraKet}</span>
                    </div>
                    <ul className="mt-3 grid gap-2.5">
                      {uji.opsi.map((o, i) => (
                        <li key={o.urutan} className="anim-naik rounded-xl border border-line p-3.5" style={{ animationDelay: `${120 + i * 45}ms` }}>
                          <div className="flex items-center gap-3">
                            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint text-[14px] font-extrabold text-tint-fg">{String.fromCharCode(65 + i)}</span>
                            <b className="text-[15px]">{o.tuas.map((r) => judulTuas(r, satuan, o.tenggat[1])).join(" + ")}</b>
                            <Lencana status="aman" className="ml-auto" />
                          </div>
                          <dl className="num mt-2.5 grid gap-1 pl-11 text-[13px]">
                            <div className="flex gap-2"><dt className="w-[110px] shrink-0 text-muted">{t.tenggat}</dt><dd>{o.tenggat.map((x) => `${formatAngka(x.jumlah)} ${slot(x)}`).join(" + ")}</dd></div>
                            <div className="flex gap-2"><dt className="w-[110px] shrink-0 text-muted">{t.biaya}</dt><dd>{formatRupiah(o.biaya)}</dd></div>
                            <div className="flex gap-2"><dt className="w-[110px] shrink-0 text-muted">{t.yangBertindak}</dt><dd>{pelaku(o.pemilikTindakan)}</dd></div>
                          </dl>
                          {o.pakaiLembur && <p className="mt-2 pl-11 text-[12px] font-semibold text-rawan">{t.lemburLabel}</p>}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="text-[15px] font-semibold text-aman">{tc.sudahAman}</p>
                )}
              </Kartu>
            )}
            {/* QA-02: kartu "Belum bisa dijanjikan" selalu tampil saat tidak aman, dengan atau tanpa perkiraan tanggal. */}
            {tampilUji && uji.status !== "aman" && (
              <Kartu className="grid gap-2">
                <Lencana status="ditahan" className="w-fit" />
                <p className="text-[15px]">
                  {uji.tanggalSemuaSiapTerburuk.status === "siap"
                    ? t.semuaSiapIsi.replace("{t}", slot(uji.tanggalSemuaSiapTerburuk))
                    : t.semuaSiapLewat}
                </p>
              </Kartu>
            )}
          </div>

          {/* UX-13: di HP, kartu janji terkunci / pilihan pembeli tampil lebih dulu. */}
          <div className={`grid gap-5 lg:sticky lg:top-16 ${terkunci || st.respons ? "order-first lg:order-none" : ""}`}>
            {!terkunci && !st.respons && (
              <Kartu>
                {uji.inputSah ? (
                  <p className="flex gap-2 rounded-lg bg-aman-bg px-3 py-2 text-[13px] text-aman">
                    <BadgeCheck className="mt-0.5 size-4 shrink-0 text-aman-icon" aria-hidden />
                    {t.gerbangSah}
                  </p>
                ) : (
                  <div className="grid gap-2 rounded-lg bg-sunken px-3 py-2 text-[13px]">
                    <p className="flex gap-2"><CircleDashed className="mt-0.5 size-4 shrink-0" aria-hidden />{t.gerbangBelum}</p>
                    <Link href="/kapasitas" className="font-semibold text-primary hover:underline">{t.keKapasitas}</Link>
                  </div>
                )}
                {st.status === "dibagikan" && <p className="mt-3 text-[13px] text-muted">{t.menungguPembeli}</p>}
                <button type="button" disabled={!tampilUji || !uji.inputSah || uji.status !== "aman"} aria-disabled={sibuk} onClick={tautan && st.status === "dibagikan" ? () => setLembar(true) : terbitkan} className={`${tombolUtama} mt-3 w-full`}>
                  {sibuk ? <Detak ukuran={20} berputar /> : <Share2 className="size-5" aria-hidden />}
                  {t.bagikan}
                </button>
                {!tampilUji && <p className="mt-2 text-center text-[13px] text-muted">{t.ujiDulu}</p>}
                {tautan && (
                  <a href={`/b/${tautan.token}`} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center justify-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
                    {t.bukaPembeli}
                    <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                )}
                {st.status === "dibagikan" && !tautan && (
                  <button type="button" onClick={terbitkan} className="mt-2 w-full text-center text-[13px] font-semibold text-primary hover:underline">{t.terbitkanUlang}</button>
                )}
              </Kartu>
            )}

            {!terkunci && st.respons?.jenis === "tolak" && (
              <Kartu><p className="text-[15px]">{t.ditolakPembeli.replace("{a}", st.respons.alasan ?? "")}</p></Kartu>
            )}

            {!terkunci && st.respons && st.respons.jenis !== "tolak" && (
              <Kartu className="border-2 border-primary">
                <p className="text-[16px] font-bold">{t.pilihanMasuk}</p>
                {st.respons.jenis === "usul" && <p className="mt-1 text-[14px] text-muted">{t.usulanPembeli}</p>}
                {usulanTidakAman && (
                  <p role="status" className="mt-3 flex gap-2 rounded-xl border border-rawan-line bg-rawan-bg p-3 text-[14px] font-semibold text-rawan">
                    <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-rawan-icon" aria-hidden />
                    {t.usulanTidakAman}
                  </p>
                )}
                {st.respons.pilihan && (
                  <dl className="num mt-3 grid gap-1.5 text-[14px]">
                    {st.respons.pilihan.tenggat.map((x) => (
                      <div key={x.tanggal + x.batas} className="flex justify-between"><dt className="text-muted">{slot(x)}</dt><dd className="font-bold">{formatAngka(x.jumlah)} {satuan}</dd></div>
                    ))}
                    <div className="flex justify-between"><dt className="text-muted">{t.biaya}</dt><dd className="font-semibold">{formatRupiah(st.respons.pilihan.biaya)}</dd></div>
                  </dl>
                )}
                {perluAtestasi && (
                  <fieldset className="mt-4 grid gap-2 rounded-xl border border-rawan-line bg-rawan-bg p-3 text-[13px]">
                    <legend className="px-1 font-semibold text-rawan">{t.lemburLabel}</legend>
                    {[...t.atestasi, t.konsumsi].map((s, i) => (
                      <label key={s} className="flex min-h-11 items-center gap-2.5">
                        <input type="checkbox" checked={atestasi[i]} onChange={(e) => setAtestasi((a) => a.map((v, j) => (j === i ? e.target.checked : v)))} className="size-5 accent-[var(--primary)]" />
                        {s}
                      </label>
                    ))}
                    <UndanganLembur idPenawaran={idp} pakai={setPekerja} />
                    <span className="font-semibold">{t.jumlahPekerja}</span>
                    <IsianAngka nilai={pekerja} ubah={setPekerja} label={t.jumlahPekerja} min={1} max={500} kecil />
                    <p className="text-[12px] text-muted">{t.atestasiCatatan}</p>
                  </fieldset>
                )}
                <button type="button" onClick={kunciJanji} disabled={!bolehKunci} aria-disabled={sibuk} className={`${tombolUtama} mt-4 w-full`}>
                  {sibuk ? <Detak ukuran={20} berputar /> : <Lock className="size-5" aria-hidden />}
                  {sibuk ? t.mengunci : t.kunci}
                </button>
                <p className="mt-2 flex items-center justify-center gap-1.5 text-[13px] text-muted">
                  <ShieldCheck className="size-4 text-aman-icon" aria-hidden />
                  {t.pesananLainAman}
                </p>
              </Kartu>
            )}

            {terkunci && (
              <Kartu className="grid justify-items-center gap-3 text-center">
                <div className="segel relative grid size-24 place-items-center rounded-full bg-navy shadow-[var(--shadow-cap)]" role="status">
                  <Detak ukuran={124} className="cincin-segel absolute text-jingga-300" />
                  <Lock className="size-10 text-jingga-300" aria-hidden />
                </div>
                <p className="text-[18px] font-bold text-navy">{t.terkunci}</p>
                <p className="text-[13px] text-muted">{t.terkunciIsi}</p>
                {st.respons?.pilihan && (
                  <ul className="num grid gap-1 text-[14px]">
                    {st.respons.pilihan.tenggat.map((x) => <li key={x.tanggal + x.batas}><b>{formatAngka(x.jumlah)} {satuan}</b> · {slot(x)}</li>)}
                  </ul>
                )}
                {st.kesepakatan?.bukti && (
                  <>
                    <div className="cetak w-full overflow-hidden rounded-2xl border-[1.5px] border-primary text-left shadow-[var(--shadow-cap)]">
                      <div className="flex items-center gap-2 border-b border-aman-line bg-aman-bg px-3.5 py-2.5 text-[14px] font-bold text-aman">
                        <ReceiptText className="size-4" aria-hidden />
                        {t.buktiTerbit}
                      </div>
                      <div className="num flex items-center justify-between px-3.5 py-3 text-[13px]">
                        <span className="text-muted">{id.app.cek.sidik}</span>
                        <span className="rounded bg-sunken px-1.5 font-mono font-semibold tracking-wider">{st.kesepakatan.bukti.sidikJari8}</span>
                      </div>
                      <div className="flex items-center gap-3 border-t border-line px-3.5 py-3">
                        <KodeQR teks={`${typeof window !== "undefined" ? window.location.origin : ""}/cek/${st.kesepakatan.bukti.hash}`} label={id.app.cek.qrLabel} ukuran={96} className="shrink-0 border border-line" />
                        <p className="text-[12px] text-muted">{id.app.cek.qr}</p>
                      </div>
                    </div>
                    <Link href={`/cek/${st.kesepakatan.bukti.hash}`} className={`${tombolUtama} h-11 w-full text-[15px]`}>
                      <CircleCheck className="size-4" aria-hidden />
                      {t.lihatBukti}
                    </Link>
                    <a href={`https://wa.me/?text=${encodeURIComponent(teksSaksi(st.kesepakatan.bukti))}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line-strong px-3 py-2 text-center text-[14px] font-semibold hover:bg-background">
                      <IkonWhatsApp className="size-5" />
                      {t.kirimSaksi}
                    </a>
                  </>
                )}
              </Kartu>
            )}
            {terkunci && info && st.kesepakatan?.status !== "selesai" && !(st.realisasi?.length) && (tenggatJanji?.length ?? 0) > 0 && (
              <Link
                href={`/pesanan/baru?${new URLSearchParams({ revisi: idp, label: info.label, jumlah: String(info.jumlah), produk: info.produk })}`}
                className={`${tombolGaris} h-11 text-[14px]`}
              >
                {t.revisi}
              </Link>
            )}
            {terkunci && tenggatJanji && (
              <CatatSerah idPenawaran={idp} tenggat={tenggatJanji} realisasi={st.realisasi ?? []} satuan={satuan} selesai={muat} />
            )}
          </div>
        </div>
      )}

      <dialog ref={dialog} className="lembar" onClose={() => setLembar(false)} aria-labelledby="judul-bagikan">
        <div className="rounded-t-[var(--radius-xl)] bg-surface p-5 shadow-[var(--shadow-sheet)] sm:rounded-[var(--radius-xl)]">
          <div className="flex items-center justify-between">
            <h2 id="judul-bagikan" className="text-[19px] font-bold">{tb.judul}</h2>
            <button type="button" onClick={() => setLembar(false)} aria-label={tb.tutup} className="grid size-11 place-items-center rounded-full text-muted hover:bg-sunken">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <p className="mt-3 text-[13px] font-semibold text-muted">{tb.pratinjau}</p>
          <pre className="mt-1.5 whitespace-pre-wrap rounded-xl [overflow-wrap:anywhere] bg-[#E7FFDB] p-3.5 font-sans text-[14px] leading-[1.55] text-foreground">{pesanWa}</pre>
          {tautan && urlPembeli && (
            <div className="mt-4 flex items-center gap-4 rounded-xl border border-line p-3">
              <KodeQR teks={urlPembeli} label={tb.qrLabel} ukuran={132} className="shrink-0 border border-line" />
              <p className="text-[14px] text-muted">{tb.qr}</p>
            </div>
          )}
          <div className="mt-4 grid gap-2.5">
            <a href={`https://wa.me/?text=${encodeURIComponent(pesanWa)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-fg hover:bg-primary-hover">
              <IkonWhatsApp className="size-5" />
              {tb.wa}
            </a>
            <button type="button" onClick={salinPesan} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line-strong font-semibold hover:bg-background">
              <Copy className="size-4" aria-hidden />
              {tb.salin}
            </button>
            {tautan && (
              <a href={`/b/${tautan.token}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
                {t.bukaPembeli}
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
          </div>
          {tautan && <p className="mt-2 text-center text-[12px] text-muted">{t.berlakuIsi.replace("{t}", formatTanggal(tautan.kedaluwarsaPada.slice(0, 10)))}</p>}
          {tautan && (
            <button type="button" onClick={cabut} aria-disabled={sibuk} className="mx-auto mt-1 flex h-11 items-center gap-1.5 px-3 text-[13px] font-semibold text-kurang hover:underline">
              <X className="size-3.5" aria-hidden />
              {tb.cabut}
            </button>
          )}
          <p role="status" aria-live="polite" className="mt-1 text-center text-[13px] font-semibold text-aman">{salin}</p>
        </div>
      </dialog>
    </div>
  );
}
