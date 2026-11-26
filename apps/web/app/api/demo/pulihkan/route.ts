import type { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/server/db";
import { identitasIp, LajuDb } from "@/server/cari/batas-laju";
import { ubahDiamDiam } from "@/server/bukti/verifikasi";
import { wajibSesiDemo, workspaceSesi } from "@/server/demo/sesi";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan, masukan } from "@/server/pembeli/http";

const laju = new LajuDb();
const isi = z.strictObject({ hash: z.string().regex(/^[0-9a-f]{64}$/) });

// FR-PROOF-04: hanya bukti yang sedang dibuka, di salinan sesi demo milik pemanggil; seed dan workspace sungguhan ditolak.
export function POST(req: NextRequest) {
  return jalankan(req, async () => {
    const sesi = wajibSesiDemo(req);
    const { hash } = isi.parse(await masukan(req));
    if (!(await laju.ambil("bukti-demo/" + identitasIp(req.headers, process.env.VERCEL === "1"), 30, 60_000))) throw new Galat("TERLALU_SERING", 429);
    return db().begin(async (tx) => {
      const w = await workspaceSesi(tx, sesi, true);
      if (!w) throw new Galat("SESI_DEMO_DIPERLUKAN", 403);
      return ubahDiamDiam(tx, w.id, false, hash);
    });
  });
}
