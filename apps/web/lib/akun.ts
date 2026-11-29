"use client";

import { useEffect, useState } from "react";

export interface Usaha {
  nama: string;
  zonaWaktu: string;
  sektor: "konveksi" | "percetakan" | "lain";
  polaHariKerja: number;
  /** "Hari ini" workspace (YYYY-MM-DD): jam sungguhan, atau dibekukan untuk akun percobaan juri. */
  hariIni: string;
  /** Akun percobaan juri berisi data contoh (D-18). */
  contoh: boolean;
  /** Lokasi usaha dari profil publik (diisi saat daftar). */
  kota?: string | null;
  alamat?: string | null;
  /** Kelipatan batch template sektor (mis. 20 konveksi, 100 percetakan). */
  batch?: number;
  /** Produk pertama di profil publik; dipakai sebagai pilihan bawaan. */
  produkUtama?: string | null;
}
// D-26: "ada" = akun UMKM (punya usaha), "pembeli" = akun pembeli tanpa workspace.
export type Akun = { status: "memuat" } | { status: "tidak" } | { status: "ada"; email: string; usaha: Usaha } | { status: "pembeli"; email: string; nama: string | null };

// Satu permintaan per muat halaman, dipakai bersama AppShell dan halaman pemasok.
let janji: Promise<Akun> | null = null;
let terakhir: Akun | null = null;

function ambil(): Promise<Akun> {
  return (janji ??= fetch("/api/akun/saya", { cache: "no-store" })
    .then((r) => r.json() as Promise<{ email: string | null; jenis?: string; nama?: string | null; usaha?: Usaha | null }>)
    .then((j): Akun =>
      !j.email ? { status: "tidak" } : j.jenis === "pembeli" ? { status: "pembeli", email: j.email, nama: j.nama ?? null } : j.usaha ? { status: "ada", email: j.email, usaha: j.usaha } : { status: "tidak" },
    )
    .catch((): Akun => ({ status: "tidak" }))
    .then((a) => (terakhir = a)));
}

export function useAkun(): Akun {
  const [akun, setAkun] = useState<Akun>(() => terakhir ?? { status: "memuat" });
  useEffect(() => {
    let aktif = true;
    ambil().then((a) => aktif && setAkun(a));
    return () => {
      aktif = false;
    };
  }, []);
  return akun;
}
