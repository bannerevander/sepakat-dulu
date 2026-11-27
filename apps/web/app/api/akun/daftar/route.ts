import type { NextRequest } from "next/server";
import { daftar } from "@/server/akun/http";

export const POST = (req: NextRequest) => daftar(req);
