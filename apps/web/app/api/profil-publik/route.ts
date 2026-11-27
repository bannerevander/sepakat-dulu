import type { NextRequest } from "next/server";
import { rutePemasok, tulisPemasok } from "@/server/data/http-pemasok";
import { bacaProfilSaya, simpanProfilSaya, ubahProfilSaya } from "@/server/data/profil-publik";

export const GET = (req: NextRequest) => rutePemasok(req, bacaProfilSaya);
export const PUT = (req: NextRequest) => tulisPemasok(req, ubahProfilSaya, simpanProfilSaya);
