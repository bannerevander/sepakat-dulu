import type { NextRequest } from "next/server";
import { wajibAkun } from "@/server/akun/sesi";
import { kirimPenawaran, kirimPenawaranSkema, pihakDari } from "@/server/chat/percakapan";
import { db } from "@/server/db";
import { idPenawaran } from "@/server/kontrak";
import { jalankan, masukan } from "@/server/pembeli/http";

// D-28: UMKM mengirim kartu penawaran ke chat (menerbitkan tautan bila perlu).
export const POST = (req: NextRequest, ctx: { params: Promise<{ id: string }> }) =>
  jalankan(req, async () => {
    const p = await pihakDari(db(), wajibAkun(req));
    const id = idPenawaran.parse((await ctx.params).id);
    return kirimPenawaran(db(), id, p, kirimPenawaranSkema.parse(await masukan(req)).idPenawaran);
  });
