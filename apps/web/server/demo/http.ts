import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/server/db";
import { identitasIp, LajuDb, tandaLaju } from "@/server/cari/batas-laju";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";
import { jalankan } from "@/server/pembeli/http";
import { salinDemo } from "./salin";
import { bacaSesiDemo, COOKIE_SESI_DEMO, workspaceSesi, WORKSPACE_DEMO } from "./sesi";

const laju = new LajuDb();

export function bukaDemo(req: NextRequest, reset = false) {
  return jalankan(req, async () => {
    const sesi = bacaSesiDemo(req);
    if (reset && !sesi) throw new Galat("SESI_DEMO_DIPERLUKAN", 403);
    if (!reset && sesi) {
      const lama = await db().begin((tx) => workspaceSesi(tx, sesi));
      if (lama) return jawab(lama, sesi);
    }

    const ip = identitasIp(req.headers, process.env.VERCEL === "1");
    if (!(await laju.ambil("demo/" + ip, 20, 60_000))) throw new Galat("TERLALU_SERING", 429);

    const hasil = await db().begin(async (tx) => {
      if (reset && sesi) {
        const lama = await workspaceSesi(tx, sesi, true);
        if (!lama) throw new Galat("SESI_DEMO_DIPERLUKAN", 403);
        await hapusSesi(tx, [lama.id]);
      } else {
        await bersihkanSesiDemo(tx);
      }
      return salinDemo(tx);
    });
    return jawab(hasil, hasil.sesi);
  });
}

async function bersihkanSesiDemo(tx: Tx) {
  const lama = await tx<{ id: string }[]>`
    select id from public.workspaces where demo and sesi_demo_id is not null and id <> ${WORKSPACE_DEMO}
      and dibuat_pada <= statement_timestamp() - interval '24 hours'
    order by dibuat_pada limit 10 for update skip locked
  `;
  if (lama.length) await hapusSesi(tx, lama.map(({ id }) => id));
}

async function hapusSesi(tx: Tx, ids: string[]) {
  // Kaskade menghapus kunci bukti sebelum kesepakatan; FK ditunda hanya di transaksi ini (0008).
  await tx`set constraints public.kesepakatan_workspace_id_kid_workspace_fkey deferred`;
  const terpilih = tx`id in ${tx(ids)} and demo and sesi_demo_id is not null and id <> ${WORKSPACE_DEMO}`;
  // FK ke sel kalender menuntut pengecualian lembur dihapus sebelum kalender.
  await tx`delete from public.pengecualian_lembur where workspace_id in (select id from public.workspaces where ${terpilih})`;
  await tx`delete from public.workspaces where ${terpilih}`;
}

function jawab(hasil: { id: string; sampai: Date }, sesi: string) {
  const respons = NextResponse.json(
    { idWorkspace: hasil.id, kedaluwarsaPada: hasil.sampai.toISOString() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
  respons.cookies.set(COOKIE_SESI_DEMO, sesi + "." + tandaLaju("sesi-demo", sesi), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    expires: hasil.sampai,
  });
  return respons;
}
