import "server-only";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "../db";
import { identitasIp, LajuDb } from "../cari/batas-laju";
import { Galat } from "../konfirmasi/workspace";
import { idPenawaran, tokenPembeli, type GalatPenawaran } from "../kontrak";
import { bacaAkun, wajibAkun, wajibPembeli } from "../akun/sesi";
import { klaimPesanan } from "./akun-pembeli";

const laju = new LajuDb();
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
export async function jalankan(req: NextRequest, aksi: () => Promise<unknown>) {
  try {
    if (
      req.method !== "GET" &&
      ((req.headers.has("origin") &&
        req.headers.get("origin") !== req.nextUrl.origin) ||
        // Permintaan sah dari aplikasi sendiri selalu same-origin; same-site (subdomain lain) juga ditolak (R03-06).
        (req.headers.has("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin"))
    )
      throw new Galat("AKSES_DITOLAK", 403);
    const hasil = await aksi();
    if (hasil instanceof Response) {
      for (const [kunci, nilai] of Object.entries(headers)) hasil.headers.set(kunci, nilai);
      return hasil;
    }
    return Response.json(hasil, { headers });
  } catch (e) {
    const g =
      e instanceof Galat
        ? e
        : e instanceof z.ZodError || e instanceof SyntaxError
          ? new Galat("INPUT_TIDAK_VALID", 422)
          : new Galat("LAYANAN_TIDAK_TERSEDIA", 503);
    return Response.json(
      { kode: g.kode, opsi: g.opsi, mesin: g.mesin } satisfies GalatPenawaran,
      { status: g.status, headers },
    );
  }
}

export async function masukan(req: NextRequest) {
  if (
    req.headers.get("content-type")?.split(";")[0].trim() !== "application/json"
  )
    throw new Galat("INPUT_TIDAK_VALID", 415);
  const reader = req.body?.getReader();
  if (!reader) throw new Galat("INPUT_TIDAK_VALID", 422);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 8192) {
      await reader.cancel();
      throw new Galat("INPUT_TIDAK_VALID", 413);
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

export async function pembeli(
  req: NextRequest,
  ctx: { params: Promise<{ token: string }> },
  kerja: (sql: ReturnType<typeof db>, token: string) => Promise<unknown>,
  { interaksi = false }: { interaksi?: boolean } = {},
) {
  return jalankan(req, async () => {
    const { token } = await ctx.params;
    if (!tokenPembeli.safeParse(token).success)
      throw new Galat("TAUTAN_TIDAK_BERLAKU", 404);
    const ip = identitasIp(req.headers, process.env.VERCEL === "1");
    if (
      !(await laju.ambil("pembeli/" + ip, 120, 60000)) ||
      !(await laju.ambil(ip + "/" + token, 60, 60000))
    )
      throw new Galat("TERLALU_SERING", 429);
    // D-26: menjawab penawaran dan chat wajib akun pembeli; interaksi pertama mengikat pesanan ke akun itu.
    if (interaksi) await klaimPesanan(db(), token, await wajibPembeli(bacaAkun(req)));
    return kerja(db(), token);
  });
}

export async function pemasok(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
  kerja: (
    sql: ReturnType<typeof db>,
    id: string,
    akun: string,
  ) => Promise<unknown>,
) {
  return jalankan(req, async () => {
    const akun = wajibAkun(req);
    const id = idPenawaran.parse((await ctx.params).id);
    return kerja(db(), id, akun);
  });
}
