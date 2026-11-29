"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, CheckCheck, FileText, MessageCircle, Package, Send, Store, X } from "lucide-react";
import id from "@/i18n/id.json";
import { tombolGaris, tombolUtama } from "@/components/ui/dasar";
import { formatAngka } from "@/lib/format";
import type { IsiPercakapan, Pesan, RingkasPercakapan, Sisi } from "@/server/chat/percakapan";

const t = id.app.ruangChat;
const ONLINE_MS = 2 * 60_000;
const satuan = (p: string) => (id.app.satuan as Record<string, string>)[p] ?? "";
const namaProduk = (p: string) => (id.app.produk as Record<string, string>)[p] ?? p;
const jam = (iso: string) => new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const hariJam = (iso: string) => {
  const d = new Date(iso);
  const hariIni = new Date().toDateString() === d.toDateString();
  return hariIni ? jam(iso) : new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" }).format(d);
};
const rtf = new Intl.RelativeTimeFormat("id-ID", { numeric: "auto" });
function statusOnline(iso: string | null, kini: number) {
  if (!iso || !kini) return "";
  const beda = kini - new Date(iso).getTime();
  if (beda < ONLINE_MS) return t.online;
  const menit = Math.round(beda / 60_000);
  const rel = menit < 60 ? rtf.format(-menit, "minute") : menit < 1440 ? rtf.format(-Math.round(menit / 60), "hour") : rtf.format(-Math.round(menit / 1440), "day");
  return t.terakhir.replace("{t}", rel);
}
const TERMINAL = ["PERCAKAPAN_TIDAK_ADA", "INPUT_TIDAK_VALID", "AKSES_DITOLAK"];
const teksGalat = (kode?: string) => (t.galat as Record<string, string>)[kode ?? ""] ?? t.galat.umum;

async function minta<T>(url: string, init?: RequestInit): Promise<{ ok: true; j: T } | { ok: false; kode?: string }> {
  const r = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...init?.headers } }).catch(() => null);
  const j = await r?.json().catch(() => null);
  if (r?.status === 401) {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/masuk?ke=" + encodeURIComponent(window.location.pathname));
  }
  return r?.ok ? { ok: true, j: j as T } : { ok: false, kode: (j as { kode?: string } | null)?.kode };
}

