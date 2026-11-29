import type { NextRequest } from "next/server";
import { rutePemasok } from "@/server/data/http-pemasok";
import { bacaPeringatan } from "@/server/data/peringatan";

// FR-REAL-03: janji aktif yang tidak lagi aman setelah Lapor Harian.
export const GET = (req: NextRequest) => rutePemasok(req, bacaPeringatan);
