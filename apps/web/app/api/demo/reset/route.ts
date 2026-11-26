import type { NextRequest } from "next/server";
import { bukaDemo } from "@/server/demo/http";

export function POST(req: NextRequest) {
  return bukaDemo(req, true);
}
