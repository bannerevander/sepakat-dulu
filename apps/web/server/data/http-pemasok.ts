import "server-only";
import type { NextRequest } from "next/server";
import type { ZodType } from "zod";
import { db } from "@/server/db";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";
import { wajibSesiDemo, workspaceSesi } from "@/server/demo/sesi";
import { jalankan, masukan } from "@/server/pembeli/http";

export function rutePemasok(
  req: NextRequest,
  kerja: (tx: Tx, workspace: string) => Promise<unknown>,
) {
  return jalankan(req, () => {
    const sesi = wajibSesiDemo(req);
    return diWorkspace(sesi, kerja, false);
  });
}

export function tulisPemasok<T>(
  req: NextRequest,
  skema: ZodType<T>,
  kerja: (tx: Tx, workspace: string, input: T) => Promise<unknown>,
) {
  return jalankan(req, async () => {
    const sesi = wajibSesiDemo(req);
    const input = skema.parse(await masukan(req));
    return diWorkspace(sesi, (tx, workspace) => kerja(tx, workspace, input), true);
  });
}

function diWorkspace(sesi: string, kerja: (tx: Tx, workspace: string) => Promise<unknown>, tulis: boolean) {
  return db().begin(async (tx) => {
    const w = await workspaceSesi(tx, sesi, tulis);
    if (!w) throw new Galat("SESI_DEMO_DIPERLUKAN", 403);
    return kerja(tx, w.id);
  });
}

export function kueriPemasok(req: NextRequest) {
  const parameter = [...req.nextUrl.searchParams];
  if (new Set(parameter.map(([kunci]) => kunci)).size !== parameter.length) {
    throw new Galat("INPUT_TIDAK_VALID", 422);
  }
  return Object.fromEntries(parameter);
}

export function periksaPeran(peran: string, perlu: "kepala_produksi" | "pemilik") {
  // shortcut: pilihan peran hanya untuk workspace demo yang terisolasi, ganti dengan identitas dan keanggotaan saat login tersedia.
  if (peran !== perlu) throw new Galat("AKSES_DITOLAK", 403);
}
