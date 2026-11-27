import type { NextRequest } from "next/server";
import { masukan, pembeli } from "@/server/pembeli/http";
import { bacaChatPembeli, kirimChat, kirimChatPembeli } from "@/server/pembeli/chat";

// D-22: chat sisi pembeli (tautan bertoken). ?tandai=1 menandai pesan bengkel sudah dibaca.
type Context = { params: Promise<{ token: string }> };
export const GET = (req: NextRequest, ctx: Context) =>
  pembeli(req, ctx, (sql, token) => bacaChatPembeli(sql, token, req.nextUrl.searchParams.get("tandai") === "1"));
export const POST = (req: NextRequest, ctx: Context) =>
  pembeli(req, ctx, async (sql, token) => kirimChatPembeli(sql, token, kirimChat.parse(await masukan(req)).isi));
