import type { NextRequest } from "next/server";
import { COOKIE_KOTAK_MASUK, idPermintaanDemo } from "@/server/data/akses-kotak-masuk";
import type { ResponsKotakMasuk } from "@/server/data/kontrak-kotak-masuk";
import { bacaKotakMasukDemo } from "@/server/data/kotak-masuk";
import { db } from "@/server/db";
import { wajibSesiDemo, workspaceSesi } from "@/server/demo/sesi";
import { Galat } from "@/server/konfirmasi/workspace";

function jawab(isi: ResponsKotakMasuk, status: number) {
  return Response.json(isi, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(req: NextRequest) {
  const workspace = req.nextUrl.searchParams.getAll("workspace");
  if (workspace.length !== 1 || workspace[0] !== "demo") {
    return jawab({ ok: false, kode: "WORKSPACE_TIDAK_DIIZINKAN" }, 403);
  }
  try {
    const sesi = wajibSesiDemo(req);
    const id = idPermintaanDemo(req.cookies.get(COOKIE_KOTAK_MASUK)?.value);
    const hasil = await db().begin(async (tx) => {
      const w = await workspaceSesi(tx, sesi);
      return w && bacaKotakMasukDemo(tx, w.id, id);
    });
    return hasil
      ? jawab({ ok: true, hasil }, 200)
      : jawab({ ok: false, kode: "SESI_DEMO_DIPERLUKAN" }, 403);
  } catch (e) {
    if (e instanceof Galat && (e.kode === "SESI_DEMO_DIPERLUKAN" || e.kode === "AKSES_DITOLAK")) {
      return jawab({ ok: false, kode: e.kode }, e.status);
    }
    return jawab({ ok: false, kode: "KOTAK_MASUK_TIDAK_TERSEDIA" }, 503);
  }
}
