import type { NextRequest } from "next/server";
import { bacaTabel } from "@/server/pembeli/layanan";
import { pembeli } from "@/server/pembeli/http";

export function GET(
  req: NextRequest,
  ctx: { params: Promise<{ token: string }> },
) {
  return pembeli(req, ctx, async (sql, token, akun) => bacaTabel(sql, token, akun!), { interaksi: true });
}
