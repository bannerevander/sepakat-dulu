import type { NextRequest } from "next/server";
import { beriRespons } from "@/server/pembeli/layanan";
import { pembeli, masukan } from "@/server/pembeli/http";
import { kunciIdempoten, responsPembeli } from "@/server/kontrak";

export function POST(
  req: NextRequest,
  ctx: { params: Promise<{ token: string }> },
) {
  return pembeli(req, ctx, async (sql, token, akun) =>
    beriRespons(
      sql,
      token,
      kunciIdempoten.parse(req.headers.get("Idempotency-Key")),
      responsPembeli.parse(await masukan(req)),
      akun!,
    ),
    { interaksi: true },
  );
}
