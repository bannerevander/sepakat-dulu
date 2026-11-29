"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import id from "@/i18n/id.json";

/** Stepper angka −/+ dengan isian ketik (design.md §9.16). */
export function IsianAngka({
  nilai,
  ubah,
  label,
  satuan,
  langkah = 1,
  min = 0,
  max = 99999,
  id: idIsian,
  kecil = false,
  describedBy,
  awalan,
}: {
  nilai: number;
  ubah: (n: number) => void;
  label: string;
  satuan?: string;
  langkah?: number;
  min?: number;
  max?: number;
  id?: string;
  kecil?: boolean;
  describedBy?: string;
  /** Teks sebelum angka, mis. "Rp" (UX-17). */
  awalan?: string;
}) {
  const jepit = (n: number) => Math.min(max, Math.max(min, Math.round(n / langkah) * langkah));
  // UX-28: selama mengetik, kotak boleh kosong; angka dijepit saat keluar dari kotak, bukan saat menghapus.
  const [teks, setTeks] = useState<string | null>(null);
  const tinggi = kecil ? "h-11" : "h-[52px]";
  return (
    <div className={`flex ${tinggi} items-stretch overflow-hidden rounded-[var(--radius-md)] border border-input bg-surface`}>
      <button
        type="button"
        onClick={() => ubah(jepit(nilai - langkah))}
        disabled={nilai <= min}
        aria-label={`${id.umum.kurangi} ${langkah}${satuan ? ` ${satuan}` : ""}`}
        className="grid w-12 place-items-center bg-sunken hover:bg-line disabled:text-disabled"
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <label className="flex min-w-0 flex-1 items-center justify-center gap-1.5 border-x border-line px-1">
        <span className="sr-only">{label}</span>
        {awalan && <span className="shrink-0 text-[14px] text-muted">{awalan}</span>}
        <input
          id={idIsian}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={langkah}
          value={teks ?? (Number.isFinite(nilai) ? nilai : "")}
          aria-describedby={describedBy}
          onChange={(e) => {
            setTeks(e.target.value);
            if (e.target.value !== "") ubah(Math.min(max, Number(e.target.value)));
          }}
          onBlur={(e) => {
            setTeks(null);
            ubah(jepit(e.target.value === "" ? min : Number(e.target.value)));
          }}
          className={`num w-full min-w-0 bg-transparent text-center font-bold outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none ${kecil ? "text-[17px]" : "text-[22px]"}`}
        />
        {satuan && <span className="shrink-0 text-[14px] text-muted">{satuan}</span>}
      </label>
      <button
        type="button"
        onClick={() => ubah(jepit(nilai + langkah))}
        disabled={nilai >= max}
        aria-label={`${id.umum.tambah} ${langkah}${satuan ? ` ${satuan}` : ""}`}
        className="grid w-12 place-items-center bg-sunken hover:bg-line disabled:text-disabled"
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}
