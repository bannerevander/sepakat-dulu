"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CirclePause, ClipboardPen, Info, Lock, MailCheck, OctagonX, ShieldCheck, TriangleExclamationPoint, X } from "lucide-react";
import type { PemilikTindakan } from "@sepakat/engine";
import id from "@/i18n/id.json";
import { Lencana } from "@/components/ui/Lencana";
import { IsianAngka, tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { Detak } from "./Detak";
import { TautanTidakBerlaku } from "./HalamanTunggal";
import { TombolChat } from "./TombolChat";
import { PerluMasukPembeli } from "./PerluMasukPembeli";
import { TombolKembali } from "./TombolKembali";
import { useAkun } from "@/lib/akun";
import type { GalatPenawaran, OpsiPembeli, RingkasanPembeli, SlotTenggat, TabelPembeli } from "@/server/kontrak";
import { formatAngka, formatRupiah, formatTanggal } from "@/lib/format";

const t = id.app.pembeli;

const slot = (s: SlotTenggat) => `${formatTanggal(s.tanggal)} ${s.batas === "sebelum_produksi" ? t.pagi : t.sore}`;
const pelaku: Record<PemilikTindakan, string> = { pembeli: t.pelakuPembeli, kepala_produksi: t.pelakuKepala, pemasok: t.pelakuPemasok, mitra: t.pelakuMitra };

class GalatApi extends Error {
  constructor(readonly kode: GalatPenawaran["kode"], readonly opsi?: OpsiPembeli[]) {
    super(kode);
  }
}

async function api<T>(url: string, init?: RequestInit & { kunci?: string }): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init?.body) headers["Content-Type"] = "application/json";
  if (init?.kunci) headers["Idempotency-Key"] = init.kunci;
  const r = await fetch(url, { ...init, headers, cache: "no-store" });
  const j = await r.json().catch(() => ({ kode: "LAYANAN_TIDAK_TERSEDIA" }));
  if (!r.ok) throw new GalatApi((j as GalatPenawaran).kode ?? "LAYANAN_TIDAK_TERSEDIA", (j as GalatPenawaran).opsi);
  return j as T;
}

// Simulasi di perangkat dari tabel kelayakan §10.4: tanpa kapasitas mentah, hasil sama dengan server.
function statusUsulan(tabel: TabelPembeli, indeks: number, q1: number): "aman" | "rapuh" | "tidak_layak" {
  const b = tabel.baris[indeks];
  if (!b) return "tidak_layak";
  const kumulatif = b.slotTenggat.length > 1 ? [q1, tabel.jumlah] : [tabel.jumlah];
  if (kumulatif.every((q, m) => q <= b.siapTerburuk[m])) return "aman";
  if (kumulatif.every((q, m) => q <= b.siapNominal[m])) return "rapuh";
  return "tidak_layak";
}

function KartuOpsi({ o, satuan, dipilih, pilih, huruf }: { o: OpsiPembeli; satuan: string; dipilih: boolean; pilih: () => void; huruf: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={dipilih}
      onClick={pilih}
      className={`w-full rounded-[var(--radius-lg)] border bg-surface p-4 text-left transition-colors ${dipilih ? "border-2 border-primary p-[15px]" : "border-line hover:border-indigo-200"}`}
    >
      <span className="flex items-center gap-2.5">
        <span className={`grid size-5 place-items-center rounded-full border-[1.5px] ${dipilih ? "border-primary" : "border-input"}`}>
          {dipilih && <span className="size-2.5 rounded-full bg-primary" />}
        </span>
        <b className="text-[16px]">{t.pilihan.replace("{k}", huruf)}</b>
        <Lencana status="aman" className="ml-auto" />
      </span>
      <span className="num mt-3 grid gap-1.5 text-[14px]">
        {o.tenggat.map((x) => (
          <span key={x.tanggal + x.batas} className="flex justify-between gap-3">
            <span className="text-muted">{slot(x)}</span>
            <b className="text-[19px]">{formatAngka(x.jumlah)} <small className="text-[13px] font-medium text-muted">{satuan}</small></b>
          </span>
        ))}
      </span>
      <span className="mt-3 grid gap-1 border-t border-line pt-2.5 text-[13px]">
        <span className="flex gap-2"><span className="w-28 shrink-0 text-muted">{t.prasyarat}</span>{t.prasyaratIsi.replace("{t}", formatTanggal(o.prasyarat.slice(0, 10)))}</span>
        <span className="flex gap-2"><span className="w-28 shrink-0 text-muted">{t.biaya}</span>{formatRupiah(o.biaya)}</span>
        <span className="flex gap-2"><span className="w-28 shrink-0 text-muted">{t.pelaku}</span>{[...new Set(o.pemilikTindakan.map((p) => pelaku[p]))].join(", ") || t.pelakuPemasok}</span>
      </span>
      {o.pakaiLembur && <span className="mt-2 block text-[12px] font-semibold text-rawan">{t.lemburIsi}</span>}
    </button>
  );
}

