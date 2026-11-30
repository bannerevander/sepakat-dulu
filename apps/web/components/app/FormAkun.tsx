"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Eye, EyeOff, ShoppingBag, Store } from "lucide-react";
import id from "@/i18n/id.json";
import { Merek } from "@/components/landing/Merek";
import { Bidang, isian, tombolUtama } from "@/components/ui/dasar";
import { tujuanAman } from "@/lib/ke";
import { TombolKembali } from "./TombolKembali";

// true hanya setelah hidrasi; sebelum itu tombol nonaktif agar formulir tidak terkirim tanpa JavaScript.
const langganKosong = () => () => {};
const t = id.app.akun;
type Jenis = "umkm" | "pembeli";

/** Masuk / Daftar dengan email + kata sandi (D-16); daftar memilih jenis akun UMKM atau pembeli (D-26). */
export function FormAkun({ mode }: { mode: "masuk" | "daftar" }) {
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [lihat, setLihat] = useState(false);
  const siap = useSyncExternalStore(langganKosong, () => true, () => false);
  const q = useSyncExternalStore(langganKosong, () => window.location.search, () => "");
  const params = new URLSearchParams(q);
  const [jenisPilih, setJenis] = useState<Jenis | null>(null);
  const jenis: Jenis = jenisPilih ?? (params.get("sebagai") === "pembeli" ? "pembeli" : "umkm");
  const daftar = mode === "daftar";
  const tautanLain = (dasar: string) => (q ? `${dasar}${q}` : dasar);

  async function kirim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSibuk(true);
    setGalat("");
    const r = await fetch(`/api/akun/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: f.get("email"), sandi: f.get("sandi"), ...(daftar ? { jenis, ...(jenis === "pembeli" ? { nama: f.get("nama") ?? "" } : {}) } : {}) }),
    }).catch(() => null);
    if (r?.ok) {
      const j = ((await r.json().catch(() => null)) as { jenis?: Jenis; siap?: boolean } | null) ?? {};
      const ke = tujuanAman(params.get("ke") ?? "", window.location.origin);
      // UMKM baru menyiapkan usaha dulu; pembeli kembali ke halaman asal (mis. profil bengkel) atau Pesanan saya.
      const tujuan = j.jenis === "pembeli" ? (ke ?? "/pembeli") : daftar && !j.siap ? "/mulai" : (ke ?? "/beranda");
      // Muat ulang penuh agar data akun sebelumnya di memori browser hilang.
      return window.location.assign(tujuan);
    }
    const kode = ((await r?.json().catch(() => null)) as { kode?: string } | null)?.kode;
    setGalat(t.galat[kode as keyof typeof t.galat] ?? t.galat.LAYANAN_TIDAK_TERSEDIA);
    setSibuk(false);
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-10">
      <div className="grid w-full max-w-[440px] gap-6">
        {/* Selalu ke halaman depan: setelah keluar, riwayat sebelumnya adalah dashboard yang kini wajib masuk lagi. */}
        <TombolKembali cadangan="/" langsung className="-mb-4" />
        <Link href="/" aria-label={id.app.strip.keBeranda} className="justify-self-center rounded-lg">
          <Merek />
        </Link>
        {/* method="post": bila terkirim sebelum JavaScript siap, kredensial tidak pernah masuk URL. */}
        <form method="post" onSubmit={kirim} noValidate className="grid gap-5 rounded-[var(--radius-lg)] border border-line bg-surface p-5 sm:p-6">
          <div>
            <h1 className="text-[22px] font-bold">{daftar ? t.daftarJudul : jenis === "pembeli" ? t.masukPembeliJudul : t.masukJudul}</h1>
            <p className="mt-1 text-[14px] text-muted">{daftar ? t.daftarSub : t.masukSub}</p>
          </div>
          {daftar && (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-[15px] font-semibold">{t.jenisLabel}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {([["umkm", Store, t.jenisUmkm, t.jenisUmkmKet], ["pembeli", ShoppingBag, t.jenisPembeli, t.jenisPembeliKet]] as const).map(([k, Ikon, judul, ket]) => (
                  <label
                    key={k}
                    className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${jenis === k ? "border-primary bg-tint ring-1 ring-primary" : "border-line-strong bg-surface hover:bg-background"}`}
                  >
                    <input type="radio" name="jenis" value={k} checked={jenis === k} onChange={() => setJenis(k)} className="sr-only" />
                    <Ikon className={`mt-0.5 size-5 shrink-0 ${jenis === k ? "text-primary" : "text-muted"}`} aria-hidden />
                    <span>
                      <span className="block text-[15px] font-bold">{judul}</span>
                      <span className="block text-[13px] text-muted">{ket}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {daftar && jenis === "pembeli" && (
            <Bidang label={t.nama} htmlFor="a-nama" bantu={t.namaBantu}>
              <input id="a-nama" name="nama" maxLength={60} autoComplete="name" className={isian} />
            </Bidang>
          )}
          <Bidang label={t.email} htmlFor="a-email">
            <input id="a-email" name="email" type="email" autoComplete="email" required className={isian} aria-invalid={!!galat} aria-describedby={galat ? "a-galat" : undefined} />
          </Bidang>
          <Bidang label={t.sandi} htmlFor="a-sandi" bantu={daftar ? t.sandiBantu : undefined}>
            <div className="relative">
              <input
                id="a-sandi"
                name="sandi"
                type={lihat ? "text" : "password"}
                autoComplete={daftar ? "new-password" : "current-password"}
                minLength={6}
                maxLength={128}
                required
                spellCheck={false}
                autoCapitalize="none"
                className={`${isian} pr-12`}
                aria-invalid={!!galat}
                aria-describedby={[daftar && "a-sandi-bantu", galat && "a-galat"].filter(Boolean).join(" ") || undefined}
              />
              <button
                type="button"
                onClick={() => setLihat((v) => !v)}
                aria-pressed={lihat}
                aria-label={t.lihatSandi}
                aria-controls="a-sandi"
                className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-[var(--radius-md)] text-muted hover:text-foreground"
              >
                {lihat ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
              </button>
            </div>
          </Bidang>
          {!daftar && (
            <Link href="/lupa-sandi" className="-my-3 inline-flex min-h-11 items-center justify-self-end px-1 text-[14px] font-semibold text-primary underline-offset-2 hover:underline">
              {t.lupaSandi}
            </Link>
          )}
          {!daftar && (
            <div className="-mt-2 text-[12px] leading-relaxed text-muted sm:text-[13px]">
              <p>
                {t.coba.judul} ({t.coba.sandiLabel} <span className="font-semibold text-foreground">{t.coba.sandi}</span>):
              </p>
              <p className="flex flex-wrap gap-x-3">
                {([[t.coba.umkm, t.coba.emailUmkm], [t.coba.pembeli, t.coba.emailPembeli]] as const).map(([peran, email]) => (
                  <span key={email}>
                    {peran}{" "}
                    <button
                      type="button"
                      onClick={(e) => {
                        const f = e.currentTarget.form!;
                        (f.elements.namedItem("email") as HTMLInputElement).value = email;
                        (f.elements.namedItem("sandi") as HTMLInputElement).value = t.coba.sandi;
                        (f.querySelector("[type=submit]") as HTMLButtonElement).focus();
                      }}
                      className="font-semibold text-primary underline underline-offset-2"
                    >
                      {email}
                    </button>
                  </span>
                ))}
              </p>
            </div>
          )}
          <p id="a-galat" role="alert" className="text-[14px] font-semibold text-kurang empty:hidden">{galat}</p>
          <button type="submit" disabled={sibuk || !siap} className={tombolUtama}>
            {sibuk ? t.memproses : daftar ? t.daftar : t.masuk}
          </button>
          <p className="text-center text-[14px] text-muted">
            {daftar ? t.sudahPunya : t.belumPunya}{" "}
            <Link href={tautanLain(daftar ? "/masuk" : "/daftar")} className="font-semibold text-primary underline-offset-2 hover:underline">
              {daftar ? t.keMasuk : t.keDaftar}
            </Link>
          </p>
        </form>
        {!(daftar && jenis === "pembeli") && (
          <Link href="/cari" className="justify-self-center text-[14px] font-semibold text-primary underline-offset-2 hover:underline">
            {t.keCari} →
          </Link>
        )}
      </div>
    </main>
  );
}
