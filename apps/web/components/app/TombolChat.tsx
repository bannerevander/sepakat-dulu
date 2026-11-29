"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { MessageCircle } from "lucide-react";
import id from "@/i18n/id.json";
import { tombolGaris } from "@/components/ui/dasar";

const t = id.app.ruangChat;
type Mulai = { slug: string } | { token: string } | { idPesanan: string };

/** D-28: buka (atau buat) percakapan lalu pindah ke ruang chat. Pembeli belum masuk diarahkan ke halaman masuk. */
export function TombolChat({ mulai, label, className = "" }: { mulai: Mulai; label: string; className?: string }) {
  const router = useRouter();
  const path = usePathname();
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const pemasok = "idPesanan" in mulai;

  const buka = async () => {
    setSibuk(true);
    setGalat("");
    const r = await fetch("/api/chat/mulai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(mulai) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { id?: string; kode?: string } | null;
    if (r?.ok && j?.id) return router.push(`${pemasok ? "/chat" : "/pembeli/chat"}/${j.id}`);
    setSibuk(false);
    if (r?.status === 401) return router.push(`/masuk?${pemasok ? "" : "sebagai=pembeli&"}ke=${encodeURIComponent(path)}`);
    const kode = pemasok && j?.kode === "PERCAKAPAN_TIDAK_ADA" ? "belumAdaPembeli" : (j?.kode ?? "umum");
    setGalat((t.galat as Record<string, string>)[kode] ?? t.galat.umum);
  };

  return (
    <div className={`grid gap-1.5 ${className}`}>
      <button type="button" onClick={buka} disabled={sibuk} className={`${tombolGaris} h-11 text-[15px]`}>
        <MessageCircle className="size-4" aria-hidden />
        {sibuk ? t.membuka : label}
      </button>
      {galat && <p role="alert" className="text-[13px] font-semibold text-rawan">{galat}</p>}
    </div>
  );
}
