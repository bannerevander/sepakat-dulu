"use server";

import { headers } from "next/headers";
import { identitasIp, LajuDb } from "@/server/cari/batas-laju";
import { cariTerbatas, mintaTerbatas } from "@/server/cari/layanan";
import { beriAksesPermintaanDemo } from "@/server/data/akses-kotak-masuk";

export type { GalatMinta } from "@/server/cari/validasi";

const laju = new LajuDb();
const ipPemanggil = async () => identitasIp(await headers(), process.env.VERCEL === "1");

export async function cariBengkel(masukan: unknown) {
  return cariTerbatas(laju, await ipPemanggil(), masukan);
}

export async function kirimPermintaan(slug: string, masukan: unknown) {
  try {
    return await mintaTerbatas(laju, await ipPemanggil(), slug, masukan, beriAksesPermintaanDemo);
  } catch {
    // Pesan Postgres dapat memuat isi baris permintaan.
    throw new Error("PENYIMPANAN_GAGAL");
  }
}
