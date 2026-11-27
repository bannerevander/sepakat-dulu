import type { NextRequest } from "next/server";
import { masuk } from "@/server/akun/http";

export const POST = (req: NextRequest) => masuk(req);
