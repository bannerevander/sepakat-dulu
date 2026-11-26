import type { NextRequest } from "next/server";
import { tulisPemasok } from "@/server/data/http-pemasok";
import { sahkanSel } from "@/server/data/kapasitas";
import { sahkanKapasitas } from "@/server/kontrak-pemasok";

export function POST(req: NextRequest) {
  return tulisPemasok(req, sahkanKapasitas, sahkanSel);
}
