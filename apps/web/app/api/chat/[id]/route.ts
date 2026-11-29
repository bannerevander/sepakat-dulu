import type { NextRequest } from "next/server";
import { wajibAkun } from "@/server/akun/sesi";
import { bacaPercakapan, kirimPesan, kirimPesanSkema, pihakDari } from "@/server/chat/percakapan";
import { db } from "@/server/db";
import { idPenawaran } from "@/server/kontrak";
import { jalankan, masukan } from "@/server/pembeli/http";

type Ctx = { params: Promise<{ id: string }> };
// D-28: isi percakapan (?tandai=1 dari halaman sendiri menandai dibaca) dan kirim pesan teks.
export const GET = (req: NextRequest, ctx: Ctx) =>
  jalankan(req, async () => {
    const p = await pihakDari(db(), wajibAkun(req));
    // R06-05: tanda dibaca hanya dari halaman aplikasi sendiri; tanpa Sec-Fetch-Site dianggap bukan.
    const tandai = req.nextUrl.searchParams.get("tandai") === "1" && req.headers.get("sec-fetch-site") === "same-origin";
    return bacaPercakapan(db(), idPenawaran.parse((await ctx.params).id), p, tandai);
  });
export const POST = (req: NextRequest, ctx: Ctx) =>
  jalankan(req, async () => {
    const p = await pihakDari(db(), wajibAkun(req));
    const id = idPenawaran.parse((await ctx.params).id);
    return kirimPesan(db(), id, p, kirimPesanSkema.parse(await masukan(req)).isi);
  });
