"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowRight, ChevronDown, CloudLightning, OctagonX } from "lucide-react";
import { cariJalanAman, validasiInputMesin, type HasilJalanAman, type InputMesin, type KonfigTuas, type RincianTuas } from "@sepakat/engine";
import id from "@/i18n/id.json";
import { Lencana } from "@/components/ui/Lencana";
import { Bidang, IsianAngka, Kartu, KepalaHalaman, isian, tombolUtama } from "@/components/ui/dasar";
import { BATCH_KDEMO, HARI_KDEMO, inputKDemo } from "@/lib/demo/mesin";
import { formatAngka, formatRupiah, formatTanggal } from "@/lib/format";

const t = id.app.catat;
const tu = id.app.umum;
type Slot = "pagi" | "sore";
interface Tenggat { hari: number; slot: Slot }

// AT-08: tenggat pagi = sebelum produksi hari itu (dihitung sampai sore sebelumnya).
const batas = (s: Slot) => (s === "pagi" ? "sebelum_produksi" : "setelah_produksi");
const labelHari = (i: number) => formatTanggal(HARI_KDEMO[i]);
const labelSlot = (tanggal: string, slot: string) => `${formatTanggal(tanggal, true)} ${slot === "pagi" ? tu.pagi : tu.sore}`;

function judulTuas(r: RincianTuas) {
  if (r.kode === "L1") return t.tuas.L1.replace("{n}", formatAngka(r.jumlahUnit));
  if (r.kode === "L2") return t.tuas.L2.replace("{t}", formatTanggal(r.tanggalBaru));
  if (r.kode === "L3") return t.tuas.L3.replace("{t}", labelSlot(r.tanggalBaru, r.slotBaru));
  return t.tuas.L4.replace("{j}", String(r.totalJam));
}

