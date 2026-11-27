import type { NextRequest } from "next/server";
import { tulisPemasok } from "@/server/data/http-pemasok";
import { tanggapi, tanggapiPapan } from "@/server/data/papan";

export const POST = (req: NextRequest) => tulisPemasok(req, tanggapiPapan, tanggapi);
