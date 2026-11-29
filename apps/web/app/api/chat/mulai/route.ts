import type { NextRequest } from "next/server";
import { wajibAkun } from "@/server/akun/sesi";
import { mulaiPercakapan, mulaiSkema, pihakDari } from "@/server/chat/percakapan";
import { db } from "@/server/db";
import { jalankan, masukan } from "@/server/pembeli/http";

// D-28: buka/buat percakapan (pembeli: dari profil bengkel atau tautan penawaran; UMKM: dari pesanan berpembeli).
export const POST = (req: NextRequest) =>
  jalankan(req, async () => mulaiPercakapan(db(), await pihakDari(db(), wajibAkun(req)), mulaiSkema.parse(await masukan(req))));
