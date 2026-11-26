import type { NextRequest } from "next/server";
import { pemasok } from "@/server/pembeli/http";
import { pemasokDemo } from "@/server/konfirmasi/workspace";
import { ujiPenawaran } from "@/server/data/pesanan";

export function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return pemasok(req, ctx, (sql, id, sesi) =>
    sql.begin(async (tx) => {
      await pemasokDemo(tx, id, sesi);
      return ujiPenawaran(tx, id);
    }));
}
