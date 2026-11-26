"use client";

import { useSyncExternalStore } from "react";

// Hanya preferensi peran demo per perangkat (Pemilik / Kepala produksi); semua data pesanan ada di DB per sesi demo.
// shortcut: peran dipilih di strip demo dan dikirim ke API demo; diganti identitas akun setelah login D-16.
export interface DemoState {
  peran: "pemilik" | "kepala";
}

const KUNCI = "sd-demo-v2";
const AWAL: DemoState = { peran: "pemilik" };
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
