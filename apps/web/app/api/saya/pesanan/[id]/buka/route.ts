import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { bacaAkun, wajibPembeli } from "@/server/akun/sesi";
import { idPenawaran } from "@/server/kontrak";
import { bukaPesanan } from "@/server/pembeli/akun-pembeli";
import { jalankan } from "@/server/pembeli/http";

// D-26: token khusus akun untuk membuka penawaran dari Pesanan saya (POST: cek Origin di jalankan).
export const POST = (req: NextRequest, ctx: { params: Promise<{ id: string }> }) =>
  jalankan(req, async () => {
    const akun = await wajibPembeli(bacaAkun(req));
    return bukaPesanan(db(), idPenawaran.parse((await ctx.params).id), akun);
  });
