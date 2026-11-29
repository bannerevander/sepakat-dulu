import type { NextRequest } from "next/server";
import { simpanRevisi } from "@/server/data/pesanan";
import { pemilikWorkspace } from "@/server/konfirmasi/workspace";
import { catatPesanan } from "@/server/kontrak-pemasok";
import { masukan, pemasok } from "@/server/pembeli/http";

// FR-CONF-03: revisi jadwal janji yang sudah dikunci → versi penawaran baru untuk pesanan yang sama.
type Context = { params: Promise<{ id: string }> };
export const POST = (req: NextRequest, ctx: Context) =>
  pemasok(req, ctx, async (sql, id, akun) => {
    const r = catatPesanan.parse(await masukan(req));
    return sql.begin(async (tx) => simpanRevisi(tx, await pemilikWorkspace(tx, id, akun), id, r));
  });
