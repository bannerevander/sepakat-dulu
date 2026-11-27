import type { NextRequest } from "next/server";
import { keluar } from "@/server/akun/http";

export const POST = (req: NextRequest) => keluar(req);
