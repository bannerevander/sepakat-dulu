import type { NextRequest } from "next/server";
import { aturUlangSandi, aturUlangSkema } from "@/server/akun/reset-sandi";
import { COOKIE_AKUN } from "@/server/akun/sesi";
import { db } from "@/server/db";
import { identitasIp, LajuDb } from "@/server/cari/batas-laju";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan, masukan } from "@/server/pembeli/http";

const laju = new LajuDb();

// D-32: atur kata sandi baru dengan token dari email (sekali pakai, 30 menit).
export const POST = (req: NextRequest) =>
  jalankan(req, async () => {
    const ip = identitasIp(req.headers, process.env.VERCEL === "1");
    if (!(await laju.ambil("atur-ulang-ip/" + ip, 20, 15 * 60_000))) throw new Galat("TERLALU_SERING", 429);
    const { token, sandiBaru } = aturUlangSkema.parse(await masukan(req));
    const r = Response.json(await aturUlangSandi(db(), token, sandiBaru));
    // R09-04: sesi lama di browser ini dihapus; masuk lagi dengan sandi baru.
    r.headers.append("Set-Cookie", `${COOKIE_AKUN}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
    return r;
  });
