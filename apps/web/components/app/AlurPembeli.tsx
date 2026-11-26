"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CircleCheck, CirclePause, ClipboardPen, Info, Lock, MailCheck, Minus, OctagonX, Plus, ShieldCheck, TriangleExclamationPoint, X } from "lucide-react";
import id from "@/i18n/id.json";
import { Lencana } from "@/components/ui/Lencana";
import { HASH_DEMO } from "@/lib/demo/data";
import { ubahDemo, useDemo, type KodeOpsi } from "@/lib/demo/state";
import { formatRupiah } from "@/lib/format";

const t = id.app.pembeli;
const tp = id.app.pesanan;
const OPSI = id.app.opsi;
const TOTAL = 500;
// shortcut: ambang tabel kelayakan K-DEMO (AT-01: nominal Kamis 400, terburuk 360); diganti tabel dari server (§10.4).
const statusKamis = (n: number) => (n <= 360 ? "aman" : n <= 400 ? "rapuh" : "tidak_layak");

function Langkah({ n }: { n: number }) {
  return (
    <div className="flex items-center gap-3 text-[13px] text-muted">
      <div className="flex w-24 gap-1" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span key={i} className="relative h-1 flex-1 overflow-hidden rounded-full bg-line">
            <span className={`absolute inset-0 origin-left bg-primary transition-transform duration-300 ${i <= n ? "scale-x-100" : "scale-x-0"}`} />
          </span>
        ))}
      </div>
      {t.langkah.replace("{n}", String(n))}
    </div>
  );
}

function Stepper({ nilai, ubah, min, max, label }: { nilai: number; ubah: (n: number) => void; min: number; max: number; label: string }) {
  return (
    <div className="flex h-14 items-stretch overflow-hidden rounded-[var(--radius-md)] border border-input bg-surface">
      <button type="button" onClick={() => ubah(Math.max(min, nilai - 20))} disabled={nilai <= min} aria-label={id.coba.kurangi} className="grid w-14 place-items-center bg-sunken hover:bg-line disabled:text-disabled">
        <Minus className="size-5" aria-hidden />
      </button>
      <label className="flex flex-1 items-center justify-center gap-1.5 border-x border-line">
        <span className="sr-only">{label}</span>
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={20}
          value={nilai}
          onChange={(e) => ubah(Number(e.target.value))}
          onBlur={(e) => ubah(Math.min(max, Math.max(min, Math.round(Number(e.target.value) / 20) * 20)))}
          className="num w-20 bg-transparent text-center text-[24px] font-bold outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        <span className="text-[15px] text-muted">{id.umum.tas}</span>
      </label>
      <button type="button" onClick={() => ubah(Math.min(max, nilai + 20))} disabled={nilai >= max} aria-label={id.coba.tambah} className="grid w-14 place-items-center bg-sunken hover:bg-line disabled:text-disabled">
        <Plus className="size-5" aria-hidden />
      </button>
    </div>
  );
}

