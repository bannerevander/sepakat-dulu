import type { NextRequest } from "next/server";
import { rutePemasok, tulisPemasok } from "@/server/data/http-pemasok";
import { bacaPengaturanProduksi, tulisPengaturanProduksi } from "@/server/data/pengaturan-produksi";
import { ubahPengaturanProduksi } from "@/server/kontrak-pemasok";

export function GET(req: NextRequest) {
  return rutePemasok(req, bacaPengaturanProduksi);
}

export function PUT(req: NextRequest) {
  return tulisPemasok(req, ubahPengaturanProduksi, tulisPengaturanProduksi);
}
