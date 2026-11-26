import Link from "next/link";
import { Compass } from "lucide-react";
import id from "@/i18n/id.json";
import { HalamanTunggal } from "@/components/app/HalamanTunggal";

export default function TidakDitemukan() {
  const t = id.app.galat;
  return (
    <HalamanTunggal judul={id.meta.nama}>
      <div className="grid justify-items-center gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-8 text-center">
        <Compass className="size-12 text-muted" aria-hidden />
        <h1 className="text-[20px] font-bold">{t["404Judul"]}</h1>
        <p className="text-[15px] text-muted">{t["404Isi"]}</p>
        <Link href="/" className="mt-2 inline-flex h-12 items-center rounded-xl bg-primary px-5 font-semibold text-primary-fg hover:bg-primary-hover">{t.keDepan}</Link>
      </div>
    </HalamanTunggal>
  );
}