function Avatar({ nama, slug, foto, online }: { nama: string; slug: string | null; foto: number | null; online: boolean }) {
  return (
    <span className="relative shrink-0">
      {slug && foto ? (
        // eslint-disable-next-line @next/next/no-img-element -- foto usaha dari API sendiri.
        <img src={`/api/foto/${slug}?v=${foto}`} alt="" className="size-11 rounded-full object-cover" />
      ) : (
        <span className="grid size-11 place-items-center rounded-full bg-tint text-[16px] font-bold uppercase text-tint-fg" aria-hidden>{nama.slice(0, 1)}</span>
      )}
      {online && <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-surface bg-aman-icon" aria-hidden />}
    </span>
  );
}

/** D-28: ruang chat ala marketplace untuk pembeli dan UMKM (daftar + percakapan, dibaca, terakhir online, kartu penawaran). */
export function RuangChat({ sisi, dasar }: { sisi: Sisi; dasar: string }) {
  const router = useRouter();
  // R06-08: hanya UUID yang dipakai di URL API.
  const idParam = useParams<{ id?: string }>().id;
  const idAktif = idParam && /^[0-9a-f-]{36}$/i.test(idParam) ? idParam : undefined;
  const [daftar, setDaftar] = useState<RingkasPercakapan[] | null>(null);
  const [isiMentah, setIsi] = useState<IsiPercakapan | null>(null);
  const [teks, setTeks] = useState("");
  const [sibuk, setSibuk] = useState(false);
  // Galat dan pilihan penawaran milik percakapan tertentu; berpindah percakapan tidak membawa sisa percakapan lama.
  const [galatMentah, setGalatMentah] = useState({ id: "", teks: "" });
  const [pilihMentah, setPilihMentah] = useState<{ id: string; daftar: { idPenawaran: string; label: string; jumlah: number; produk: string }[] } | null>(null);
  const isi = isiMentah?.id === idAktif ? isiMentah : null;
  const galat = galatMentah.id === (idAktif ?? "") ? galatMentah.teks : "";
  const pilih = pilihMentah && pilihMentah.id === idAktif ? pilihMentah.daftar : null;
  const setGalat = (teks: string) => setGalatMentah({ id: idAktif ?? "", teks });
  const setPilih = (daftar: { idPenawaran: string; label: string; jumlah: number; produk: string }[] | null) =>
    setPilihMentah(daftar && idAktif ? { id: idAktif, daftar } : null);
  // Waktu "sekarang" diambil saat data masuk, bukan saat render (render harus murni).
  const [kini, setKini] = useState(0);
  const urut = useRef(0);
  const jejak = useRef("");
  const bawah = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const muat = () => minta<{ percakapan: RingkasPercakapan[] }>("/api/chat").then((r) => {
        if (!r.ok) return;
        setDaftar(r.j.percakapan);
        setKini(Date.now());
      });
    muat();
    const i = window.setInterval(() => document.visibilityState === "visible" && muat(), 8000);
    return () => window.clearInterval(i);
  }, [isi?.pesan.length]);

  const terima = useCallback((n: number, r: Awaited<ReturnType<typeof minta<IsiPercakapan>>>, id: string) => {
    if (n !== urut.current) return;
    if (r.ok) {
      setIsi(r.j);
      setKini(Date.now());
      // Lencana Chat di navigasi ikut diperbarui saat ada pesan baru yang baru saja ditandai dibaca.
      if (r.j.id + r.j.pesan.length !== jejak.current) window.dispatchEvent(new Event("chat-dibaca"));
      jejak.current = r.j.id + r.j.pesan.length;
    }
    else if (r.kode && TERMINAL.includes(r.kode)) setGalatMentah({ id, teks: teksGalat(r.kode) });
  }, []);

  useEffect(() => {
    if (!idAktif) return;
    let i = 0;
    const muat = async () => {
      const n = ++urut.current;
      const r = await minta<IsiPercakapan>(`/api/chat/${encodeURIComponent(idAktif)}?tandai=1`);
      // Galat yang tidak akan pulih (percakapan tidak ada / bukan milik akun ini): hentikan polling.
      if (!r.ok && r.kode && TERMINAL.includes(r.kode)) window.clearInterval(i);
      terima(n, r, idAktif);
    };
    muat();
    i = window.setInterval(() => document.visibilityState === "visible" && muat(), 4000);
    return () => window.clearInterval(i);
  }, [idAktif, terima]);

  const terakhir = isi?.pesan.at(-1)?.id;
  useEffect(() => {
    bawah.current?.scrollIntoView({ block: "end" });
  }, [terakhir]);

  const kirim = async () => {
    const isiTeks = teks.trim();
    if (!idAktif || !isiTeks || sibuk) return;
    setSibuk(true);
    setGalat("");
    const n = ++urut.current;
    const r = await minta<IsiPercakapan>(`/api/chat/${encodeURIComponent(idAktif)}`, { method: "POST", body: JSON.stringify({ isi: isiTeks }) });
    if (r.ok) {
      setTeks("");
      terima(n, r, idAktif);
    } else setGalat(teksGalat(r.kode));
    setSibuk(false);
  };

  const bukaPilihan = async () => {
    setGalat("");
    const r = await minta<{ pesanan: { idPenawaran: string | null; label: string; jumlah: number; produk: string; statusPenawaran: string | null }[] }>("/api/kotak-masuk");
    if (!r.ok) return setGalat(teksGalat(r.kode));
    setPilih(
      r.j.pesanan
        // Hanya penawaran yang sudah dibagikan (lolos pengesahan + Uji Hari Apes) dan masih menunggu jawaban.
        .filter((p) => p.idPenawaran && ["dibagikan", "diusulkan_pembeli"].includes(p.statusPenawaran ?? ""))
        .map((p) => ({ idPenawaran: p.idPenawaran!, label: p.label, jumlah: p.jumlah, produk: p.produk })),
    );
  };

  const kirimPenawaran = async (idPenawaran: string) => {
    if (!idAktif) return;
    setSibuk(true);
    setGalat("");
    const n = ++urut.current;
    const r = await minta<IsiPercakapan>(`/api/chat/${encodeURIComponent(idAktif)}/penawaran`, { method: "POST", body: JSON.stringify({ idPenawaran }) });
    if (r.ok) {
      setPilih(null);
      terima(n, r, idAktif);
    } else setGalat(teksGalat(r.kode));
    setSibuk(false);
  };

  // Pembeli membuka kartu penawaran lewat token khusus akunnya (D-26), lalu halaman penawaran biasa.
  const bukaKartu = async (idPesanan: string) => {
    const r = await minta<{ token: string }>(`/api/saya/pesanan/${idPesanan}/buka`, { method: "POST", body: "{}" });
    if (r.ok) router.push(`/b/${r.j.token}`);
    else setGalat(teksGalat(r.kode));
  };

  const KartuPenawaranChat = ({ m }: { m: Pesan }) => {
    const k = m.penawaran;
    if (!k) return <p className="text-[14px] italic text-muted">{t.penawaranHilang}</p>;
    return (
      <div className="grid min-w-[220px] gap-2">
        <p className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.06em] text-primary">
          <FileText className="size-4" aria-hidden />
          {t.kartuJudul}
        </p>
        <p className="num text-[16px] font-bold">{formatAngka(k.jumlah)} {satuan(k.produk)} · {namaProduk(k.produk)}</p>
        <p className="text-[13px] text-muted">{k.label} · {(t.status as Record<string, string>)[k.status] ?? k.status}</p>
        {sisi === "pembeli" ? (
          <button type="button" onClick={() => bukaKartu(k.idPesanan)} className={`${tombolUtama} h-10 text-[14px]`}>{t.bukaPenawaran}</button>
        ) : (
          <Link href={`/pesanan/${k.idPenawaran}`} className={`${tombolGaris} h-10 text-[14px]`}>{t.lihatPesanan}</Link>
        )}
      </div>
    );
  };

  const daftarEl = (
    <aside className={`${idAktif ? "hidden lg:flex" : "flex"} min-h-0 flex-col border-line lg:border-r`}>
      <div className="border-b border-line px-4 py-3">
        <h1 className="text-[18px] font-bold">{t.judul}</h1>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {daftar === null && <li className="p-4 text-[14px] text-muted">{t.memuat}</li>}
        {daftar?.length === 0 && <li className="p-4 text-[14px] text-muted">{sisi === "pembeli" ? t.kosongPembeli : t.kosongUmkm}</li>}
        {daftar?.map((c) => {
          const online = statusOnline(c.terakhirAktif, kini) === t.online;
          const pratinjau = c.jenisTerakhir === "penawaran" ? t.penawaranDikirim : c.pratinjau ?? t.belumAdaPesan;
          const ikonPenawaran = c.jenisTerakhir === "penawaran";
          return (
            <li key={c.id}>
              <Link
                href={`${dasar}/${c.id}`}
                aria-current={c.id === idAktif ? "page" : undefined}
                className={`flex items-center gap-3 border-b border-line px-4 py-3 transition-colors ${c.id === idAktif ? "bg-tint" : "hover:bg-background"}`}
              >
                <Avatar nama={c.lawan} slug={c.slug} foto={c.foto} online={online} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[15px] font-bold">{c.lawan}</span>
                    {c.pada && <span className="num shrink-0 text-[12px] text-muted">{hariJam(c.pada)}</span>}
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className={`truncate text-[13px] ${c.belumDibaca ? "font-semibold text-foreground" : "text-muted"}`}>
                      {ikonPenawaran && <FileText className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />}
                      {c.dariSaya && c.pratinjau !== null ? t.anda : ""}{pratinjau}
                    </span>
                    {c.belumDibaca > 0 && (
                      <span className="num grid min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-fg" aria-label={t.baru.replace("{n}", String(c.belumDibaca))}>
                        {c.belumDibaca}
                      </span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </aside>
  );

  const percakapanEl = idAktif ? (
    <section className="flex min-h-0 min-w-0 flex-col" aria-label={isi ? t.percakapanDengan.replace("{n}", isi.lawan) : t.judul}>
      <header className="flex items-center gap-3 border-b border-line px-3 py-2.5 sm:px-4">
        <Link href={dasar} className="grid size-10 place-items-center rounded-lg hover:bg-background lg:hidden" aria-label={t.kembali}>
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        {isi && <Avatar nama={isi.lawan} slug={isi.slug} foto={isi.foto} online={statusOnline(isi.terakhirAktif, kini) === t.online} />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-bold">{isi?.lawan ?? t.memuat}</span>
          <span className={`block text-[12px] ${statusOnline(isi?.terakhirAktif ?? null, kini) === t.online ? "font-semibold text-aman" : "text-muted"}`}>
            {statusOnline(isi?.terakhirAktif ?? null, kini)}
          </span>
        </span>
        {isi?.sisi === "pembeli" && isi.slug && (
          <Link href={`/bengkel/${isi.slug}`} aria-label={t.lihatBengkel} className="ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line-strong px-2.5 text-[13px] font-semibold hover:bg-background sm:px-3"><Store className="size-4" aria-hidden /><span className="hidden sm:inline">{t.lihatBengkel}</span></Link>
        )}
      </header>
      <div role="log" aria-live="polite" aria-label={t.riwayat} tabIndex={0} className="min-h-0 flex-1 overflow-y-auto bg-background px-3 py-4 sm:px-5">
        {isi && !isi.pesan.length && <p className="mx-auto mt-6 max-w-[320px] text-center text-[14px] text-muted">{t.mulaiPercakapan}</p>}
        <ul className="grid gap-2">
          {isi?.pesan.map((m) => {
            const saya = m.dari === isi.sisi;
            const dibaca = saya && !!isi.dibacaLawan && new Date(m.pada) <= new Date(isi.dibacaLawan);
            return (
              <li key={m.id} className={`grid min-w-0 max-w-[82%] gap-1 rounded-2xl px-3.5 py-2.5 text-[15px] shadow-sm ${saya ? "justify-self-end rounded-br-md" : "justify-self-start rounded-bl-md"} ${saya && m.jenis === "teks" ? "bg-primary text-primary-fg" : "border border-line bg-surface"}`}>
                <span className="sr-only">{saya ? t.anda : `${isi.lawan}: `}</span>
                {m.jenis === "penawaran" ? (
                  <KartuPenawaranChat m={m} />
                ) : (
                  <span className="whitespace-pre-wrap break-words">{m.isi}</span>
                )}
                <span className={`num flex items-center justify-end gap-1 text-[11px] ${saya && m.jenis === "teks" ? "text-primary-fg/80" : "text-muted"}`}>
                  {jam(m.pada)}
                  {saya && (dibaca ? <CheckCheck className={`size-3.5 ${m.jenis === "teks" ? "text-jingga-200" : "text-primary"}`} aria-label={t.dibaca} /> : <Check className="size-3.5" aria-label={t.terkirim} />)}
                </span>
              </li>
            );
          })}
        </ul>
        <div ref={bawah} />
      </div>
      {pilih && (
        <div className="grid gap-2 border-t border-line bg-surface p-3">
          <div className="flex items-center justify-between">
            <p className="text-[14px] font-bold">{t.pilihPenawaran}</p>
            <button type="button" onClick={() => setPilih(null)} aria-label={t.batal} className="grid size-9 place-items-center rounded-lg hover:bg-background"><X className="size-4" aria-hidden /></button>
          </div>
          {pilih.length ? (
            <ul className="grid max-h-[200px] gap-1.5 overflow-y-auto">
              {pilih.map((p) => (
                <li key={p.idPenawaran}>
                  <button type="button" disabled={sibuk} onClick={() => kirimPenawaran(p.idPenawaran)} className="flex w-full items-center gap-2 rounded-xl border border-line px-3 py-2 text-left text-[14px] hover:bg-background">
                    <Package className="size-4 shrink-0 text-primary" aria-hidden />
                    <span className="num font-semibold">{formatAngka(p.jumlah)} {satuan(p.produk)}</span>
                    <span className="truncate text-muted">· {p.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-muted">{t.tidakAdaPenawaran}</p>
          )}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          kirim();
        }}
        className="grid gap-2 border-t border-line bg-surface p-3"
      >
        {galat && <p role="alert" className="text-[13px] font-semibold text-kurang">{galat}</p>}
        <div className="flex items-end gap-2">
          {sisi === "pemasok" && (
            <button type="button" onClick={bukaPilihan} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-line-strong px-3 text-[14px] font-semibold text-primary hover:bg-background" aria-label={t.kirimPenawaran} title={t.kirimPenawaran}>
              <FileText className="size-5" aria-hidden />
              <span className="hidden sm:inline">{t.penawaranTombol}</span>
            </button>
          )}
          <label htmlFor="ruang-chat-isi" className="sr-only">{t.tulis}</label>
          <textarea
            id="ruang-chat-isi"
            value={teks}
            maxLength={1000}
            rows={1}
            onChange={(e) => setTeks(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                kirim();
              }
            }}
            placeholder={t.tulis}
            className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-input bg-surface px-3.5 py-2.5 text-[16px] outline-none focus-visible:border-primary"
          />
          <button type="submit" disabled={sibuk} aria-disabled={!teks.trim()} className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-fg hover:bg-primary-hover aria-disabled:bg-sunken aria-disabled:text-disabled" aria-label={t.kirim}>
            <Send className="size-5" aria-hidden />
          </button>
        </div>
      </form>
    </section>
  ) : (
    <section className="hidden place-items-center p-8 text-center lg:grid">
      <span className="grid justify-items-center gap-3 text-muted">
        <MessageCircle className="size-10 text-primary/60" aria-hidden />
        <span className="max-w-[300px] text-[15px]">{daftar?.length === 0 ? (sisi === "pembeli" ? t.kosongPembeliPanjang : t.kosongUmkmPanjang) : t.pilih}</span>
        {daftar?.length === 0 && (
          <Link href={sisi === "pembeli" ? "/cari" : "/pengaturan/profil"} className={`${tombolGaris} h-11 text-[14px]`}>
            {sisi === "pembeli" ? t.keCari : t.keProfil}
          </Link>
        )}
      </span>
    </section>
  );

  return (
    <div className="grid h-[calc(100dvh-11.5rem)] min-h-[460px] overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface lg:h-[calc(100dvh-8.5rem)] lg:grid-cols-[340px_1fr]">
      {daftarEl}
      {percakapanEl}
    </div>
  );
}
