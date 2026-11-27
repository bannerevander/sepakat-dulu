import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { tandaLaju } from "@/server/cari/batas-laju";

export const COOKIE_AKUN = "__Host-sepakat-akun";
export const UMUR_SESI_AKUN_MS = 30 * 24 * 3600_000;

// Cookie tanpa penyimpanan di server: `id.kedaluwarsa.tanda`. shortcut: tidak bisa dicabut dari server sebelum
// kedaluwarsa (30 hari), ganti dengan tabel sesi bila perlu "keluar dari semua perangkat".
export function nilaiCookieAkun(id: string, kedaluwarsa = Date.now() + UMUR_SESI_AKUN_MS) {
  return { nilai: `${id}.${kedaluwarsa}.${tandaLaju("akun", `${id}.${kedaluwarsa}`)}`, kedaluwarsa: new Date(kedaluwarsa) };
}

export function bacaAkun(req: NextRequest): string | null {
  const [id, exp, tanda, lebih] = (req.cookies.get(COOKIE_AKUN)?.value ?? "").split(".");
  if (lebih !== undefined || !z.uuid().safeParse(id).success || !/^\d{1,15}$/.test(exp ?? "") || !/^[0-9a-f]{64}$/.test(tanda ?? "")) return null;
  const sah = timingSafeEqual(Buffer.from(tanda, "hex"), Buffer.from(tandaLaju("akun", `${id}.${exp}`), "hex"));
  return sah && Number(exp) > Date.now() ? id : null;
}
