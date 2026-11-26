"use client";

import { RotateCcw } from "lucide-react";
import id from "@/i18n/id.json";
import { HalamanTunggal } from "@/components/app/HalamanTunggal";

// NFR-R-05: galat tidak pernah menampilkan jejak teknis.
export default function Galat({ retry }: { retry: () => void }) {
  const t = id.app.galat;
  return (
    <HalamanTunggal judul={id.meta.nama}>
      <div className="grid justify-items-center gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-8 text-center">
        <h1 className="text-[20px] font-bold">{t["500Judul"]}</h1>
        <p className="text-[15px] text-muted">{t["500Isi"]}</p>
        <button type="button" onClick={() => retry()} className="mt-2 inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-fg hover:bg-primary-hover">
          <RotateCcw className="size-4" aria-hidden />
          {t.ulangi}
        </button>
      </div>
    </HalamanTunggal>
  );
}
