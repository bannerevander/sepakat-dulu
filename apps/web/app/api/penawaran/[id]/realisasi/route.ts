import type { NextRequest } from "next/server";
import { catatRealisasi, catatRealisasiSkema } from "@/server/data/realisasi";
import { masukan, pemasok } from "@/server/pembeli/http";

// FR-REAL-01: catat serah terima per tenggat untuk janji yang sudah dikunci.
type Context = { params: Promise<{ id: string }> };
export const POST = (req: NextRequest, ctx: Context) =>
  pemasok(req, ctx, async (sql, id, akun) => catatRealisasi(sql, id, akun, catatRealisasiSkema.parse(await masukan(req))));