export function AlurPembeli({ token }: { token: string }) {
  const dasar = `/api/b/${token}`;
  const akun = useAkun();
  const [ringkas, setRingkas] = useState<RingkasanPembeli | null>(null);
  const [tidakBerlaku, setTidakBerlaku] = useState(false);
  const [tabel, setTabel] = useState<TabelPembeli | null>(null);
  const [langkah, setLangkah] = useState(1);
  const [minimum, setMinimum] = useState(0);
  const [semua, setSemua] = useState(false);
  const [bertahap, setBertahap] = useState(true);
  const [pilih, setPilih] = useState<string | "U">("");
  const [usulan, setUsulan] = useState(0);
  const [lembar, setLembar] = useState<"" | "coba" | "tolak">("");
  const [alasan, setAlasan] = useState(t.tolakAlasan[0]);
  const [catatan, setCatatan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState("");
  const kunci = useRef("");
  const dialog = useRef<HTMLDialogElement>(null);
  const judul = useRef<HTMLHeadingElement>(null);

  const muat = useCallback(async () => {
    try {
      const r = await api<RingkasanPembeli>(dasar);
      setRingkas(r);
      return r;
    } catch (e) {
      if (e instanceof GalatApi && e.kode === "TAUTAN_TIDAK_BERLAKU") setTidakBerlaku(true);
      else setPesan(t.gagal);
      return null;
    }
  }, [dasar]);

  useEffect(() => {
    api<RingkasanPembeli>(dasar)
      .then((r) => {
        setRingkas(r);
        setMinimum(r.minimumTercatat ?? r.tenggatDiminta[0]?.jumlah ?? r.jumlah);
        setBertahap(r.bolehBertahap);
      })
      .catch((e) => {
        if (e instanceof GalatApi && e.kode === "TAUTAN_TIDAK_BERLAKU") return setTidakBerlaku(true);
        // QA-09: tautan milik pembeli lain → pesan jelas, bukan "belum tersambung".
        setPesan(e instanceof GalatApi && e.kode === "TAUTAN_MILIK_AKUN_LAIN" ? id.app.perluMasuk.milikLain : t.gagal);
      });
  }, [dasar]);

  // Status menunggu bengkel: perbarui sendiri sampai janji terkunci.
  useEffect(() => {
    if (ringkas?.status !== "pilihan_diterima") return;
    const id = window.setInterval(() => document.visibilityState === "visible" && muat(), 8000);
    return () => window.clearInterval(id);
  }, [ringkas?.status, muat]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (lembar && !d.open) d.showModal();
    if (!lembar && d.open) d.close();
  }, [lembar]);
  // Next 16 menyimpan halaman lama tersembunyi (Activity); dialog modal yang tertinggal membuat dokumen inert.
  useEffect(() => () => dialog.current?.close(), []);

  const ke = (n: number) => {
    setLangkah(n);
    setPesan("");
    window.scrollTo({ top: 0, behavior: "smooth" });
    requestAnimationFrame(() => judul.current?.focus());
  };

  const galatKe = (e: unknown) => {
    if (e instanceof GalatApi && e.kode === "TAUTAN_TIDAK_BERLAKU") return setTidakBerlaku(true);
    // D-26: menjawab penawaran wajib akun pembeli; pesanan milik akun lain ditolak.
    if (e instanceof GalatApi && e.kode === "MASUK_DIPERLUKAN") return setPesan(id.app.perluMasuk.masukDulu);
    if (e instanceof GalatApi && e.kode === "KHUSUS_PEMBELI") return setPesan(id.app.perluMasuk.umkm);
    if (e instanceof GalatApi && e.kode === "TAUTAN_MILIK_AKUN_LAIN") return setPesan(id.app.perluMasuk.milikLain);
    if (e instanceof GalatApi && e.kode === "INPUT_TIDAK_VALID") return setPesan(t.jumlahTidakValid);
    setPesan(e instanceof GalatApi && e.kode === "TERLALU_SERING" ? t.terlaluSering : t.gagal);
  };

  const ambilTabel = async () => {
    const tb = await api<TabelPembeli>(`${dasar}/tabel`);
    setTabel(tb);
    setPilih(tb.opsi[0]?.idOpsi ?? "U");
    setUsulan(Math.min(tb.jumlah, Math.ceil(tb.minimumWajib / tb.kelipatanBatch) * tb.kelipatanBatch || tb.kelipatanBatch));
    return tb;
  };

  const kirimMinimum = async () => {
    if (!ringkas) return;
    setSibuk(true);
    try {
      const t1 = ringkas.tenggatDiminta[0]?.jumlah ?? ringkas.jumlah;
      await api(`${dasar}/minimum`, { method: "POST", body: JSON.stringify({ minimum: semua ? t1 : minimum, bertahap: ringkas.bolehBertahap && bertahap }) });
      await ambilTabel();
      ke(2);
    } catch (e) {
      galatKe(e);
    } finally {
      setSibuk(false);
    }
  };

  const kirimRespons = async (isi: object) => {
    if (!tabel) return;
    setSibuk(true);
    kunci.current ||= crypto.randomUUID();
    try {
      await api(`${dasar}/respons`, { method: "POST", kunci: kunci.current, body: JSON.stringify(isi) });
      kunci.current = "";
      setLembar("");
      await muat();
    } catch (e) {
      kunci.current = "";
      if (e instanceof GalatApi && e.kode === "DATA_BERUBAH") {
        await ambilTabel().catch(() => {});
        ke(2);
        setPesan(t.berubah);
      } else galatKe(e);
    } finally {
      setSibuk(false);
    }
  };

  const kirimPilihan = () => {
    if (!tabel) return;
    if (pilih === "U") kirimRespons({ jenis: "usul", sidikJari: tabel.sidikJari, jumlahPertama: usulan, indeksBaris: 0 });
    else kirimRespons({ jenis: "pilih", sidikJari: tabel.sidikJari, idOpsi: pilih });
  };

  if (tidakBerlaku) return <TautanTidakBerlaku />;

  const satuan = ringkas?.satuan ?? "";
  const t1 = ringkas?.tenggatDiminta[0];
  const t2 = ringkas?.tenggatDiminta[1];
  const opsiDipilih = tabel?.opsi.find((o) => o.idOpsi === pilih);
  const indeksOpsi = (o: OpsiPembeli) => String.fromCharCode(65 + (tabel?.opsi.indexOf(o) ?? 0));
  const statusU = tabel ? statusUsulan(tabel, 0, usulan) : "tidak_layak";
  const bisaUsul = !!tabel && tabel.baris[0]?.slotTenggat.length > 1;

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[520px] items-center gap-3 px-4 py-3">
          <Image src="/brand/logo.png" alt="" width={36} height={36} className="size-9" priority />
          <div className="min-w-0">
            <p className="text-[15px] font-bold leading-5">{ringkas?.namaUsaha ?? id.meta.nama}</p>
            {ringkas && (
              <p className="text-[12px] text-muted">
                {ringkas.status === "terkunci" ? id.app.status.terkunci : t.berlakuIsi.replace("{t}", formatTanggal(ringkas.berlakuSampai.slice(0, 10)))}
              </p>
            )}
          </div>
        </div>
      </header>

      <main id="isi" className="mx-auto max-w-[520px] px-4 pb-40 pt-5">
        <TombolKembali cadangan={akun.status === "pembeli" ? "/pembeli/pesanan" : "/"} className="mb-2" />
        {pesan && (
          <p role="alert" className="mb-4 flex gap-2 rounded-xl border border-rawan-line bg-rawan-bg p-3 text-[14px] font-semibold text-rawan">
            <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-rawan-icon" aria-hidden />
            {pesan}
          </p>
        )}

        {ringkas && !["terkunci", "ditolak"].includes(ringkas.status) && (
          <div className="mb-4">
            <PerluMasukPembeli akun={akun} />
          </div>
        )}

        {/* D-28: tanya langsung ke bengkel lewat menu Chat. */}
        {ringkas && akun.status === "pembeli" && <TombolChat mulai={{ token }} label={id.app.ruangChat.chatBengkel} className="mb-4" />}

        {!ringkas ? (
          pesan ? null : <p role="status" className="flex items-center gap-2 text-[15px] text-muted">
            <Detak ukuran={20} berputar />
            {t.memuat}
          </p>
        ) : ringkas.status === "terkunci" ? (
          <section className="grid gap-4 text-center">
            <div className="segel mx-auto grid size-20 place-items-center rounded-full bg-navy shadow-[var(--shadow-cap)]">
              <Lock className="size-9 text-jingga-300" aria-hidden />
            </div>
            <h1 className="font-display text-[30px] leading-tight tracking-[-0.03em] text-navy">{id.app.status.terkunci}</h1>
            {ringkas.pilihan && (
              <ul className="num grid gap-1 text-[15px]">
                {ringkas.pilihan.tenggat.map((x) => <li key={x.tanggal + x.batas}><b>{formatAngka(x.jumlah)} {satuan}</b> · {slot(x)}</li>)}
              </ul>
            )}
            {ringkas.bukti && (
              <a href={`/cek/${ringkas.bukti.hash}`} className={`${tombolUtama} mx-auto`}>
                {t.lihatBukti} · <span className="font-mono tracking-wider">{ringkas.bukti.sidikJari8}</span>
              </a>
            )}
          </section>
        ) : ringkas.status === "ditolak" ? (
          <section className="grid gap-3 text-center">
            <OctagonX className="mx-auto size-12 text-muted" aria-hidden />
            <h1 className="text-[22px] font-bold">{t.ditolakJudul}</h1>
            <p className="text-[15px] text-muted">{t.ditolakIsi}</p>
          </section>
        ) : ringkas.status === "pilihan_diterima" ? (
          <section className="grid justify-items-center gap-3 pt-6 text-center" role="status">
            <div className="segel grid size-16 place-items-center rounded-full bg-tint">
              <MailCheck className="size-8 text-primary" aria-hidden />
            </div>
            <h1 className="font-display text-[30px] leading-tight tracking-[-0.03em] text-navy">{t.terkirimJudul}</h1>
            {ringkas.pilihan && (
              <ul className="num grid gap-1 text-[15px]">
                {ringkas.pilihan.tenggat.map((x) => <li key={x.tanggal + x.batas}><b>{formatAngka(x.jumlah)} {satuan}</b> · {slot(x)}</li>)}
              </ul>
            )}
            <p className="max-w-[26rem] text-[15px] text-muted">{t.menungguKunci}</p>
            {akun.status === "pembeli" && (
              <Link href="/pembeli/pesanan" className="inline-flex h-11 items-center justify-self-center rounded-xl border border-line-strong px-4 text-[15px] font-semibold hover:bg-background">{id.app.saya.lihat}</Link>
            )}
          </section>
        ) : (
          <div key={langkah} className="langkah-maju grid gap-5">
            <div className="flex items-center gap-3 text-[13px] text-muted">
              <div className="flex w-24 gap-1" aria-hidden>
                {[1, 2, 3].map((i) => (
                  <span key={i} className="relative h-1 flex-1 overflow-hidden rounded-full bg-line">
                    <span className={`absolute inset-0 origin-left bg-primary transition-transform duration-300 ${i <= langkah ? "scale-x-100" : "scale-x-0"}`} />
                  </span>
                ))}
              </div>
              {t.langkah.replace("{n}", String(langkah))}
            </div>

            {langkah === 1 && t1 && (
              <>
                <h1 ref={judul} tabIndex={-1} className="text-[26px] font-bold leading-8 tracking-[-0.015em] outline-none">
                  {t.q1Isi.replace("{n}", formatAngka(t1.jumlah)).replace("{s}", satuan).replace("{t}", slot(t1))}
                </h1>
                <p className="-mt-2 text-[15px] text-muted">{t.q1Ket}</p>
                <div>
                  <p className="mb-2 text-[15px] font-semibold">{t.wajibIsi.replace("{t}", slot(t1))}</p>
                  <div className={semua ? "pointer-events-none opacity-50" : ""}>
                    <IsianAngka nilai={minimum} ubah={setMinimum} label={t.wajibIsi.replace("{t}", slot(t1))} satuan={satuan} min={0} max={t1.jumlah} />
                  </div>
                  <label className="mt-2 flex min-h-11 items-center gap-2.5 text-[15px]">
                    <input type="checkbox" checked={semua} onChange={(e) => setSemua(e.target.checked)} className="size-5 accent-[var(--primary)]" />
                    {t.semuaIsi.replace("{n}", formatAngka(t1.jumlah)).replace("{s}", satuan).replace("{t}", slot(t1))}
                  </label>
                </div>
                {ringkas.bolehBertahap && t2 && (
                  <fieldset>
                    <legend className="mb-2 text-[15px] font-semibold">{t.q2}</legend>
                    <div className="grid gap-2">
                      {([[true, t.yaIsi.replace("{t}", slot(t2))], [false, t.tidak]] as const).map(([v, label]) => (
                        <label key={String(v)} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border bg-surface px-3.5 text-[15px] ${bertahap === v ? "border-2 border-primary px-[13px]" : "border-line-strong"}`}>
                          <input type="radio" name="bertahap" checked={bertahap === v} onChange={() => setBertahap(v)} className="size-5 accent-[var(--primary)]" />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                <p className="flex gap-2 text-[13px] text-muted">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {t.privasi}
                </p>
              </>
            )}

            {langkah === 2 && tabel && t1 && (
              <>
                <h1 ref={judul} tabIndex={-1} className="text-[24px] font-bold leading-8 tracking-[-0.015em] outline-none">{t.pilihJudul}</h1>
                <div className="flex items-center gap-2.5 rounded-xl bg-sunken px-3.5 py-2.5 text-[14px]">
                  <ClipboardPen className="size-4 shrink-0 text-muted" aria-hidden />
                  <span className="num">
                    {t.kebutuhanIsi.replace("{n}", formatAngka(tabel.minimumWajib)).replace("{s}", satuan).replace("{t}", slot(t1))} · {tabel.bertahap ? t.duaKali : t.sekaligus}
                  </span>
                  <button type="button" onClick={() => ke(1)} className="ml-auto min-h-9 rounded-lg px-2 text-[14px] font-semibold text-primary hover:underline">{t.ubah}</button>
                </div>
                {tabel.opsi.length === 0 ? (
                  <div className="flex gap-3 rounded-xl border border-line-strong bg-sunken p-4">
                    <CirclePause className="mt-0.5 size-6 shrink-0 text-[var(--status-ditahan-icon)]" aria-hidden />
                    <div>
                      <p className="font-bold">{id.app.status.ditahan}</p>
                      <p className="text-[14px] text-muted">{t.tidakAdaOpsi}</p>
                    </div>
                  </div>
                ) : (
                  <ul className="grid gap-3" role="radiogroup" aria-label={t.pilihJudul}>
                    {tabel.opsi.map((o) => (
                      <li key={o.idOpsi}>
                        <KartuOpsi o={o} satuan={satuan} dipilih={pilih === o.idOpsi} pilih={() => setPilih(o.idOpsi)} huruf={indeksOpsi(o)} />
                      </li>
                    ))}
                  </ul>
                )}
                {bisaUsul && (
                  <button type="button" onClick={() => setLembar("coba")} className="inline-flex h-12 items-center justify-center rounded-xl bg-tint font-semibold text-tint-fg hover:bg-indigo-100">
                    {t.coba}
                  </button>
                )}
                {pilih === "U" && t2 && (
                  <p className="num rounded-xl border border-indigo-200 bg-tint px-3.5 py-2.5 text-[14px] text-tint-fg">
                    {t.usulan}: {formatAngka(usulan)} {slot(t1)} + {formatAngka(tabel.jumlah - usulan)} {slot(t2)}
                  </p>
                )}
                <button type="button" onClick={() => setLembar("tolak")} className="w-fit text-[14px] font-semibold text-muted underline-offset-2 hover:underline">{t.tolak}</button>
              </>
            )}

            {langkah === 3 && tabel && (
              <>
                <h1 ref={judul} tabIndex={-1} className="text-[24px] font-bold leading-8 tracking-[-0.015em] outline-none">{t.periksaJudul}</h1>
                <dl className="num grid gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-4 text-[14px]">
                  <div className="grid gap-1">
                    <dt className="text-muted">{t.jadwal}</dt>
                    {(opsiDipilih?.tenggat ?? (t1 && t2 ? [{ ...t1, jumlah: usulan }, { ...t2, jumlah: tabel.jumlah - usulan }] : [])).filter((x) => x.jumlah > 0).map((x) => (
                      <dd key={x.tanggal + x.batas} className="flex justify-between font-semibold"><span>{slot(x)}</span><span>{formatAngka(x.jumlah)} {satuan}</span></dd>
                    ))}
                  </div>
                  {opsiDipilih && (
                    <>
                      <div className="flex justify-between gap-3"><dt className="text-muted">{t.prasyarat}</dt><dd className="text-right font-semibold">{t.prasyaratIsi.replace("{t}", formatTanggal(opsiDipilih.prasyarat.slice(0, 10)))}</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-muted">{t.biaya}</dt><dd className="font-semibold">{formatRupiah(opsiDipilih.biaya)}</dd></div>
                    </>
                  )}
                  <div className="flex items-center justify-between gap-3"><dt className="text-muted">{t.status}</dt><dd><Lencana status={opsiDipilih ? "aman" : statusU} /></dd></div>
                </dl>
                <button type="button" onClick={() => ke(2)} className="inline-flex w-fit items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
                  <ArrowLeft className="size-4" aria-hidden />
                  {t.ubah}
                </button>
              </>
            )}
          </div>
        )}
      </main>

      {ringkas?.status === "menunggu_jawaban" && (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-surface/95 backdrop-blur" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
          <div className="mx-auto grid max-w-[520px] gap-1.5 px-4 pt-3">
            {langkah === 1 && (
              <button type="button" onClick={kirimMinimum} disabled={akun.status !== "pembeli"} aria-disabled={sibuk} className={tombolUtama}>
                {sibuk && <Detak ukuran={20} berputar />}
                {sibuk ? t.mengirim : t.lihat}
              </button>
            )}
            {langkah === 2 && tabel && (
              <button type="button" onClick={() => ke(3)} disabled={tabel.opsi.length === 0 && pilih !== "U"} className={tombolUtama}>
                {pilih === "U" ? t.kirimKebutuhan : t.kirimPilihan.replace("{k}", opsiDipilih ? indeksOpsi(opsiDipilih) : "")}
              </button>
            )}
            {langkah === 3 && (
              <button type="button" onClick={kirimPilihan} aria-disabled={sibuk} className={tombolUtama}>
                {sibuk && <Detak ukuran={20} berputar />}
                {sibuk ? t.mengirim : pilih === "U" && statusU !== "aman" ? t.kirimKebutuhan : t.kirim}
              </button>
            )}
            <p className="text-center text-[12px] text-muted">{t.catatanKunci}</p>
          </div>
        </div>
      )}

      <dialog ref={dialog} className="lembar" onClose={() => setLembar("")} aria-labelledby="judul-lembar">
        <div className="grid gap-4 rounded-t-[var(--radius-xl)] bg-surface p-5 shadow-[var(--shadow-sheet)] sm:rounded-[var(--radius-xl)]">
          <div className="flex items-center justify-between">
            <h2 id="judul-lembar" className="text-[19px] font-bold">{lembar === "tolak" ? t.tolakJudul : t1 ? t.cobaIsi.replace("{t}", slot(t1)) : t.coba}</h2>
            <button type="button" onClick={() => setLembar("")} aria-label={id.app.bagikan.tutup} className="grid size-11 place-items-center rounded-full text-muted hover:bg-sunken">
              <X className="size-5" aria-hidden />
            </button>
          </div>

          {lembar === "coba" && tabel && t2 && (
            <>
              <IsianAngka
                nilai={usulan}
                ubah={setUsulan}
                label={t.cobaIsi.replace("{t}", slot(t1!))}
                satuan={satuan}
                langkah={tabel.kelipatanBatch}
                min={Math.min(Math.max(tabel.kelipatanBatch, tabel.jumlah - tabel.kelipatanBatch), Math.ceil(tabel.minimumWajib / tabel.kelipatanBatch) * tabel.kelipatanBatch)}
                // QA-05: dua tenggat → tenggat 2 tidak boleh 0.
                max={Math.max(tabel.kelipatanBatch, tabel.jumlah - tabel.kelipatanBatch)}
              />
              <div className="num flex justify-between text-[14px] text-muted">
                <span>{t.sisaIsi.replace("{t}", slot(t2))}</span>
                <b className="text-foreground">{formatAngka(tabel.jumlah - usulan)} {satuan}</b>
              </div>
              {(() => {
                const G = statusU === "aman"
                  ? { I: ShieldCheck, k: "border-aman-line bg-aman-bg text-aman", ik: "text-aman-icon" }
                  : statusU === "rapuh"
                    ? { I: TriangleExclamationPoint, k: "border-rawan-line bg-rawan-bg text-rawan", ik: "text-rawan-icon" }
                    : { I: OctagonX, k: "border-kurang-line bg-kurang-bg text-kurang", ik: "text-kurang-icon" };
                return (
                  <div key={statusU} role="status" aria-live="polite" className={`anim-ganti flex gap-3 rounded-xl border p-3.5 ${G.k}`}>
                    <G.I className={`mt-0.5 size-6 shrink-0 ${G.ik}`} aria-hidden />
                    <p className="font-bold">{id.app.status[statusU]}</p>
                  </div>
                );
              })()}
              <div className="grid gap-2">
                <button type="button" onClick={() => { setPilih("U"); setLembar(""); }} className={tombolGaris}>
                  {statusU === "aman" ? t.pakai : t.kirimSebagaiKebutuhan}
                </button>
                {tabel.opsi[0] && (
                  <button type="button" onClick={() => { setPilih(tabel.opsi[0].idOpsi); setLembar(""); }} className={tombolUtama}>
                    {t.kembaliAman}
                  </button>
                )}
              </div>
            </>
          )}

          {lembar === "tolak" && (
            <>
              <fieldset className="grid gap-2">
                {t.tolakAlasan.map((a) => (
                  <label key={a} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
                    <input type="radio" name="alasan" checked={alasan === a} onChange={() => setAlasan(a)} className="size-5 accent-[var(--primary)]" />
                    {a}
                  </label>
                ))}
              </fieldset>
              <label className="grid gap-1.5 text-[15px] font-semibold">
                {t.tolakCatatan}
                <textarea value={catatan} maxLength={200} rows={2} onChange={(e) => setCatatan(e.target.value)} className="rounded-[var(--radius-md)] border border-input bg-surface p-3 text-[15px] font-normal outline-none focus-visible:border-primary" />
              </label>
              <p className="text-[13px] text-muted">{t.tolakKet}</p>
              <button
                type="button"
                aria-disabled={sibuk}
                onClick={() => kirimRespons({ jenis: "tolak", alasan: catatan.trim() ? `${alasan}: ${catatan.trim()}` : alasan })}
                className={tombolGaris}
              >
                {t.kirimTolak}
              </button>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
