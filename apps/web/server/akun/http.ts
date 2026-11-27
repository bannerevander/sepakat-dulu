import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/server/db";
import { identitasIp, LajuDb } from "@/server/cari/batas-laju";
import { WORKSPACE_DEMO } from "@/server/demo/konstanta";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";
import { jalankan, masukan } from "@/server/pembeli/http";
import { cocokSandi, hashSandi, HASH_TIRUAN } from "./sandi";
import { bacaAkun, COOKIE_AKUN, nilaiCookieAkun } from "./sesi";

const laju = new LajuDb();
const skema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  sandi: z.string().min(8).max(128),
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

// Workspace nyata kosong: struktur tahap saja. Kapasitas, Δ, dan lembur belum sah sampai pemilik mengisinya.
async function buatWorkspace(tx: Tx, akun: string) {
  const [w] = await tx<{ id: string }[]>`
    insert into public.workspaces (nama, zona_waktu, mata_uang, profil_yurisdiksi_kode, pola_hari_kerja, template_id, versi_template, akun_id)
    select 'Usaha saya', zona_waktu, mata_uang, profil_yurisdiksi_kode, pola_hari_kerja, template_id, versi_template, ${akun}
    from public.workspaces where id = ${WORKSPACE_DEMO} and demo returning id`;
  if (!w) throw new Galat("LAYANAN_TIDAK_TERSEDIA", 503);
  await tx`insert into public.tahap (workspace_id, kunci, nama, urutan, satuan, lag_hari)
    select ${w.id}, kunci, nama, urutan, satuan, lag_hari from public.tahap where workspace_id = ${WORKSPACE_DEMO}`;
  const tahap = tx`join public.tahap asal on asal.id = d.tahap_id join public.tahap t on t.workspace_id = ${w.id} and t.kunci = asal.kunci`;
  await tx`insert into public.pengaturan_gangguan (workspace_id, tahap_id, delta, gamma, sumber)
    select ${w.id}, t.id, 0, 1, 'manual' from public.pengaturan_gangguan d ${tahap} where d.workspace_id = ${WORKSPACE_DEMO}`;
  await tx`insert into public.kebijakan_lembur (workspace_id, tahap_id, jam_per_hari, jam_per_minggu, unit_per_jam, tarif_jam_pertama, tarif_jam_berikutnya, aktif)
    select ${w.id}, t.id, d.jam_per_hari, d.jam_per_minggu, d.unit_per_jam, d.tarif_jam_pertama, d.tarif_jam_berikutnya, false
    from public.kebijakan_lembur d ${tahap} where d.workspace_id = ${WORKSPACE_DEMO}`;
}

export function daftar(req: NextRequest) {
  return jalankan(req, async () => {
    const { email, sandi } = skema.parse(await masukan(req));
    await ambilLaju(req);
    const hash = await hashSandi(sandi);
    const id = await db().begin(async (tx) => {
      const [a] = await tx<{ id: string }[]>`insert into public.akun (email, sandi_hash) values (${email}, ${hash})
        on conflict (email) do nothing returning id`;
      if (!a) throw new Galat("EMAIL_TERPAKAI", 409);
      await buatWorkspace(tx, a.id);
      return a.id;
    });
    return masukkan(id);
  });
}

export function masuk(req: NextRequest) {
  return jalankan(req, async () => {
    const { email, sandi } = skema.parse(await masukan(req));
    await ambilLaju(req);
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
    const [a] = await db()<{ email: string }[]>`select email from public.akun where id = ${id}`;
    return { email: a?.email ?? null };
  });
}
