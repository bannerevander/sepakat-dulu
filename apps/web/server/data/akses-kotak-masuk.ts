import "server-only";
import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { tandaLaju } from "@/server/cari/batas-laju";

export const COOKIE_KOTAK_MASUK = "__Host-kotak-masuk-demo";
const MASA_AKSES_MS = 24 * 60 * 60_000;
const MAKS_PERMINTAAN = 10;
const isiAkses = z.object({
  sampai: z.number().int().positive(),
  id: z.array(z.uuid()).max(MAKS_PERMINTAAN),
});

function bacaAkses(token: string | undefined, sekarang: number): z.infer<typeof isiAkses> | null {
  if (!token || token.length > 1024) return null;
  const [isi, tanda, lebih] = token.split(".");
  if (!isi || lebih !== undefined || !/^[a-f0-9]{64}$/.test(tanda ?? "")) return null;
  if (!timingSafeEqual(Buffer.from(tanda, "hex"), Buffer.from(tandaLaju("kotak-masuk", isi), "hex"))) return null;
  try {
    const r = isiAkses.safeParse(JSON.parse(Buffer.from(isi, "base64url").toString("utf8")));
    return r.success && r.data.sampai > sekarang ? r.data : null;
  } catch {
    return null;
  }
}

export function idPermintaanDemo(token: string | undefined, sekarang = Date.now()): string[] {
  return bacaAkses(token, sekarang)?.id ?? [];
}

export async function beriAksesPermintaanDemo(id: string) {
  const jar = await cookies();
  const sekarang = Date.now();
  const lama = bacaAkses(jar.get(COOKIE_KOTAK_MASUK)?.value, sekarang);
  const akses = {
    sampai: lama?.sampai ?? sekarang + MASA_AKSES_MS,
    id: [id, ...(lama?.id ?? [])].slice(0, MAKS_PERMINTAAN),
  };
  const isi = Buffer.from(JSON.stringify(akses)).toString("base64url");
  jar.set(COOKIE_KOTAK_MASUK, `${isi}.${tandaLaju("kotak-masuk", isi)}`, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    expires: new Date(akses.sampai),
  });
}
