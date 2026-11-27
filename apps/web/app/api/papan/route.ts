import type { NextRequest } from "next/server";
import { rutePemasok } from "@/server/data/http-pemasok";
import { bacaPapan } from "@/server/data/papan";

export const GET = (req: NextRequest) => rutePemasok(req, bacaPapan);