function PilihHari({ id: idPilih, nilai, ubah, sampai = HARI_KDEMO.length }: { id: string; nilai: number; ubah: (n: number) => void; sampai?: number }) {
  return (
    <select id={idPilih} value={nilai} onChange={(e) => ubah(Number(e.target.value))} className={isian}>
      {HARI_KDEMO.slice(0, sampai).map((_, i) => (
        <option key={i} value={i}>{labelHari(i)}</option>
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
  const dariPermintaan = q.has("jumlah");
  const hariMinta = Number(q.get("hari"));
  const [label, setLabel] = useState(q.get("label") ?? "");
  const [jumlah, setJumlah] = useState(() => (Number(q.get("jumlah")) > 0 ? Number(q.get("jumlah")) : 500));
  const [terserah, setTerserah] = useState(0);
  const [stok, setStok] = useState(0);
  const [mulai, setMulai] = useState(1);
  const [dua, setDua] = useState(!dariPermintaan);
  const [t1, setT1] = useState<Tenggat>({ hari: dariPermintaan && hariMinta >= 0 && hariMinta < HARI_KDEMO.length ? hariMinta : 3, slot: "sore" });
  const [j1, setJ1] = useState(400);
  const [t2, setT2] = useState<Tenggat>({ hari: 4, slot: "sore" });
  const [geser, setGeser] = useState(false);
  const [minimum, setMinimum] = useState("");
  const [aturan, setAturan] = useState<"bertahap" | "wajib_lengkap">("bertahap");
  const [galat, setGalat] = useState<string[]>([]);
  const [hasil, setHasil] = useState<HasilJalanAman | null>(null);
  const ringkas = useRef<HTMLDivElement>(null);
  const hasilRef = useRef<HTMLHeadingElement>(null);

  const sisa = Math.max(0, jumlah - terserah);
  const pakaiDua = dua && aturan === "bertahap";

  const uji = () => {
    const daftar: string[] = [];
    if (!label.trim()) daftar.push(t.galat.labelKosong);
    if (!(jumlah > 0)) daftar.push(t.galat.jumlahKosong);
    const base = inputKDemo();
    const l4 = base.tuasDiizinkan.find((x) => x.kode === "L4") as KonfigTuas;
    const input: InputMesin = {
      ...base,
      sisaSerah: sisa,
      stokJadi: stok,
      mulaiProduksi: mulai,
      aturanSerah: aturan,
      minimumWajib: minimum === "" ? null : Number(minimum),
      tenggat: pakaiDua
        ? [
            { hari: t1.hari, batas: batas(t1.slot), jumlah: j1 },
            { hari: t2.hari, batas: batas(t2.slot), jumlah: sisa - j1 },
          ]
        : [{ hari: t1.hari, batas: batas(t1.slot), jumlah: sisa }],
      tuasDiizinkan: [
        ...(pakaiDua ? [{ kode: "L1" } as const] : []),
        { kode: "L2" },
        ...(geser ? [{ kode: "L3", indeksTenggat: pakaiDua ? 1 : 0 } as const] : []),
        l4,
      ],
    };
    if (daftar.length === 0) {
      const v = validasiInputMesin(input);
      if (!v.valid) {
        const kamus = t.galat as Record<string, string>;
        for (const g of v.galat) {
          const teks = kamus[g.kode] ?? t.galat.umum;
          if (!daftar.includes(teks)) daftar.push(teks);
        }
      }
    }
    setGalat(daftar);
    if (daftar.length) {
      setHasil(null);
      requestAnimationFrame(() => ringkas.current?.focus());
      return;
    }
    setHasil(cariJalanAman(input));
    requestAnimationFrame(() => hasilRef.current?.focus());
  };

  const asli = hasil?.hasilAsli;
  const status = hasil ? (hasil.statusAsli === "butuh_data_kalender" ? "perkiraan" : hasil.statusAsli) : null;
  const kelipatanSalah = galat.includes(t.galat.TENGGAT_BUKAN_KELIPATAN_BATCH);

  return (
    <div className="mx-auto grid max-w-[1080px] gap-6">
      <KepalaHalaman judul={t.judul} sub={t.sub} />

      <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:items-start">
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
              <PilihHari id="c-mulai" nilai={mulai} ubah={setMulai} sampai={3} />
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
                <PilihHari id="c-t1" nilai={t1.hari} ubah={(hari) => setT1({ ...t1, hari })} />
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
                    <PilihHari id="c-t2" nilai={t2.hari} ubah={(hari) => setT2({ ...t2, hari })} />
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

          <button type="submit" className={`${tombolUtama} w-full sm:w-auto sm:justify-self-start`}>
            <CloudLightning className="size-5" aria-hidden />
            {t.uji}
          </button>
          <p className="text-[13px] text-muted">{tu.demoTidakTersimpan}</p>
        </form>

        <div className="grid gap-5 lg:sticky lg:top-16" aria-live="polite">
          {hasil && asli && status && (
            <Kartu className="anim-ganti grid gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 ref={hasilRef} tabIndex={-1} className="text-[17px] font-bold outline-none">{t.hasilJudul}</h2>
                <Lencana status={status} />
              </div>
              <p className="text-[14px]">{t.hasil[hasil.statusAsli]}</p>
              <p className="text-[13px] text-muted">{t.hasilKet}</p>
              {asli.kartuBukti && (
                <ul className="num grid gap-2">
                  {asli.kartuBukti.baris.map((b) => (
                    <li key={b.urutanTenggat} className="rounded-xl border border-line bg-background p-3 text-[14px]">
                      <p className="font-semibold">{t.sampai} {labelSlot(b.tanggal, b.slot)}</p>
                      <dl className="mt-1.5 grid grid-cols-3 gap-2">
                        {[
                          [t.dibutuhkan, b.kebutuhanKumulatif, ""],
                          [t.lancar, b.siapNominal, ""],
                          [t.apes, b.siapTerburuk, b.kekurangan > 0 ? "text-rawan" : ""],
                        ].map(([l, n, k]) => (
                          <div key={l as string}>
                            <dt className="text-[12px] leading-4 text-muted">{l}</dt>
                            <dd className={`text-[20px] font-bold ${k}`}>{formatAngka(n as number)}</dd>
                          </div>
                        ))}
                      </dl>
                      {b.kekurangan > 0 && <p className="mt-1 text-[12px] font-bold text-rawan">{t.kurang.replace("{n}", formatAngka(b.kekurangan))}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Kartu>
          )}

          {hasil?.status === "aman" && (
            <Kartu className="grid gap-3">
              {hasil.perluPerubahan ? (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-[17px] font-bold">{t.cara}</h2>
                    <span className="text-[13px] text-muted">{t.caraKet}</span>
                  </div>
                  <ul className="grid gap-2.5">
                    {hasil.opsi.map((o, i) => (
                      <li key={o.urutan} className="anim-naik rounded-xl border border-line p-3.5" style={{ animationDelay: `${i * 45}ms` }}>
                        <div className="flex items-center gap-3">
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint text-[14px] font-extrabold text-tint-fg">{String.fromCharCode(65 + i)}</span>
                          <b className="text-[15px]">{o.tuas.map(judulTuas).join(" + ")}</b>
                        </div>
                        <dl className="num mt-2.5 grid gap-1 pl-11 text-[13px]">
                          <div className="flex gap-2"><dt className="w-[96px] shrink-0 text-muted">{id.app.pesanan.tenggat}</dt><dd>{o.tenggat.map((x) => `${formatAngka(x.jumlah)} ${labelSlot(x.tanggal, x.slot)}`).join(" + ")}</dd></div>
                          <div className="flex gap-2"><dt className="w-[96px] shrink-0 text-muted">{id.app.pesanan.biaya}</dt><dd>{formatRupiah(o.biaya)}</dd></div>
                          <div className="flex gap-2"><dt className="w-[96px] shrink-0 text-muted">{id.app.pesanan.yangBertindak}</dt><dd>{o.pemilikTindakan.map((p) => t.pelaku[p]).join(", ")}</dd></div>
                        </dl>
                        {o.pakaiLembur && <p className="mt-2 pl-11 text-[12px] font-semibold text-rawan">{id.app.pesanan.lemburLabel}</p>}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-[15px] font-semibold text-aman">{t.sudahAman}</p>
              )}
            </Kartu>
          )}

          {hasil?.status === "ditahan" && hasil.ditahan && (
            <Kartu className="grid gap-2">
              <Lencana status="ditahan" className="w-fit" />
              <p className="text-[15px] font-semibold">{t.ditahanIsi.replace("{k}", formatAngka(hasil.ditahan.kekuranganTerhadapMinimum))}</p>
              {hasil.ditahan.tanggalSemuaSiapTerburuk.status === "siap" && (
                <p className="text-[14px] text-muted">
                  {t.semuaSiap.replace("{t}", labelSlot(hasil.ditahan.tanggalSemuaSiapTerburuk.tanggal, hasil.ditahan.tanggalSemuaSiapTerburuk.slot))}
                </p>
              )}
            </Kartu>
          )}

          {hasil && asli?.kartuBukti && (
            <>
              <p className="text-[12px] text-muted">
                {t.sidik}: <span className="rounded bg-sunken px-1.5 font-mono font-semibold tracking-wider">{asli.kartuBukti.sidikJariInput.slice(0, 8).toUpperCase()}</span>
              </p>
              <Link href="/pesanan/k-demo" className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline">
                {t.lanjut}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
