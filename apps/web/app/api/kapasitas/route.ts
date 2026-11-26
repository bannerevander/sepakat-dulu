import type { NextRequest } from "next/server";
import { kueriPemasok, rutePemasok, tulisPemasok } from "@/server/data/http-pemasok";
import { bacaKapasitas, tulisKapasitas } from "@/server/data/kapasitas";
import { kueriKapasitas, ubahKapasitas } from "@/server/kontrak-pemasok";

export function GET(req: NextRequest) {
  return rutePemasok(req, async (tx, workspace) => {
    const { dari, hari } = kueriKapasitas.parse(kueriPemasok(req));
    return bacaKapasitas(tx, workspace, dari, hari);
  });
}

export function PUT(req: NextRequest) {
  return tulisPemasok(req, ubahKapasitas, tulisKapasitas);
}
