"use client";

import { useSyncExternalStore } from "react";

// shortcut: status demo disimpan di localStorage agar alur pemasok ↔ pembeli bisa dicoba di satu perangkat;
// diganti API + Supabase (workspace demo per sesi, FR-DEMO-03) saat backend siap.
export type KodeOpsi = "A" | "B" | "C" | "U";
export interface DemoState {
  peran: "pemilik" | "kepala";
  diuji: boolean;
  minimum?: number;
  duaKali?: boolean;
  pilihan?: { kode: KodeOpsi; kamis: number; jumat: number };
  terkunci: boolean;
  diubah: boolean;
  /** Permintaan dari Cari bengkel (FR-CARI-03) untuk Konveksi Medan-A; kontak tidak disimpan di perangkat. */
  permintaan?: { label: string; produk: string; jumlah: number; hari: number };
}

const KUNCI = "sd-demo-v1";
const AWAL: DemoState = { peran: "pemilik", diuji: false, terkunci: false, diubah: false };
const EVENT = "sd-demo";

let cache: DemoState = AWAL;
let mentah: string | null = null;

function baca(): DemoState {
  try {
    const s = localStorage.getItem(KUNCI);
    if (s !== mentah) {
      mentah = s;
      cache = s ? { ...AWAL, ...(JSON.parse(s) as Partial<DemoState>) } : AWAL;
    }
  } catch {
    cache = AWAL;
  }
  return cache;
}

function langganan(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

export function ubahDemo(patch: Partial<DemoState> | null) {
  try {
    if (patch === null) localStorage.removeItem(KUNCI);
    else localStorage.setItem(KUNCI, JSON.stringify({ ...baca(), ...patch }));
  } catch {
    /* penyimpanan diblokir: demo tetap jalan tanpa ingatan */
  }
  window.dispatchEvent(new Event(EVENT));
}

export const useDemo = () => useSyncExternalStore(langganan, baca, () => AWAL);
