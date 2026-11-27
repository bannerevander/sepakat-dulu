import type { NextRequest } from "next/server";
import { masukan, pemasok } from "@/server/pembeli/http";
import { bacaChatPemasok, kirimChat, kirimChatPemasok } from "@/server/pembeli/chat";

// D-22: chat sisi UMKM (pemilik workspace). ?tandai=1 menandai pesan pembeli sudah dibaca.
type Context = { params: Promise<{ id: string }> };
export const GET = (req: NextRequest, ctx: Context) =>
  pemasok(req, ctx, (sql, id, akun) => bacaChatPemasok(sql, id, akun, req.nextUrl.searchParams.get("tandai") === "1"));
export const POST = (req: NextRequest, ctx: Context) =>
  pemasok(req, ctx, async (sql, id, akun) => kirimChatPemasok(sql, id, akun, kirimChat.parse(await masukan(req)).isi));
