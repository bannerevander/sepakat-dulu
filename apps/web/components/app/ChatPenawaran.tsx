"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronDown, MessageCircle, Send } from "lucide-react";
import id from "@/i18n/id.json";
import { tombolUtama } from "@/components/ui/dasar";
import type { HasilChat, Sisi } from "@/server/pembeli/chat";

const t = id.app.chat;
// Zona waktu perangkat yang melihat (R04-11); hanya dirender di klien setelah data dimuat.
const jam = (iso: string) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
// Galat yang tidak akan pulih dengan mencoba lagi: polling dihentikan (R04-08).
const MATI = ["TAUTAN_TIDAK_BERLAKU", "MASUK_DIPERLUKAN", "AKSES_DITOLAK", "KHUSUS_PEMBELI", "TAUTAN_MILIK_AKUN_LAIN"];
const teksGalat = (kode?: string) => (t.galat as Record<string, string>)[kode ?? ""] ?? t.galat.umum;

/**
 * D-22: chat pembeli ↔ UMKM per penawaran, dipakai di Detail pesanan (pemasok) dan tautan pembeli.
 * Penanda "pesan baru" di dalam aplikasi; diperbarui tiap 10 detik selama tab terlihat (tanpa Web Push).
 */
export function ChatPenawaran({ url, sisi, lawan, hanyaBaca = false, judul: Judul = "h2" }: {
  url: string;
  sisi: Sisi;
  lawan: string;
  hanyaBaca?: boolean;
  /** "div" bila halaman belum punya h1 di atas panel ini. */
  judul?: "h2" | "div";
}) {
  const [data, setData] = useState<HasilChat | null>(null);
  const [buka, setBuka] = useState(false);
  const [isi, setIsi] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const [mati, setMati] = useState(false);
  const bawah = useRef<HTMLDivElement>(null);
  // Nomor urut permintaan: respons yang datang setelah respons lebih baru dibuang (R04-05).
  const urut = useRef(0);
  const idPanel = useId();
  const idIsi = useId();
  const idGalat = useId();

  const terima = useCallback((n: number, r: Response | null, j: (HasilChat & { kode?: string }) | null) => {
    if (n !== urut.current) return false;
    if (r?.ok && j) {
      setData(j);
      return true;
    }
    if (j?.kode && MATI.includes(j.kode)) {
      setMati(true);
      setGalat(teksGalat(j.kode));
      if (j.kode === "MASUK_DIPERLUKAN")
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`/masuk?${sisi === "pembeli" ? "sebagai=pembeli&" : ""}ke=` + encodeURIComponent(window.location.pathname + window.location.search));
    }
    return false;
  }, [sisi]);

  useEffect(() => {
    if (mati) return;
    const muat = async () => {
      const n = ++urut.current;
      const r = await fetch(`${url}${buka ? "?tandai=1" : ""}`, { cache: "no-store" }).catch(() => null);
      terima(n, r, (await r?.json().catch(() => null)) ?? null);
    };
    muat();
    const i = window.setInterval(() => document.visibilityState === "visible" && muat(), 10_000);
    return () => window.clearInterval(i);
  }, [url, buka, mati, terima]);

  const terakhir = data?.pesan.at(-1)?.id;
  useEffect(() => {
    if (buka) bawah.current?.scrollIntoView({ block: "nearest" });
  }, [buka, terakhir]);

  const kirim = async () => {
    const teks = isi.trim();
    if (!teks || sibuk || mati) return;
    setSibuk(true);
    setGalat("");
    const n = ++urut.current;
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isi: teks }) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) ?? null;
    if (terima(n, r, j)) setIsi("");
    else if (!r?.ok) setGalat(teksGalat(j?.kode));
    setSibuk(false);
  };

  const baru = data?.belumDibaca ?? 0;
  const jumlah = data?.pesan.length ?? 0;
  const kosong = !isi.trim();
  return (
    <section className="rounded-[var(--radius-lg)] border border-line bg-surface">
      <Judul>
        <button type="button" aria-expanded={buka} aria-controls={buka ? idPanel : undefined} onClick={() => setBuka(!buka)} className="flex min-h-12 w-full items-center gap-2 px-4 py-3 text-left text-[15px] font-bold">
          <MessageCircle className="size-5 text-primary" aria-hidden />
          <span className="flex-1">{t.judul.replace("{lawan}", lawan)}</span>
          {baru > 0 && !buka && (
            <span className="num rounded-full border border-jingga-200 bg-accent-tint px-2 py-0.5 text-[12px] font-semibold text-accent-fg">
              {t.baru.replace("{n}", String(baru))}
            </span>
          )}
          <ChevronDown className={`size-4 transition-transform ${buka ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </Judul>
      {galat && !buka && <p role="alert" className="border-t border-line px-4 py-2 text-[13px] font-semibold text-kurang">{galat}</p>}
      {buka && (
        <div id={idPanel} className="grid gap-3 border-t border-line p-4">
          <div role="log" aria-live="polite" aria-label={t.riwayat} tabIndex={0} className="max-h-[360px] overflow-y-auto rounded-md">
            {!jumlah ? (
              <p className="text-[14px] text-muted">{t.kosong.replace("{lawan}", lawan)}</p>
            ) : (
              <ul className="grid gap-2">
                {data?.pesan.map((p) => {
                  const saya = p.dari === sisi;
                  return (
                    <li key={p.id} className={`grid max-w-[85%] gap-0.5 rounded-2xl px-3 py-2 text-[15px] ${saya ? "justify-self-end bg-tint text-tint-fg" : "justify-self-start border border-line bg-background"}`}>
                      <span className="sr-only">{saya ? t.anda : lawan}:</span>
                      <span className="whitespace-pre-wrap break-words">{p.isi}</span>
                      <span className="num text-[12px] text-muted">{jam(p.pada)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <div ref={bawah} aria-hidden />
          </div>
          {hanyaBaca || mati ? (
            galat ? <p role="alert" className="text-[13px] font-semibold text-kurang">{galat}</p> : <p className="text-[13px] text-muted">{t.hanyaBaca}</p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                kirim();
              }}
              className="grid gap-2"
            >
              <label htmlFor={idIsi} className="sr-only">{t.tulis}</label>
              <textarea
                id={idIsi}
                value={isi}
                maxLength={1000}
                rows={2}
                onChange={(e) => setIsi(e.target.value)}
                placeholder={t.tulis}
                aria-invalid={!!galat}
                aria-describedby={galat ? idGalat : undefined}
                className="min-h-12 rounded-[var(--radius-md)] border border-input bg-surface p-3 text-[16px] outline-none focus-visible:border-primary"
              />
              {galat && <p id={idGalat} role="alert" className="text-[13px] font-semibold text-kurang">{galat}</p>}
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] text-muted">{t.catatan}</p>
                <button type="submit" disabled={sibuk} aria-disabled={kosong} className={`${tombolUtama} h-11 text-[15px] aria-disabled:bg-sunken aria-disabled:text-disabled`}>
                  <Send className="size-4" aria-hidden />
                  {t.kirim}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
