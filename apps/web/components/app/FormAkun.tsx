"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

// true hanya setelah hidrasi; sebelum itu tombol nonaktif agar formulir tidak terkirim tanpa JavaScript.
const langganKosong = () => () => {};
import id from "@/i18n/id.json";
import { Merek } from "@/components/landing/Merek";
import { Bidang, isian, tombolUtama } from "@/components/ui/dasar";

const t = id.app.akun;

/** Masuk / Daftar dengan email + kata sandi (D-16). */
export function FormAkun({ mode }: { mode: "masuk" | "daftar" }) {
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const siap = useSyncExternalStore(langganKosong, () => true, () => false);
  const daftar = mode === "daftar";

  async function kirim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSibuk(true);
    setGalat("");
    const r = await fetch(`/api/akun/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: f.get("email"), sandi: f.get("sandi") }),
    }).catch(() => null);
    if (r?.ok) {
      // ?ke= hanya jalur internal. Tolak karakter kontrol dan "\" (peramban membuang tab/newline sehingga "/\t/x"
      // menjadi "//x"), lalu pastikan hasil urai tetap di origin sendiri (temuan review Neon R03-01).
      const ke = new URLSearchParams(window.location.search).get("ke") ?? "";
      let tujuan = daftar ? "/mulai" : "/beranda";
      // "//x" (protocol-relative) ditolak; URL cacat tidak boleh membuat tombol macet (R04-10).
      if (!daftar && ke.startsWith("/") && !ke.startsWith("//") && !/[\u0000-\u001f\u007f\\]/.test(ke)) {
        try {
          const u = new URL(ke, window.location.origin);
          if (u.origin === window.location.origin) tujuan = u.pathname + u.search + u.hash;
        } catch {}
      }
      // Muat ulang penuh agar data akun sebelumnya di memori browser hilang.
      return window.location.assign(tujuan);
    }
    const kode = ((await r?.json().catch(() => null)) as { kode?: string } | null)?.kode;
    setGalat(t.galat[kode as keyof typeof t.galat] ?? t.galat.LAYANAN_TIDAK_TERSEDIA);
    setSibuk(false);
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-10">
      <div className="grid w-full max-w-[420px] gap-6">
        <Link href="/" aria-label={id.app.strip.keBeranda} className="justify-self-center rounded-lg">
          <Merek />
        </Link>
        {/* method="post": bila terkirim sebelum JavaScript siap, kredensial tidak pernah masuk URL. */}
        <form method="post" onSubmit={kirim} noValidate className="grid gap-5 rounded-[var(--radius-lg)] border border-line bg-surface p-5 sm:p-6">
          <div>
            <h1 className="text-[22px] font-bold">{daftar ? t.daftarJudul : t.masukJudul}</h1>
            <p className="mt-1 text-[14px] text-muted">{daftar ? t.daftarSub : t.masukSub}</p>
          </div>
          <Bidang label={t.email} htmlFor="a-email">
            <input id="a-email" name="email" type="email" autoComplete="email" required className={isian} aria-invalid={!!galat} aria-describedby={galat ? "a-galat" : undefined} />
          </Bidang>
          <Bidang label={t.sandi} htmlFor="a-sandi" bantu={daftar ? t.sandiBantu : undefined}>
            <input
              id="a-sandi"
              name="sandi"
              type="password"
              autoComplete={daftar ? "new-password" : "current-password"}
              minLength={6}
              maxLength={128}
              required
              className={isian}
              aria-invalid={!!galat}
              aria-describedby={[daftar && "a-sandi-bantu", galat && "a-galat"].filter(Boolean).join(" ") || undefined}
            />
          </Bidang>
          <p id="a-galat" role="alert" className="text-[14px] font-semibold text-kurang empty:hidden">{galat}</p>
          <button type="submit" disabled={sibuk || !siap} className={tombolUtama}>
            {sibuk ? t.memproses : daftar ? t.daftar : t.masuk}
          </button>
          <p className="text-center text-[14px] text-muted">
            {daftar ? t.sudahPunya : t.belumPunya}{" "}
            <Link href={daftar ? "/masuk" : "/daftar"} className="font-semibold text-primary underline-offset-2 hover:underline">
              {daftar ? t.keMasuk : t.keDaftar}
            </Link>
          </p>
        </form>
        <Link href="/cari" className="justify-self-center text-[14px] font-semibold text-muted underline-offset-2 hover:text-foreground hover:underline">
          {t.keCari}
        </Link>
      </div>
    </main>
  );
}
