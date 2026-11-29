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
import { WORKSPACE_DEMO } from "@/server/demo/konstanta";
import { bacaUsaha, buatWorkspace } from "./usaha";

const laju = new LajuDb();
const skema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  sandi: z.string().min(6).max(128),
});
// D-26: daftar memilih jenis akun; bawaan UMKM agar klien lama tetap berjalan.
const skemaDaftar = skema.extend({
  jenis: z.enum(["umkm", "pembeli"]).default("umkm"),
  // Nama tampilan opsional pembeli (UX-14); kosong = tidak diisi.
  nama: z.string().trim().max(60).refine((s) => !/[\u0000-\u001f\u007f]/.test(s)).optional().transform((n) => n || null),
});
type Jenis = "umkm" | "pembeli";

async function ambilLaju(req: NextRequest) {
  const ip = identitasIp(req.headers, process.env.VERCEL === "1");
  // 20/menit per IP: juri di satu Wi-Fi dan akun pembeli (D-26); tebakan sandi tetap dibatasi per email di masuk().
  if (!(await laju.ambil("akun/" + ip, 20, 60_000))) throw new Galat("TERLALU_SERING", 429);
}

function masukkan(id: string, jenis: Jenis, siap = true) {
  const { nilai, kedaluwarsa } = nilaiCookieAkun(id);
  // siap: usaha sudah berisi (bengkel contoh / data contoh), jadi tidak perlu wizard /mulai.
  const r = NextResponse.json({ ok: true, jenis, siap }, { headers: { "Cache-Control": "private, no-store" } });
  r.cookies.set(COOKIE_AKUN, nilai, { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires: kedaluwarsa });
  return r;
}

export function daftar(req: NextRequest) {
  return jalankan(req, async () => {
    const { email, sandi, jenis, nama } = skemaDaftar.parse(await masukan(req));
    await ambilLaju(req);
    const hash = await hashSandi(sandi);
    const [id, siap] = await db().begin(async (tx): Promise<[string, boolean]> => {
      // Email bengkel contoh dicadangkan untuk akun UMKM pengelolanya (R05-07).
      if (jenis === "pembeli" && (await tx`select 1 from public.akun_bengkel where email = ${email}`).length) throw new Galat("INPUT_TIDAK_VALID", 422);
      const [a] = await tx<{ id: string; contoh: boolean }[]>`insert into public.akun (email, sandi_hash, jenis, nama) values (${email}, ${hash}, ${jenis}, ${jenis === "pembeli" ? nama : null})
        on conflict (email) do nothing
        returning id, exists (select 1 from public.akun_contoh c where c.email = akun.email) as contoh`;
      if (!a) throw new Galat("EMAIL_TERPAKAI", 409);
      if (jenis === "pembeli") return [a.id, true];
      // Bengkel contoh yang terdaftar di akun_bengkel diambil alih utuh (D-26); hanya sekali, selama belum berpemilik.
      const [ambil] = await tx`update public.workspaces w set akun_id = ${a.id}, demo = false
        from public.akun_bengkel b where b.email = ${email} and w.id = b.workspace_id and w.akun_id is null and w.demo
          and w.id <> ${WORKSPACE_DEMO} and w.sesi_demo_id is null
        returning w.id`;
      if (ambil) return [a.id, true];
      // Akun percobaan juri (D-18) mendapat salinan data contoh; akun lain mulai kosong dari template sektor.
      if (a.contoh) await salinContoh(tx, a.id);
      else await buatWorkspace(tx, a.id);
      return [a.id, a.contoh];
    });
    return masukkan(id, jenis, siap);
  });
}

export function masuk(req: NextRequest) {
  return jalankan(req, async () => {
    const { email, sandi } = skema.parse(await masukan(req));
    await ambilLaju(req);
    // Per email juga (lintas IP), karena kata sandi minimal 6 (D-19): 20 percobaan per 15 menit (temuan Neon R03-05).
    if (!(await laju.ambil("masuk/" + email, 20, 15 * 60_000))) throw new Galat("TERLALU_SERING", 429);
    const [a] = await db()<{ id: string; sandi_hash: string; jenis: Jenis }[]>`select id, sandi_hash, jenis from public.akun where email = ${email}`;
    const cocok = await cocokSandi(sandi, a?.sandi_hash ?? HASH_TIRUAN);
    if (!a || !cocok) throw new Galat("MASUK_GAGAL", 401);
    return masukkan(a.id, a.jenis);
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
      const [a] = await tx<{ email: string; jenis: Jenis; nama: string | null; workspace: string | null }[]>`
        select a.email, a.jenis, a.nama, w.id as workspace from public.akun a left join public.workspaces w on w.akun_id = a.id where a.id = ${id}`;
      if (!a) return { email: null };
      return { email: a.email, jenis: a.jenis, nama: a.nama, usaha: a.workspace ? await bacaUsaha(tx, a.workspace) : null };
    });
  });
}
