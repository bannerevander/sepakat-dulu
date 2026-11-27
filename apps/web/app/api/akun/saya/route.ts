import type { NextRequest } from "next/server";
import { saya } from "@/server/akun/http";

export const GET = (req: NextRequest) => saya(req);
