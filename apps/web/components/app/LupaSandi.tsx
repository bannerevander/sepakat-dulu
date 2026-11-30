"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CircleCheck, Eye, EyeOff, MailCheck } from "lucide-react";
import id from "@/i18n/id.json";
import { Merek } from "@/components/landing/Merek";
import { Bidang, isian, tombolUtama } from "@/components/ui/dasar";
import { TombolKembali } from "./TombolKembali";

const langganKosong = () => () => {};
const t = id.app.lupaSandi;
// R09-06: di halaman sandi baru tidak ada email yang dikirim, jadi galat umum memakai teks layanan biasa.
const galatDari = (kode: string | undefined, mode: "minta" | "atur") =>
  mode === "atur" && kode === "INPUT_TIDAK_VALID"
    ? t.sandiPendek
    : ((t.galat as Record<string, string>)[kode ?? ""] ?? (mode === "minta" ? t.galat.LAYANAN_TIDAK_TERSEDIA : id.app.akun.galat.LAYANAN_TIDAK_TERSEDIA));
const KARAKTER_KONTROL = /[\u0000-\u001f\u007f]/;

/** D-32: "minta" mengirim tautan ke email; "atur" memakai token dari tautan (#token) untuk kata sandi baru. */
export function LupaSandi({ mode }: { mode: "minta" | "atur" }) {
  const siap = useSyncExternalStore(langganKosong, () => true, () => false);
  const [token, setToken] = useState<string | null>(null);
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [selesai, setSelesai] = useState(false);
  const [lihat, setLihat] = useState(false);
  const hasil = useRef<HTMLDivElement>(null);

  // Token dibaca dari # lalu dihapus dari alamat, agar tidak tertinggal di riwayat atau terbawa saat berbagi layar.
  useEffect(() => {
    if (mode !== "atur") return;
    const h = window.location.hash.slice(1);
    // Efek bisa berjalan dua kali (Strict Mode): setelah # dihapus, token yang sudah terbaca dipertahankan.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hash hanya ada di browser, dibaca saat muncul
    setToken((lama) => (h ? (/^[A-Za-z0-9_-]{43}$/.test(h) ? h : "") : (lama ?? "")));
    if (h) window.history.replaceState(null, "", window.location.pathname);
  }, [mode]);

  async function kirim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sibuk) return;
    const f = new FormData(e.currentTarget);
    const sandiBaru = String(f.get("sandi") ?? "");
    if (mode === "atur") {
      if (sandiBaru.length < 6 || !sandiBaru.trim() || KARAKTER_KONTROL.test(sandiBaru)) return setGalat(t.sandiPendek);
      if (sandiBaru !== f.get("ulang")) return setGalat(t.sandiBeda);
    } else if (!/^[^\s@]+@[^\s@]+$/.test(String(f.get("email") ?? "").trim())) return setGalat(t.galat.INPUT_TIDAK_VALID);
    setSibuk(true);
    setGalat("");
    const r = await fetch(mode === "minta" ? "/api/akun/lupa" : "/api/akun/atur-ulang", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mode === "minta" ? { email: f.get("email") } : { token, sandiBaru }),
    }).catch(() => null);
    setSibuk(false);
    if (r?.ok) return setSelesai(true);
    const kode = ((await r?.json().catch(() => null)) as { kode?: string } | null)?.kode;
    // Tautan ditolak server (kedaluwarsa/terpakai): langsung tampilkan tombol minta tautan baru.
    if (mode === "atur" && kode === "TAUTAN_TIDAK_BERLAKU") return setToken("");
    setGalat(galatDari(kode, mode));
  }

  const tautanBaru = mode === "atur" && token === "";
  const salahIsian = [t.sandiPendek, t.sandiBeda, t.galat.INPUT_TIDAK_VALID].includes(galat);
  // R09-10: fokus pindah ke hasil saat formulir diganti, agar pengguna keyboard/pembaca layar tidak tersesat.
  useEffect(() => {
    if (selesai || tautanBaru) hasil.current?.focus();
  }, [selesai, tautanBaru]);
  const judul = mode === "minta" ? t.mintaJudul : t.aturJudul;

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-10">
      <div className="grid w-full max-w-[440px] gap-6">
        <TombolKembali cadangan="/masuk" langsung className="-mb-4" />
        <Link href="/" aria-label={id.app.strip.keBeranda} className="justify-self-center rounded-lg">
          <Merek />
        </Link>
        <div className="grid gap-5 rounded-[var(--radius-lg)] border border-line bg-surface p-5 sm:p-6">
          <div>
            <h1 className="text-[22px] font-bold">{judul}</h1>
            {!selesai && !tautanBaru && <p className="mt-1 text-[14px] text-muted">{mode === "minta" ? t.mintaSub : t.aturSub}</p>}
          </div>
          {selesai ? (
            <div ref={hasil} tabIndex={-1} role="status" className="grid gap-4 outline-none">
              <p className="flex gap-2 text-[15px] font-semibold text-aman">
                {mode === "minta" ? <MailCheck className="mt-0.5 size-5 shrink-0 text-aman-icon" aria-hidden /> : <CircleCheck className="mt-0.5 size-5 shrink-0 text-aman-icon" aria-hidden />}
                {mode === "minta" ? t.terkirim : t.berhasil}
              </p>
              {mode === "minta" && <p className="text-[14px] text-muted">{t.terkirimKet}</p>}
              <Link href="/masuk" className={tombolUtama}>{t.keMasuk}</Link>
            </div>
          ) : tautanBaru ? (
            <div ref={hasil} tabIndex={-1} className="grid gap-4 outline-none">
              <p role="alert" className="text-[15px] font-semibold text-kurang">{t.galat.TAUTAN_TIDAK_BERLAKU}</p>
              <Link href="/lupa-sandi" className={tombolUtama}>{t.mintaLagi}</Link>
            </div>
          ) : mode === "atur" && token === null ? (
            <p className="text-[15px] text-muted">{id.app.pesanan.memuat}</p>
          ) : (
            // method="post": bila terkirim sebelum JavaScript siap, isian tidak pernah masuk URL.
            <form method="post" onSubmit={kirim} noValidate className="grid gap-5">
              {mode === "minta" ? (
                <Bidang label={id.app.akun.email} htmlFor="l-email">
                  <input id="l-email" name="email" type="email" autoComplete="email" required maxLength={254} className={isian} aria-invalid={salahIsian} aria-describedby={galat ? "l-galat" : undefined} />
                </Bidang>
              ) : (
                <>
                  <Bidang label={t.sandiBaru} htmlFor="l-sandi" bantu={id.app.akun.sandiBantu}>
                    <div className="relative">
                      <input id="l-sandi" name="sandi" type={lihat ? "text" : "password"} autoComplete="new-password" required maxLength={128} spellCheck={false} autoCapitalize="none" className={`${isian} pr-12`} aria-invalid={salahIsian} aria-describedby={["l-sandi-bantu", galat && "l-galat"].filter(Boolean).join(" ")} />
                      <button type="button" onClick={() => setLihat((v) => !v)} aria-pressed={lihat} aria-label={id.app.akun.lihatSandi} aria-controls="l-sandi l-ulang" className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-[var(--radius-md)] text-muted hover:text-foreground">
                        {lihat ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
                      </button>
                    </div>
                  </Bidang>
                  <Bidang label={t.sandiUlang} htmlFor="l-ulang">
                    <input id="l-ulang" name="ulang" type={lihat ? "text" : "password"} autoComplete="new-password" required maxLength={128} spellCheck={false} autoCapitalize="none" className={isian} aria-invalid={salahIsian} aria-describedby={galat ? "l-galat" : undefined} />
                  </Bidang>
                </>
              )}
              <p id="l-galat" role="alert" className="text-[14px] font-semibold text-kurang empty:hidden">{galat}</p>
              <button type="submit" disabled={sibuk || !siap} aria-busy={sibuk} className={tombolUtama}>
                {sibuk ? id.app.akun.memproses : mode === "minta" ? t.kirimTautan : t.simpan}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
