import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { tandaLaju } from "@/server/cari/batas-laju";
import { db } from "@/server/db";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";

export const COOKIE_AKUN = "__Host-sepakat-akun";
export const UMUR_SESI_AKUN_MS = 30 * 24 * 3600_000;

// Cookie tanpa penyimpanan di server: `id.kedaluwarsa.tanda`. shortcut: tidak bisa dicabut dari server sebelum
// kedaluwarsa (30 hari), ganti dengan tabel sesi bila perlu "keluar dari semua perangkat".
export function nilaiCookieAkun(id: string, kedaluwarsa = Date.now() + UMUR_SESI_AKUN_MS) {
  return { nilai: `${id}.${kedaluwarsa}.${tandaLaju("akun", `${id}.${kedaluwarsa}`)}`, kedaluwarsa: new Date(kedaluwarsa) };
}

export function wajibAkun(req: NextRequest): string {
  const akun = bacaAkun(req);
  if (!akun) throw new Galat("MASUK_DIPERLUKAN", 401);
  return akun;
}

export async function workspaceAkun(tx: Tx, akun: string, tulis = false) {
  const [w] = await tx<{ id: string }[]>`
    select id from public.workspaces where akun_id = ${akun} ${tulis ? tx`for update` : tx`for share`}
  `;
  return w;
}

export function bacaAkun(req: NextRequest): string | null {
  return akunDariCookie(req.cookies.get(COOKIE_AKUN)?.value);
}

/** D-26: aksi yang berinteraksi dengan UMKM (minta penawaran, papan, jawab penawaran, chat) wajib akun pembeli. */
export async function wajibPembeli(akun: string | null): Promise<string> {
  const r = await periksaPembeli(akun);
  if (!r.ok) throw r.kode === "MASUK_DIPERLUKAN" ? new Galat(r.kode, 401) : new Galat(r.kode, 403);
  return r.akun;
}

export async function periksaPembeli(akun: string | null) {
  const [a] = akun ? await db()<{ jenis: string }[]>`select jenis from public.akun where id = ${akun}` : [];
  if (!akun || !a) return { ok: false, kode: "MASUK_DIPERLUKAN" } as const;
  if (a.jenis !== "pembeli") return { ok: false, kode: "KHUSUS_PEMBELI" } as const;
  return { ok: true, akun } as const;
}

/** Cookie akun juga dibaca dari server action (cookies() Next), bukan hanya NextRequest. */
export function akunDariCookie(nilai: string | undefined): string | null {
  const [id, exp, tanda, lebih] = (nilai ?? "").split(".");
  if (lebih !== undefined || !z.uuid().safeParse(id).success || !/^\d{1,15}$/.test(exp ?? "") || !/^[0-9a-f]{64}$/.test(tanda ?? "")) return null;
  const sah = timingSafeEqual(Buffer.from(tanda, "hex"), Buffer.from(tandaLaju("akun", `${id}.${exp}`), "hex"));
  return sah && Number(exp) > Date.now() ? id : null;
}
