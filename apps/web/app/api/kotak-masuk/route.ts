import type { NextRequest } from "next/server";
import { rutePemasok } from "@/server/data/http-pemasok";
import { bacaKotakMasuk } from "@/server/data/kotak-masuk";

export const GET = (req: NextRequest) => rutePemasok(req, bacaKotakMasuk);
