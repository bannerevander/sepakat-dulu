import type { NextRequest } from "next/server";
import { rutePemasok, tulisPemasok } from "@/server/data/http-pemasok";
import { bacaMitra, simpanMitra } from "@/server/data/mitra";
import { catatMitra } from "@/server/kontrak-pemasok";

export function GET(req: NextRequest) {
  return rutePemasok(req, bacaMitra);
}

export function POST(req: NextRequest) {
  return tulisPemasok(req, catatMitra, simpanMitra);
}
