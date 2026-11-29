"use client";

import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import id from "@/i18n/id.json";
import { Bidang, Kartu, KepalaHalaman, isian, tombolGaris } from "@/components/ui/dasar";
import { TabPengaturan } from "./TabPengaturan";
import { Detak } from "./Detak";
import { useAkun } from "@/lib/akun";

const t = id.app.akunData;

/** FR-PRIV-01: unduh data akun (JSON) dan hapus akun sendiri, dengan konfirmasi mengetik ulang email. */
export function AkunData({ pemasok }: { pemasok: boolean }) {
  const akun = useAkun();
  const email = akun.status === "ada" || akun.status === "pembeli" ? akun.email : "";
  const [ketik, setKetik] = useState("");
  const [sandi, setSandi] = useState("");
  const [sibuk, setSibuk] = useState<"" | "ekspor" | "hapus">("");
  const [galat, setGalat] = useState("");

  const ekspor = async () => {
    setSibuk("ekspor");
    setGalat("");
    try {
      const r = await fetch("/api/akun/ekspor", { cache: "no-store" });
      if (!r.ok) throw new Error();
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "sepakat-dulu-data-saya.json";
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      setGalat(t.gagal);
    } finally {
      setSibuk("");
    }
  };

  const hapus = async () => {
    if (ketik.trim().toLowerCase() !== email.toLowerCase() || !sandi || sibuk) return;
    setSibuk("hapus");
    setGalat("");
    const r = await fetch("/api/akun/hapus", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: ketik, sandi }) }).catch(() => null);
    if (r?.ok) {
      window.location.replace("/");
      return;
    }
    setSibuk("");
    const kode = ((await r?.json().catch(() => null)) as { kode?: string } | null)?.kode;
    setGalat(kode === "MASUK_GAGAL" ? t.sandiSalah : kode === "TERLALU_SERING" ? id.app.ruangChat.galat.TERLALU_SERING : t.gagal);
  };

  return (
    <div className="grid max-w-[720px] gap-6">
      <KepalaHalaman judul={pemasok ? id.app.nav.pengaturan : t.judul} sub={t.sub} kembali={false} />
      {pemasok && <TabPengaturan aktif="akun" />}
      <Kartu className="grid gap-3">
        <h2 className="text-[17px] font-bold">{t.eksporJudul}</h2>
        <p className="text-[14px] text-muted">{t.eksporIsi}</p>
        <button type="button" onClick={ekspor} aria-disabled={!!sibuk} className={`${tombolGaris} w-fit`}>
          {sibuk === "ekspor" ? <Detak ukuran={18} berputar /> : <Download className="size-4" aria-hidden />}
          {t.ekspor}
        </button>
      </Kartu>
      <Kartu className="grid gap-3 border-kurang-line">
        <h2 className="text-[17px] font-bold text-kurang">{t.hapusJudul}</h2>
        <p className="text-[14px] text-muted">{pemasok ? t.hapusIsiUmkm : t.hapusIsiPembeli}</p>
        <Bidang label={t.ketikEmail.replace("{e}", email)} htmlFor="hapus-email">
          <input id="hapus-email" value={ketik} onChange={(e) => setKetik(e.target.value)} autoComplete="off" className={isian} />
        </Bidang>
        <Bidang label={t.sandi} htmlFor="hapus-sandi">
          <input id="hapus-sandi" type="password" value={sandi} onChange={(e) => setSandi(e.target.value)} autoComplete="current-password" className={isian} />
        </Bidang>
        <button type="button" onClick={hapus} aria-disabled={ketik.trim().toLowerCase() !== email.toLowerCase() || !sandi || !!sibuk} className="inline-flex h-12 w-fit items-center gap-2 rounded-xl bg-kurang px-5 font-semibold text-white aria-disabled:opacity-50">
          {sibuk === "hapus" ? <Detak ukuran={18} berputar /> : <Trash2 className="size-4" aria-hidden />}
          {t.hapus}
        </button>
      </Kartu>
      {galat && <p role="alert" className="text-[14px] font-semibold text-kurang">{galat}</p>}
    </div>
  );
}
