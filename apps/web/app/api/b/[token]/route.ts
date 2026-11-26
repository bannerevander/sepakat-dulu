import type { NextRequest } from "next/server";
import { pembeli } from "@/server/pembeli/http";
import { ringkasanPembeli } from "@/server/pembeli/layanan";

export function GET(
  req: NextRequest,
  ctx: { params: Promise<{ token: string }> },
) {
  return pembeli(req, ctx, ringkasanPembeli);
}
