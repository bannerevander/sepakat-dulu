"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, MessageCircle, Send } from "lucide-react";
import id from "@/i18n/id.json";
import { tombolUtama } from "@/components/ui/dasar";
import type { HasilChat, Sisi } from "@/server/pembeli/chat";

const t = id.app.chat;
const jam = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso));

/**
 * D-22: chat pembeli ↔ UMKM per penawaran, dipakai di Detail pesanan (pemasok) dan tautan pembeli.
 * Penanda "pesan baru" di dalam aplikasi; diperbarui tiap 10 detik selama tab terlihat (tanpa Web Push).
 */
export function ChatPenawaran({ url, sisi, lawan }: { url: string; sisi: Sisi; lawan: string }) {
  const [data, setData] = useState<HasilChat | null>(null);
  const [buka, setBuka] = useState(false);
  const [isi, setIsi] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const bawah = useRef<HTMLLIElement>(null);

  const muat = useCallback(async (tandai: boolean) => {
    const r = await fetch(`${url}${tandai ? "?tandai=1" : ""}`, { cache: "no-store" }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as (HasilChat & { kode?: string }) | null;
    return { data: r?.ok && j ? j : null, kode: j?.kode };
  }, [url]);

  useEffect(() => {
    const terapkan = ({ data: d, kode }: Awaited<ReturnType<typeof muat>>) => {
      if (d) setData(d);
      else if (kode === "TAUTAN_TIDAK_BERLAKU") setGalat(t.galat.TAUTAN_TIDAK_BERLAKU);
    };
    muat(buka).then(terapkan);
    const id = window.setInterval(() => document.visibilityState === "visible" && muat(buka).then(terapkan), 10_000);
    return () => window.clearInterval(id);
  }, [muat, buka]);

  const jumlahPesan = data?.pesan.length ?? 0;
  useEffect(() => {
    if (buka) bawah.current?.scrollIntoView({ block: "nearest" });
  }, [buka, jumlahPesan]);

  const kirim = async () => {
    const teks = isi.trim();
    if (!teks || sibuk) return;
    setSibuk(true);
    setGalat("");
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isi: teks }) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as (HasilChat & { kode?: string }) | null;
    if (r?.ok && j) {
      setData(j);
      setIsi("");
    } else setGalat((t.galat as Record<string, string>)[j?.kode ?? ""] ?? t.galat.umum);
    setSibuk(false);
  };

  const baru = data?.belumDibaca ?? 0;
  return (
    <section className="rounded-[var(--radius-lg)] border border-line bg-surface">
      <h2>
        <button type="button" aria-expanded={buka} aria-controls="panel-chat" onClick={() => setBuka(!buka)} className="flex min-h-12 w-full items-center gap-2 px-4 py-3 text-left text-[15px] font-bold">
          <MessageCircle className="size-5 text-primary" aria-hidden />
          <span className="flex-1">{t.judul.replace("{lawan}", lawan)}</span>
          {baru > 0 && !buka && (
            <span className="num rounded-full border border-jingga-200 bg-accent-tint px-2 py-0.5 text-[12px] font-semibold text-accent-fg">
              {t.baru.replace("{n}", String(baru))}
            </span>
          )}
          <ChevronDown className={`size-4 transition-transform ${buka ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h2>
      {buka && (
        <div id="panel-chat" className="grid gap-3 border-t border-line p-4">
          <ul role="log" aria-live="polite" aria-label={t.riwayat} className="grid max-h-[360px] gap-2 overflow-y-auto">
            {!jumlahPesan && <li className="text-[14px] text-muted">{t.kosong.replace("{lawan}", lawan)}</li>}
            {data?.pesan.map((p) => {
              const saya = p.dari === sisi;
              return (
                <li key={p.id} className={`grid max-w-[85%] gap-0.5 rounded-2xl px-3 py-2 text-[15px] ${saya ? "justify-self-end bg-tint text-tint-fg" : "justify-self-start border border-line bg-background"}`}>
                  <span className="sr-only">{saya ? t.anda : lawan}:</span>
                  <span className="whitespace-pre-wrap break-words">{p.isi}</span>
                  <span className="num text-[11px] text-muted">{jam(p.pada)}</span>
                </li>
              );
            })}
            <li ref={bawah} aria-hidden />
          </ul>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              kirim();
            }}
            className="grid gap-2"
          >
            <label htmlFor="isi-chat" className="sr-only">{t.tulis}</label>
            <textarea
              id="isi-chat"
              value={isi}
              maxLength={1000}
              rows={2}
              onChange={(e) => setIsi(e.target.value)}
              placeholder={t.tulis}
              className="min-h-12 rounded-[var(--radius-md)] border border-input bg-surface p-3 text-[16px] outline-none focus-visible:border-primary"
            />
            {galat && <p role="alert" className="text-[13px] font-semibold text-kurang">{galat}</p>}
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] text-muted">{t.catatan}</p>
              <button type="submit" aria-disabled={sibuk || !isi.trim()} className={`${tombolUtama} h-11 text-[15px]`}>
                <Send className="size-4" aria-hidden />
                {t.kirim}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
