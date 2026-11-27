import "server-only";
import type { NextRequest } from "next/server";
import type { ZodType } from "zod";
import { db } from "@/server/db";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";
import { wajibAkun, workspaceAkun } from "@/server/akun/sesi";
import { jalankan, masukan } from "@/server/pembeli/http";

export function rutePemasok(
  req: NextRequest,
  kerja: (tx: Tx, workspace: string) => Promise<unknown>,
) {
  return jalankan(req, () => {
    return diWorkspace(wajibAkun(req), kerja, false);
  });
}

export function tulisPemasok<T>(
  req: NextRequest,
  skema: ZodType<T>,
  kerja: (tx: Tx, workspace: string, input: T) => Promise<unknown>,
) {
  return jalankan(req, async () => {
    const akun = wajibAkun(req);
    const input = skema.parse(await masukan(req));
    return diWorkspace(akun, (tx, workspace) => kerja(tx, workspace, input), true);
  });
}

function diWorkspace(akun: string, kerja: (tx: Tx, workspace: string) => Promise<unknown>, tulis: boolean) {
  return db().begin(async (tx) => {
    const w = await workspaceAkun(tx, akun, tulis);
    if (!w) {
      // Akun pembeli tidak punya workspace (D-26): arahkan ke Pesanan saya, bukan ke halaman Masuk.
      const [a] = await tx<{ jenis: string }[]>`select jenis from public.akun where id = ${akun}`;
      throw a?.jenis === "pembeli" ? new Galat("KHUSUS_UMKM", 403) : new Galat("MASUK_DIPERLUKAN", 401);
    }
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
