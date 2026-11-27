import type { NextRequest } from "next/server";
import { jawabMinimum } from "@/server/pembeli/layanan";
import { pembeli, masukan } from "@/server/pembeli/http";
import { minimumPembeli } from "@/server/kontrak";

export function POST(
  req: NextRequest,
  ctx: { params: Promise<{ token: string }> },
) {
  return pembeli(req, ctx, async (sql, token, akun) =>
    jawabMinimum(sql, token, minimumPembeli.parse(await masukan(req)), akun!),
    { interaksi: true },
  );
}
