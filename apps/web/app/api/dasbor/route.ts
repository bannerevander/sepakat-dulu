import type { NextRequest } from "next/server";
import { kueriPemasok, rutePemasok } from "@/server/data/http-pemasok";
import { bacaDasbor } from "@/server/data/dasbor";
import { kueriDasbor } from "@/server/kontrak-pemasok";

export function GET(req: NextRequest) {
  return rutePemasok(req, (tx, workspace) => {
    const { rentang } = kueriDasbor.parse(kueriPemasok(req));
    return bacaDasbor(tx, workspace, rentang);
  });
}
