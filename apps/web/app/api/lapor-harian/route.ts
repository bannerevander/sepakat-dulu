import type { NextRequest } from "next/server";
import { tulisPemasok } from "@/server/data/http-pemasok";
import { tulisLaporHarian } from "@/server/data/lapor-harian";
import { simpanLaporHarian } from "@/server/kontrak-pemasok";

export function POST(req: NextRequest) {
  return tulisPemasok(req, simpanLaporHarian, tulisLaporHarian);
}
