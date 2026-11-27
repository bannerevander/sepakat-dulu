import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { tandaLaju } from "@/server/cari/batas-laju";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";
import { bacaAkun } from "@/server/akun/sesi";
import { WORKSPACE_DEMO } from "./konstanta";

export const COOKIE_SESI_DEMO = "__Host-sepakat-sesi-demo";
export { WORKSPACE_DEMO, HARI_DEMO } from "./konstanta";

export function bacaSesiDemo(req: NextRequest): string | null {
  const cookie = req.cookies.get(COOKIE_SESI_DEMO)?.value;
  if (cookie === undefined) return null;
  const [id, tanda, lebih] = cookie.split(".");
  if (!z.uuid().safeParse(id).success || lebih !== undefined || !/^[0-9a-f]{64}$/.test(tanda ?? "")) {
    throw new Galat("AKSES_DITOLAK", 403);
  }
  if (!timingSafeEqual(Buffer.from(tanda, "hex"), Buffer.from(tandaLaju("sesi-demo", id), "hex"))) {
    throw new Galat("AKSES_DITOLAK", 403);
  }
  return id;
}

// Id sesi pemasok: id akun bila sudah masuk (D-16), selain itu id sesi demo. Keduanya uuid acak.
export function wajibSesiDemo(req: NextRequest): string {
  const sesi = bacaAkun(req) ?? bacaSesiDemo(req);
  if (!sesi) throw new Galat("SESI_DEMO_DIPERLUKAN", 403);
  return sesi;
}

export async function workspaceSesi(tx: Tx, sesi: string, tulis = false) {
  const [w] = await tx<{ id: string; sampai: Date }[]>`
    select id, dibuat_pada + interval '24 hours' as sampai
    from public.workspaces where id <> ${WORKSPACE_DEMO} and (akun_id = ${sesi}
      or (demo and sesi_demo_id = ${sesi} and dibuat_pada > statement_timestamp() - interval '24 hours'))
    ${tulis ? tx`for update` : tx`for share`}
  `;
  return w;
}
