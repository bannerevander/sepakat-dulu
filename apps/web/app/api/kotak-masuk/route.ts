import type { NextRequest } from "next/server";
import { COOKIE_KOTAK_MASUK, idPermintaanDemo } from "@/server/data/akses-kotak-masuk";
import type { ResponsKotakMasuk } from "@/server/data/kontrak-kotak-masuk";
import { bacaKotakMasukDemo } from "@/server/data/kotak-masuk";

function jawab(isi: ResponsKotakMasuk, status: number) {
  return Response.json(isi, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(req: NextRequest) {
  const workspace = req.nextUrl.searchParams.getAll("workspace");
  if (workspace.length !== 1 || workspace[0] !== "demo") {
    return jawab({ ok: false, kode: "WORKSPACE_TIDAK_DIIZINKAN" }, 403);
  }
  try {
    const id = idPermintaanDemo(req.cookies.get(COOKIE_KOTAK_MASUK)?.value);
    const hasil = await bacaKotakMasukDemo(workspace[0], id);
    return hasil
      ? jawab({ ok: true, hasil }, 200)
      : jawab({ ok: false, kode: "WORKSPACE_TIDAK_DIIZINKAN" }, 403);
  } catch {
    return jawab({ ok: false, kode: "KOTAK_MASUK_TIDAK_TERSEDIA" }, 503);
  }
}
