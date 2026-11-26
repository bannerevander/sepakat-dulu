import type { NextRequest } from "next/server";
import { kueriPemasok, rutePemasok } from "@/server/data/http-pemasok";
import { bacaSaran } from "@/server/data/lapor-harian";
import { kueriSaran } from "@/server/kontrak-pemasok";

export function GET(req: NextRequest) {
  return rutePemasok(req, (tx, workspace) => {
    const { keluargaProduk } = kueriSaran.parse(kueriPemasok(req));
    return bacaSaran(tx, workspace, keluargaProduk);
  });
}
