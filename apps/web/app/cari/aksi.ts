"use server";

import { headers } from "next/headers";
import { identitasIp, LajuMemori } from "@/server/cari/batas-laju";
import { cariTerbatas, mintaTerbatas } from "@/server/cari/layanan";

export type { GalatMinta } from "@/server/cari/validasi";

const laju = new LajuMemori();
const ipPemanggil = async () => identitasIp(await headers(), process.env.VERCEL === "1");

export async function cariBengkel(masukan: unknown) {
  return cariTerbatas(laju, await ipPemanggil(), masukan);
}

export async function kirimPermintaan(slug: string, masukan: unknown) {
  return mintaTerbatas(laju, await ipPemanggil(), slug, masukan);
}
