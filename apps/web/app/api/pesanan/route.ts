import type { NextRequest } from "next/server";
import { tulisPemasok } from "@/server/data/http-pemasok";
import { simpanPesanan } from "@/server/data/pesanan";
import { catatPesanan } from "@/server/kontrak-pemasok";

export function POST(req: NextRequest) {
  return tulisPemasok(req, catatPesanan, simpanPesanan);
}
