import type { NextRequest } from "next/server";
import { pemasok } from "@/server/pembeli/http";
import { pemilikWorkspace } from "@/server/konfirmasi/workspace";
import { ujiPenawaran } from "@/server/data/pesanan";

export function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return pemasok(req, ctx, (sql, id, akun) =>
    sql.begin(async (tx) => {
      await pemilikWorkspace(tx, id, akun);
      return ujiPenawaran(tx, id);
    }));
}
