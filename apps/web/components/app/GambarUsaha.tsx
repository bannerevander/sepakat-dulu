import { Printer, Shirt } from "lucide-react";
import id from "@/i18n/id.json";

/** Foto usaha (D-20) atau ilustrasi sektor bila belum ada foto (bukan foto palsu, H-12). */
export function GambarUsaha({ slug, foto, sektor, nama, className = "", src }: { slug: string; foto: number | null; sektor: "konveksi" | "percetakan"; nama: string; className?: string; src?: string }) {
  if (foto) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- foto dari API sendiri, sudah diperkecil dan di-cache per versi.
      <img
        src={src ?? `/api/foto/${slug}?v=${foto}`}
        alt={id.app.profilPublik.fotoAlt.replace("{nama}", nama)}
        loading="lazy"
        decoding="async"
        className={`aspect-[4/3] w-full bg-[linear-gradient(135deg,var(--indigo-100),var(--jingga-100))] object-cover ${className}`}
      />
    );
  }
  const Ikon = sektor === "percetakan" ? Printer : Shirt;
  return (
    <div
      role="img"
      aria-label={id.app.cari.ilustrasi.replace("{s}", id.app.sektor[sektor])}
      className={`grid aspect-[4/3] w-full place-items-center bg-[linear-gradient(135deg,var(--indigo-100),var(--jingga-100))] ${className}`}
    >
      <Ikon className="size-14 text-primary/70" strokeWidth={1.5} aria-hidden />
    </div>
  );
}
