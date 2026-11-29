import type { NextRequest } from "next/server";
import { gantiSandi, gantiSandiSkema } from "@/server/akun/data-pribadi";
import { wajibAkun } from "@/server/akun/sesi";
import { db } from "@/server/db";
import { identitasIp, LajuDb } from "@/server/cari/batas-laju";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan, masukan } from "@/server/pembeli/http";

const laju = new LajuDb();

// Ganti kata sandi akun sendiri; 5 percobaan per 15 menit agar sandi lama tidak bisa ditebak dari sesi curian.
export const POST = (req: NextRequest) =>
  jalankan(req, async () => {
    const akun = wajibAkun(req);
    const { sandiLama, sandiBaru } = gantiSandiSkema.parse(await masukan(req));
    // R08-01: per IP juga, agar banyak akun dari satu IP tidak bisa membanjiri scrypt.
    const ip = identitasIp(req.headers, process.env.VERCEL === "1");
    if (!(await laju.ambil("ganti-sandi-ip/" + ip, 20, 15 * 60_000))) throw new Galat("TERLALU_SERING", 429);
    if (!(await laju.ambil("ganti-sandi/" + akun, 5, 15 * 60_000))) throw new Galat("TERLALU_SERING", 429);
    return Response.json(await gantiSandi(db(), akun, sandiLama, sandiBaru));
  });
