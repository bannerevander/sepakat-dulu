import type { NextRequest } from "next/server";
import { terbitkan, cabut } from "@/server/pembeli/layanan";
import { pemasok } from "@/server/pembeli/http";
type Context = { params: Promise<{ id: string }> };
export function POST(req: NextRequest, ctx: Context) {
  return pemasok(req, ctx, terbitkan);
}
export function DELETE(req: NextRequest, ctx: Context) {
  return pemasok(req, ctx, cabut);
}
