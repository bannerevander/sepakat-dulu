import type { NextRequest } from "next/server";
import { pemasok } from "@/server/pembeli/http";
import { ringkasanPenawaran } from "@/server/pembeli/layanan";

export function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  return pemasok(req, ctx, ringkasanPenawaran);
}
