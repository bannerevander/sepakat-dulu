"use server";

import { cookies, headers } from "next/headers";
import { akunDariCookie, COOKIE_AKUN, periksaPembeli } from "@/server/akun/sesi";
import { identitasIp, LajuDb } from "@/server/cari/batas-laju";
import { cariTerbatas, mintaTerbatas, pasangTerbatas } from "@/server/cari/layanan";

export type { GalatMinta } from "@/server/cari/validasi";

const laju = new LajuDb();
const ipPemanggil = async () => identitasIp(await headers(), process.env.VERCEL === "1");

export async function cariBengkel(masukan: unknown) {
  return cariTerbatas(laju, await ipPemanggil(), masukan);
}

// D-26: berinteraksi dengan UMKM wajib akun pembeli; permintaan tersimpan di Pesanan saya.
const pembeliPemanggil = async () => periksaPembeli(akunDariCookie((await cookies()).get(COOKIE_AKUN)?.value));

export async function kirimPermintaan(slug: string, masukan: unknown) {
  const p = await pembeliPemanggil();
  if (!p.ok) return { ok: false, kode: p.kode, galat: ["umum"] } as const;
  try {
    return await mintaTerbatas(laju, await ipPemanggil(), slug, masukan, p.akun);
  } catch {
    // Pesan Postgres dapat memuat isi baris permintaan.
    throw new Error("PENYIMPANAN_GAGAL");
  }
}

export async function pasangPermintaan(masukan: unknown) {
  const p = await pembeliPemanggil();
  if (!p.ok) return { ok: false, kode: p.kode, galat: ["umum"] } as const;
  try {
    return await pasangTerbatas(laju, await ipPemanggil(), masukan, p.akun);
  } catch {
    throw new Error("PENYIMPANAN_GAGAL");
  }
}
