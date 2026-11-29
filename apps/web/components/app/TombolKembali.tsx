"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import id from "@/i18n/id.json";

/**
 * Tombol kembali halaman publik/pembeli: mundur di riwayat bila datang dari halaman situs ini, selain itu ke
 * `cadangan` (mis. dibuka langsung dari tautan WhatsApp). `langsung` = selalu ke `cadangan`.
 */
export function TombolKembali({ cadangan, className = "", langsung = false }: { cadangan: string; className?: string; langsung?: boolean }) {
  const router = useRouter();
  const kembali = () => {
    let dariSini = false;
    try {
      dariSini = !!document.referrer && new URL(document.referrer).origin === window.location.origin;
    } catch {}
    if (!langsung && dariSini && window.history.length > 1) router.back();
    else router.push(cadangan);
  };
  return (
    <button
      type="button"
      onClick={kembali}
      className={`inline-flex min-h-11 w-fit items-center gap-1.5 rounded-lg text-[14px] font-semibold text-primary hover:underline ${className}`}
    >
      <ArrowLeft className="size-4" aria-hidden />
      {id.app.umum.kembali}
    </button>
  );
}
