import type { NextRequest } from "next/server";
import { masukan, pembeli } from "@/server/pembeli/http";
import { bacaSetuju, jawabSetuju, simpanSetuju } from "@/server/pembeli/lembur";

// Tautan persetujuan lembur untuk perangkat pekerja (FR-GATE-03 P1): tanpa akun, batas laju sama dengan tautan pembeli.
type Context = { params: Promise<{ token: string }> };
export const GET = (req: NextRequest, ctx: Context) => pembeli(req, ctx, (sql, token) => bacaSetuju(sql, token, req));
export const POST = (req: NextRequest, ctx: Context) =>
  pembeli(req, ctx, async (sql, token) => simpanSetuju(sql, token, req, jawabSetuju.parse(await masukan(req)).setuju));
