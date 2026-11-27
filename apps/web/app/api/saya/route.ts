import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { bacaAkun, wajibPembeli } from "@/server/akun/sesi";
import { bacaPesananSaya } from "@/server/pembeli/akun-pembeli";
import { jalankan } from "@/server/pembeli/http";

// D-26: Pesanan saya (akun pembeli).
export const GET = (req: NextRequest) =>
  jalankan(req, async () => bacaPesananSaya(db(), await wajibPembeli(bacaAkun(req))));
