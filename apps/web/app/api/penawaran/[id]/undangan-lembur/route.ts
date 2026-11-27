import type { NextRequest } from "next/server";
import { pemasok } from "@/server/pembeli/http";
import { bacaUndangan, terbitkanUndangan } from "@/server/pembeli/lembur";

type Context = { params: Promise<{ id: string }> };
export const GET = (req: NextRequest, ctx: Context) => pemasok(req, ctx, bacaUndangan);
export const POST = (req: NextRequest, ctx: Context) => pemasok(req, ctx, terbitkanUndangan);
