import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { ubahDiamDiam } from "@/server/bukti/verifikasi";
import { wajibSesiDemo, workspaceSesi } from "@/server/demo/sesi";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan } from "@/server/pembeli/http";

// FR-PROOF-04: hanya workspace salinan sesi demo milik pemanggil; seed dan workspace sungguhan ditolak.
export function POST(req: NextRequest) {
  return jalankan(req, async () => {
    const sesi = wajibSesiDemo(req);
    return db().begin(async (tx) => {
      const w = await workspaceSesi(tx, sesi, true);
      if (!w) throw new Galat("SESI_DEMO_DIPERLUKAN", 403);
      return ubahDiamDiam(tx, w.id, false);
    });
  });
}
