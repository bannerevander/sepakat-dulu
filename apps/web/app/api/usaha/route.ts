import type { NextRequest } from "next/server";
import { aturUsaha, bacaUsaha, simpanUsaha } from "@/server/akun/usaha";
import { rutePemasok, tulisPemasok } from "@/server/data/http-pemasok";

export const GET = (req: NextRequest) => rutePemasok(req, bacaUsaha);
export const PUT = (req: NextRequest) => tulisPemasok(req, aturUsaha, simpanUsaha);
