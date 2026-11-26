import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { identitasIp, LajuDb } from "@/server/cari/batas-laju";
import { verifikasiBukti } from "@/server/bukti/verifikasi";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan } from "@/server/pembeli/http";

const laju = new LajuDb();

// Publik tanpa login (FR-PROOF-03); dibatasi per IP agar hash tidak bisa ditebak beruntun.
export function GET(req: NextRequest, ctx: { params: Promise<{ hash: string }> }) {
  return jalankan(req, async () => {
    const ip = identitasIp(req.headers, process.env.VERCEL === "1");
    if (!(await laju.ambil("bukti/" + ip, 60, 60_000))) throw new Galat("TERLALU_SERING", 429);
    return verifikasiBukti(db(), (await ctx.params).hash.toLowerCase());
  });
}
