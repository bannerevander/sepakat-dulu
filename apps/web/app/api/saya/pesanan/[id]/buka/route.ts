import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { bacaAkun, wajibPembeli } from "@/server/akun/sesi";
import { idPenawaran } from "@/server/kontrak";
import { bukaPesanan } from "@/server/pembeli/akun-pembeli";
import { LajuDb } from "@/server/cari/batas-laju";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan, masukan } from "@/server/pembeli/http";

const laju = new LajuDb();

// D-26: token khusus akun untuk membuka penawaran dari Pesanan saya (POST: cek Origin di jalankan).
export const POST = (req: NextRequest, ctx: { params: Promise<{ id: string }> }) =>
  jalankan(req, async () => {
    const akun = await wajibPembeli(bacaAkun(req));
    await masukan(req);
    if (!(await laju.ambil("buka/" + akun, 60, 60_000))) throw new Galat("TERLALU_SERING", 429);
    return bukaPesanan(db(), idPenawaran.parse((await ctx.params).id), akun);
  });
