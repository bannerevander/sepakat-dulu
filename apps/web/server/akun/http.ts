import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/server/db";
import { identitasIp, LajuDb } from "@/server/cari/batas-laju";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan, masukan } from "@/server/pembeli/http";
import { salinContoh } from "./contoh";
import { cocokSandi, hashSandi, HASH_TIRUAN } from "./sandi";
import { bacaAkun, COOKIE_AKUN, nilaiCookieAkun } from "./sesi";
import { bacaUsaha, buatWorkspace } from "./usaha";

const laju = new LajuDb();
const skema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  sandi: z.string().min(6).max(128),
});

async function ambilLaju(req: NextRequest) {
  const ip = identitasIp(req.headers, process.env.VERCEL === "1");
  if (!(await laju.ambil("akun/" + ip, 10, 60_000))) throw new Galat("TERLALU_SERING", 429);
}

function masukkan(id: string) {
  const { nilai, kedaluwarsa } = nilaiCookieAkun(id);
  const r = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  r.cookies.set(COOKIE_AKUN, nilai, { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires: kedaluwarsa });
  return r;
}

export function daftar(req: NextRequest) {
  return jalankan(req, async () => {
    const { email, sandi } = skema.parse(await masukan(req));
    await ambilLaju(req);
    const hash = await hashSandi(sandi);
    const id = await db().begin(async (tx) => {
      const [a] = await tx<{ id: string; contoh: boolean }[]>`insert into public.akun (email, sandi_hash) values (${email}, ${hash})
        on conflict (email) do nothing
        returning id, exists (select 1 from public.akun_contoh c where c.email = akun.email) as contoh`;
      if (!a) throw new Galat("EMAIL_TERPAKAI", 409);
      // Akun percobaan juri (D-18) mendapat salinan data contoh; akun lain mulai kosong dari template sektor.
      if (a.contoh) await salinContoh(tx, a.id);
      else await buatWorkspace(tx, a.id);
      return a.id;
    });
    return masukkan(id);
  });
}

export function masuk(req: NextRequest) {
  return jalankan(req, async () => {
    const { email, sandi } = skema.parse(await masukan(req));
    await ambilLaju(req);
    // Per email juga (lintas IP), karena kata sandi minimal 6 (D-19): 20 percobaan per 15 menit (temuan Neon R03-05).
    if (!(await laju.ambil("masuk/" + email, 20, 15 * 60_000))) throw new Galat("TERLALU_SERING", 429);
    const [a] = await db()<{ id: string; sandi_hash: string }[]>`select id, sandi_hash from public.akun where email = ${email}`;
    const cocok = await cocokSandi(sandi, a?.sandi_hash ?? HASH_TIRUAN);
    if (!a || !cocok) throw new Galat("MASUK_GAGAL", 401);
    return masukkan(a.id);
  });
}

export function keluar(req: NextRequest) {
  return jalankan(req, async () => {
    const r = NextResponse.json({ ok: true });
    r.cookies.set(COOKIE_AKUN, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
    return r;
  });
}

export function saya(req: NextRequest) {
  return jalankan(req, async () => {
    const id = bacaAkun(req);
    if (!id) return { email: null };
    return db().begin(async (tx) => {
      const [a] = await tx<{ email: string; workspace: string | null }[]>`
        select a.email, w.id as workspace from public.akun a left join public.workspaces w on w.akun_id = a.id where a.id = ${id}`;
      if (!a) return { email: null };
      return { email: a.email, usaha: a.workspace ? await bacaUsaha(tx, a.workspace) : null };
    });
  });
}
