import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import id from "@/i18n/id.json";

// Kelas tombol design.md §9.1, dipakai bersama agar semua halaman seragam.
export const tombolUtama =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-base font-semibold text-primary-fg transition-colors hover:bg-primary-hover disabled:bg-sunken disabled:text-disabled";
export const tombolGaris =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-5 font-semibold hover:bg-background";
export const tombolTonal =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-tint px-4 text-[15px] font-semibold text-tint-fg hover:bg-indigo-100";
export const isian =
  "h-12 w-full rounded-[var(--radius-md)] border border-input bg-surface px-3.5 text-[16px] outline-none focus-visible:border-primary";

export function Kartu({ children, className = "", rapat = false }: { children: ReactNode; className?: string; rapat?: boolean }) {
  return <section className={`rounded-[var(--radius-lg)] border border-line bg-surface ${rapat ? "" : "p-5"} ${className}`}>{children}</section>;
}

/** Header halaman turunan: tombol kembali + judul + satu kalimat (design.md §6.2). */
export function KepalaHalaman({ judul, sub, kembali = true, kanan }: { judul: string; sub?: string; kembali?: boolean; kanan?: ReactNode }) {
  return (
    <div className="grid gap-2">
      {kembali && (
        <Link href="/beranda" className="inline-flex w-fit items-center gap-1.5 rounded-lg text-[14px] font-semibold text-primary hover:underline">
          <ArrowLeft className="size-4" aria-hidden />
          {id.app.umum.kembaliBeranda}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 tabIndex={-1} className="font-display text-[clamp(1.7rem,3.6vw,2.4rem)] leading-[1.05] tracking-[-0.03em] text-navy outline-none">
          {judul}
        </h1>
        {kanan}
      </div>
      {sub && <p className="max-w-[640px] text-[15px] text-muted">{sub}</p>}
    </div>
  );
}

/** Isian angka −/+ dengan langkah tetap (design.md §9.2). Nilai dibulatkan ke kelipatan saat ditinggalkan. */
export { IsianAngka } from "./IsianAngka";

/** Label di atas isian + teks bantu + galat (design.md §9.16). */
export function Bidang({ label, htmlFor, bantu, galat, children }: { label: string; htmlFor?: string; bantu?: string; galat?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="text-[15px] font-semibold">
        {label}
      </label>
      {bantu && <p id={htmlFor ? `${htmlFor}-bantu` : undefined} className="-mt-0.5 text-[13px] text-muted">{bantu}</p>}
      {children}
      {galat && (
        <p id={htmlFor ? `${htmlFor}-galat` : undefined} className="text-[13px] font-semibold text-kurang">
          {galat}
        </p>
      )}
    </div>
  );
}

/** Segmen pilihan (tab kecil). */
export function Segmen<T extends string>({ pilihan, nilai, ubah, label }: { pilihan: readonly (readonly [T, string])[]; nilai: T; ubah: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-grid auto-cols-fr grid-flow-col rounded-xl bg-sunken p-1 text-[14px] font-semibold">
      {pilihan.map(([k, teks]) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={nilai === k}
          onClick={() => ubah(k)}
          className={`min-h-10 rounded-lg px-4 transition-[background-color,color,box-shadow] duration-200 ${nilai === k ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground"}`}
        >
          {teks}
        </button>
      ))}
    </div>
  );
}

/** Pesan status singkat yang diumumkan pembaca layar (design.md §9.15). */
/** Pesan singkat setelah aksi. `galat` = merah + role alert (bukan warna sukses). */
export function Kabar({ teks, galat = false }: { teks: string; galat?: boolean }) {
  return (
    <p role={galat ? "alert" : "status"} aria-live={galat ? "assertive" : "polite"} className={`text-[14px] font-semibold ${galat ? "text-kurang" : "text-aman"} ${teks ? "" : "sr-only"}`}>
      {teks}
    </p>
  );
}
