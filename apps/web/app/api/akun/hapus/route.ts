import type { NextRequest } from "next/server";
import { hapusAkun, hapusAkunSkema } from "@/server/akun/data-pribadi";
import { COOKIE_AKUN, wajibAkun } from "@/server/akun/sesi";
import { db } from "@/server/db";
import { LajuDb } from "@/server/cari/batas-laju";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan, masukan } from "@/server/pembeli/http";

const laju = new LajuDb();

// FR-PRIV-01: hapus akun sendiri; cookie sesi ikut dihapus.
export const POST = (req: NextRequest) =>
  jalankan(req, async () => {
    const akun = wajibAkun(req);
    const { email, sandi } = hapusAkunSkema.parse(await masukan(req));
    if (!(await laju.ambil("hapus-akun/" + akun, 5, 15 * 60_000))) throw new Galat("TERLALU_SERING", 429);
    const hasil = await hapusAkun(db(), akun, email, sandi);
    const r = Response.json(hasil);
    r.headers.append("Set-Cookie", `${COOKIE_AKUN}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
    return r;
  });