export function AlurPembeli() {
  const demo = useDemo();
  const [langkah, setLangkah] = useState(1);
  const [arah, setArah] = useState<"maju" | "mundur" | "">("");
  const [minimum, setMinimum] = useState(340);
  const [semua, setSemua] = useState(false);
  const [duaKali, setDuaKali] = useState(true);
  const [pilih, setPilih] = useState<KodeOpsi>("A");
  const [usulan, setUsulan] = useState(400);
  const [lembar, setLembar] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const judul = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (lembar && !d.open) d.showModal();
    if (!lembar && d.open) d.close();
  }, [lembar]);
  // Next 16 menyimpan halaman lama tersembunyi (Activity); dialog modal yang tertinggal terbuka membuat seluruh dokumen inert.
  useEffect(() => () => dialog.current?.close(), []);
  useEffect(() => {
    if (arah) judul.current?.focus();
  }, [langkah, arah]);

  const pindah = (n: number) => {
    setArah(n > langkah ? "maju" : "mundur");
    setLangkah(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const wajib = semua || !duaKali ? TOTAL : minimum;
  const opsiValid = OPSI.filter((o) => o.kamis >= wajib && (duaKali || o.jumat === 0));
  const kurang = wajib - 360;
  const dipilih = pilih === "U" ? { kode: "U" as const, kamis: usulan, jumat: TOTAL - usulan } : (() => {
    const o = OPSI.find((x) => x.kode === pilih) ?? OPSI[0];
    return { kode: o.kode as KodeOpsi, kamis: o.kamis, jumat: o.jumat };
  })();
  const opsiTerpilih = OPSI.find((o) => o.kode === dipilih.kode);
  const amanUsulan = statusKamis(dipilih.kamis) === "aman";

  const kirim = () => {
    ubahDemo({ minimum: wajib, duaKali, pilihan: dipilih, terkunci: false, diuji: true });
    pindah(4);
  };

  const kelasLangkah = arah === "maju" ? "langkah-maju" : arah === "mundur" ? "langkah-mundur" : "";

  return (
    <div className="min-h-dvh bg-background">
      <div className="border-b border-jingga-200 bg-accent-tint py-1.5 text-center text-[12px] font-semibold text-accent-fg">{id.app.strip.mode} · {id.app.strip.data}</div>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[520px] items-center gap-3 px-4 py-3">
          <Image src="/brand/logo.png" alt="" width={36} height={36} className="size-9" priority />
          <div className="min-w-0">
            <p className="text-[15px] font-bold leading-5">{id.app.usaha}</p>
            <p className="text-[12px] text-muted">{demo.terkunci ? id.app.status.terkunci : t.berlaku}</p>
          </div>
        </div>
      </header>

      <main id="isi" className="mx-auto max-w-[520px] px-4 pb-40 pt-5">
        {demo.terkunci ? (
          <section className="grid gap-4 text-center">
            <div className="segel mx-auto grid size-20 place-items-center rounded-full bg-navy shadow-[var(--shadow-cap)]">
              <Lock className="size-9 text-jingga-300" aria-hidden />
            </div>
            <h1 className="font-display text-[30px] leading-tight tracking-[-0.03em] text-navy">{id.app.status.terkunci}</h1>
            <p className="num text-[15px] text-muted">{demo.pilihan?.kamis ?? 360} Kamis + {demo.pilihan?.jumat ?? 140} Jumat</p>
            <Link href={`/cek/${HASH_DEMO}`} className="mx-auto inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-fg hover:bg-primary-hover">
              <CircleCheck className="size-5" aria-hidden />
              {tp.lihatBukti}
            </Link>
          </section>
        ) : (
          <div key={langkah} className={`grid gap-5 ${kelasLangkah}`}>
            {langkah <= 3 && <Langkah n={langkah} />}

            {langkah === 1 && (
              <>
                <h1 ref={judul} tabIndex={-1} className="text-[26px] font-bold leading-8 tracking-[-0.015em] outline-none">{t.q1}</h1>
                <p className="-mt-2 text-[15px] text-muted">{t.q1Ket}</p>
                <div>
                  <p className="mb-2 text-[15px] font-semibold">{t.wajibLabel}</p>
                  <div className={semua ? "pointer-events-none opacity-50" : ""}>
                    <Stepper nilai={minimum} ubah={setMinimum} min={20} max={TOTAL} label={t.wajibLabel} />
                  </div>
                  <label className="mt-2 flex min-h-11 items-center gap-2.5 text-[15px]">
                    <input type="checkbox" checked={semua} onChange={(e) => setSemua(e.target.checked)} className="size-5 accent-[var(--primary)]" />
                    {t.semua}
                  </label>
                </div>
                <fieldset>
                  <legend className="mb-2 text-[15px] font-semibold">{t.q2}</legend>
                  <div className="grid gap-2">
                    {[
                      [true, t.ya],
                      [false, t.tidak],
                    ].map(([v, label]) => (
                      <label key={String(v)} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border bg-surface px-3.5 text-[15px] ${duaKali === v ? "border-2 border-primary px-[13px]" : "border-line-strong"}`}>
                        <input type="radio" name="duakali" checked={duaKali === v} onChange={() => setDuaKali(v as boolean)} className="size-5 accent-[var(--primary)]" />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <p className="flex gap-2 text-[13px] text-muted">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {t.privasi}
                </p>
              </>
            )}

            {langkah === 2 && (
              <>
                <h1 ref={judul} tabIndex={-1} className="text-[24px] font-bold leading-8 tracking-[-0.015em] outline-none">{t.pilihJudul}</h1>
                <div className="flex items-center gap-2.5 rounded-xl bg-sunken px-3.5 py-2.5 text-[14px]">
                  <ClipboardPen className="size-4 shrink-0 text-muted" aria-hidden />
                  <span className="num">
                    {t.kebutuhan.replace("{n}", String(wajib))} · {duaKali ? t.duaKali : t.sekaligus}
                  </span>
                  <button type="button" onClick={() => pindah(1)} className="ml-auto min-h-9 rounded-lg px-2 text-[14px] font-semibold text-primary hover:underline">{t.ubah}</button>
                </div>

                {opsiValid.length === 0 ? (
                  <div className="flex gap-3 rounded-xl border border-line-strong bg-sunken p-4">
                    <CirclePause className="mt-0.5 size-6 shrink-0 text-[var(--status-ditahan-icon)]" aria-hidden />
                    <div>
                      <p className="font-bold">{id.app.status.ditahan}</p>
                      <p className="num text-[14px] text-muted">{t.ditahanIsi.replace("{w}", String(wajib)).replace("{k}", String(kurang))}</p>
                    </div>
                  </div>
                ) : (
                  <ul className="grid gap-3" role="radiogroup" aria-label={t.pilihJudul}>
                    {opsiValid.map((o) => (
                      <li key={o.kode}>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={pilih === o.kode}
                          onClick={() => setPilih(o.kode as KodeOpsi)}
                          className={`w-full rounded-[var(--radius-lg)] border bg-surface p-4 text-left transition-colors ${pilih === o.kode ? "border-2 border-primary p-[15px]" : "border-line hover:border-indigo-200"}`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className={`grid size-5 place-items-center rounded-full border-[1.5px] ${pilih === o.kode ? "border-primary" : "border-input"}`}>
                              {pilih === o.kode && <span className="size-2.5 rounded-full bg-primary" />}
                            </span>
                            <b className="text-[16px]">{t.pilihan.replace("{k}", o.kode)}</b>
                            <Lencana status="aman" className="ml-auto" />
                          </span>
                          <span className="num mt-3 grid gap-1.5 text-[14px]">
                            <span className="flex justify-between"><span className="text-muted">{tp.kamis} {t.wib}</span><b className="text-[19px]">{o.kamis} <small className="text-[13px] font-medium text-muted">{id.umum.tas}</small></b></span>
                            <span className="flex justify-between"><span className="text-muted">{tp.jumat} {t.wib}</span><b className="text-[19px]">{o.jumat} <small className="text-[13px] font-medium text-muted">{id.umum.tas}</small></b></span>
                          </span>
                          <span className="mt-3 grid gap-1 border-t border-line pt-2.5 text-[13px]">
                            <span className="flex gap-2"><span className="w-28 shrink-0 text-muted">{tp.berubah}</span>{o.berubah}</span>
                            {o.syarat && <span className="flex gap-2"><span className="w-28 shrink-0 text-muted">{t.syarat}</span>{o.syarat}</span>}
                            <span className="flex gap-2"><span className="w-28 shrink-0 text-muted">{t.biaya}</span>{formatRupiah(o.biaya)}</span>
                            <span className="flex gap-2"><span className="w-28 shrink-0 text-muted">{t.pelaku}</span>{o.pelaku === "Pembeli" ? t.andaPembeli : o.pelaku}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <button type="button" onClick={() => setLembar(true)} className="inline-flex h-12 items-center justify-center rounded-xl bg-tint font-semibold text-tint-fg hover:bg-indigo-100">
                  {t.coba}
                </button>
                {pilih === "U" && (
                  <p className="num rounded-xl border border-indigo-200 bg-tint px-3.5 py-2.5 text-[14px] text-tint-fg">
                    {t.usulan}: {usulan} Kamis + {TOTAL - usulan} Jumat
                  </p>
                )}
              </>
            )}

            {langkah === 3 && (
              <>
                <h1 ref={judul} tabIndex={-1} className="text-[24px] font-bold leading-8 tracking-[-0.015em] outline-none">{t.periksaJudul}</h1>
                <dl className="num grid gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-4 text-[14px]">
                  <div className="flex justify-between gap-3"><dt className="text-muted">{t.jadwal}</dt><dd className="text-right font-semibold">{dipilih.kamis} Kamis, 3 Des · {dipilih.jumat} Jumat, 4 Des</dd></div>
                  {opsiTerpilih?.syarat && <div className="flex justify-between gap-3"><dt className="text-muted">{t.syarat}</dt><dd className="text-right font-semibold">{opsiTerpilih.syarat}</dd></div>}
                  <div className="flex justify-between gap-3"><dt className="text-muted">{t.biaya}</dt><dd className="font-semibold">{formatRupiah(opsiTerpilih?.biaya ?? 0)}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-muted">{t.pelaku}</dt><dd className="font-semibold">{opsiTerpilih?.pelaku ?? t.bengkel}</dd></div>
                  <div className="flex items-center justify-between gap-3"><dt className="text-muted">{t.status}</dt><dd><Lencana status={statusKamis(dipilih.kamis)} /></dd></div>
                </dl>
                <button type="button" onClick={() => pindah(2)} className="inline-flex w-fit items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
                  <ArrowLeft className="size-4" aria-hidden />
                  {t.ubah}
                </button>
              </>
            )}

            {langkah === 4 && (
              <section className="grid justify-items-center gap-3 pt-6 text-center">
                <div className="segel grid size-16 place-items-center rounded-full bg-tint">
                  <MailCheck className="size-8 text-primary" aria-hidden />
                </div>
                <h1 ref={judul} tabIndex={-1} className="font-display text-[30px] leading-tight tracking-[-0.03em] text-navy outline-none">{t.terkirimJudul}</h1>
                <p className="max-w-[26rem] text-[15px] text-muted">{t.terkirimIsi}</p>
                <Link href="/pesanan/k-demo" className="mt-2 inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-fg hover:bg-primary-hover">
                  {t.lanjutPemasok}
                </Link>
              </section>
            )}
          </div>
        )}
      </main>

      {!demo.terkunci && langkah <= 3 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-surface/95 backdrop-blur" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
          <div className="mx-auto grid max-w-[520px] gap-1.5 px-4 pt-3">
            {langkah === 1 && (
              <button type="button" onClick={() => pindah(2)} className="h-12 rounded-xl bg-primary font-semibold text-primary-fg hover:bg-primary-hover">{t.lihat}</button>
            )}
            {langkah === 2 && (
              <button
                type="button"
                onClick={() => pindah(3)}
                disabled={opsiValid.length === 0 && pilih !== "U"}
                className="h-12 rounded-xl bg-primary font-semibold text-primary-fg hover:bg-primary-hover disabled:bg-sunken disabled:text-disabled"
              >
                {t.kirimPilihan.replace("{k}", pilih === "U" ? "" : pilih).replace("  ", " ")}
              </button>
            )}
            {langkah === 3 && (
              <button type="button" onClick={kirim} className="h-12 rounded-xl bg-primary font-semibold text-primary-fg hover:bg-primary-hover">
                {amanUsulan || pilih !== "U" ? t.kirim : t.kirimKebutuhan}
              </button>
            )}
            <p className="text-center text-[12px] text-muted">{t.catatanKunci}</p>
          </div>
        </div>
      )}

      <dialog ref={dialog} className="lembar" onClose={() => setLembar(false)} aria-labelledby="judul-coba-lembar">
        <div className="grid gap-4 rounded-t-[var(--radius-xl)] bg-surface p-5 shadow-[var(--shadow-sheet)] sm:rounded-[var(--radius-xl)]">
          <div className="flex items-center justify-between">
            <h2 id="judul-coba-lembar" className="text-[19px] font-bold">{t.cobaJudul}</h2>
            <button type="button" onClick={() => setLembar(false)} aria-label={id.app.bagikan.tutup} className="grid size-11 place-items-center rounded-full text-muted hover:bg-sunken">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <Stepper nilai={usulan} ubah={setUsulan} min={Math.min(wajib, TOTAL)} max={TOTAL} label={t.cobaJudul} />
          <div className="num flex justify-between text-[14px] text-muted">
            <span>{t.sisaJumat}</span>
            <b className="text-foreground">{TOTAL - usulan} {id.umum.tas}</b>
          </div>
          {(() => {
            const s = statusKamis(usulan);
            const G = s === "aman" ? { I: ShieldCheck, k: "border-aman-line bg-aman-bg text-aman", ik: "text-aman-icon", isi: id.coba.status.aman.isi } : s === "rapuh" ? { I: TriangleExclamationPoint, k: "border-rawan-line bg-rawan-bg text-rawan", ik: "text-rawan-icon", isi: id.coba.status.rawan.isi } : { I: OctagonX, k: "border-kurang-line bg-kurang-bg text-kurang", ik: "text-kurang-icon", isi: id.coba.status.kurang.isi };
            return (
              <div key={s} role="status" aria-live="polite" className={`anim-ganti flex gap-3 rounded-xl border p-3.5 ${G.k}`}>
                <G.I className={`mt-0.5 size-6 shrink-0 ${G.ik}`} aria-hidden />
                <div>
                  <p className="font-bold">{id.app.status[s]}</p>
                  <p className="num text-[14px]">{G.isi.replace("{n}", String(usulan)).replace("{k}", String(usulan - 400))}</p>
                </div>
              </div>
            );
          })()}
          <div className="grid gap-2">
            <button
              type="button"
              onClick={() => {
                setPilih("U");
                setLembar(false);
              }}
              className="h-12 rounded-xl border border-line-strong font-semibold hover:bg-background"
            >
              {statusKamis(usulan) === "aman" ? t.pakai : t.kirimSebagaiKebutuhan}
            </button>
            <button
              type="button"
              onClick={() => {
                setPilih(opsiValid[0]?.kode as KodeOpsi ?? "A");
                setLembar(false);
              }}
              className="h-12 rounded-xl bg-primary font-semibold text-primary-fg hover:bg-primary-hover"
            >
              {t.kembaliAman}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
