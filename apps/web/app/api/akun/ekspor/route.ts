import type { NextRequest } from "next/server";
import { eksporData } from "@/server/akun/data-pribadi";
import { wajibAkun } from "@/server/akun/sesi";
import { db } from "@/server/db";
import { LajuDb } from "@/server/cari/batas-laju";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan } from "@/server/pembeli/http";

const laju = new LajuDb();
// FR-PRIV-01: unduh semua data milik akun (JSON); dibatasi agar kueri berat tidak bisa diulang terus.
export const GET = (req: NextRequest) =>
  jalankan(req, async () => {
    const akun = wajibAkun(req);
    if (!(await laju.ambil("ekspor/" + akun, 10, 15 * 60_000))) throw new Galat("TERLALU_SERING", 429);
    return eksporData(db(), akun);
  });
