import type { NextRequest } from "next/server";
import { konfirmasi } from "@/server/konfirmasi/transaksi";
import { konfirmasiPenawaran, kunciIdempoten } from "@/server/kontrak";
import { pemasok, masukan } from "@/server/pembeli/http";
export function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  return pemasok(req, ctx, async (sql, id, sesi) =>
    konfirmasi(
      sql,
      id,
      sesi,
      kunciIdempoten.parse(req.headers.get("Idempotency-Key")),
      konfirmasiPenawaran.parse(await masukan(req)),
    ),
  );
}
