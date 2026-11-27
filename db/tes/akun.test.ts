import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { POST as daftar } from "@/app/api/akun/daftar/route";
import { POST as masuk } from "@/app/api/akun/masuk/route";
import { POST as keluar } from "@/app/api/akun/keluar/route";
import { GET as saya } from "@/app/api/akun/saya/route";
import { GET as kotak } from "@/app/api/kotak-masuk/route";
import { COOKIE_AKUN } from "@/server/akun/sesi";
import { tandaLaju } from "@/server/cari/batas-laju";
import { HARI_DEMO } from "@/server/demo/konstanta";
import type { DataKotakMasuk } from "@/server/data/kontrak-kotak-masuk";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: () => sql }));
let sql: postgres.Sql;
beforeAll(() => {
  vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("VERCEL", "1");
  sql = postgres(process.env.TEST_DATABASE_URL!, { prepare: false });
});
afterAll(async () => {
  await sql.end();
  vi.unstubAllEnvs();
});

const sandi = "織".repeat(128);
function post(rute: string, email: string, ip: string, headers?: Record<string, string>, kataSandi = sandi) {
  return new NextRequest("https://localhost/api/akun/" + rute, {
    method: "POST", headers: { "content-type": "application/json", "x-vercel-forwarded-for": ip, ...headers },
    body: JSON.stringify({ email, sandi: kataSandi }),
  });
}

it("daftar serentak menormalkan email dan hanya membuat satu akun beserta satu workspace kosong (D-18)", async () => {
  const ip = "192.0.2.31";
  const awal = await sql`select id from workspaces`;
  const hasil = await Promise.all(["  TENUN@EXAMPLE.TEST ", "tenun@example.test"].map(email => daftar(post("daftar", email, ip))));
  expect(hasil.map(r => r.status).sort()).toEqual([200, 409]);
  expect(await hasil.find(r => r.status === 409)!.json()).toEqual({ kode: "EMAIL_TERPAKAI" });
  const [akun] = await sql`select id, email from akun where email = 'tenun@example.test'`;
  expect(akun.email).toBe("tenun@example.test");
  expect(await sql`
    select w.akun_id, w.demo, w.hari_tetap, s.kode as template
    from workspaces w join template_sektor s on s.id = w.template_id
    where w.id not in ${sql(awal.map(w => w.id))}
  `).toEqual([{ akun_id: akun.id, demo: false, hari_tetap: null, template: "konveksi-v1" }]);

  const login = await masuk(post("masuk", " TENUN@example.test ", ip));
  expect(login.status).toBe(200);
  const setCookie = login.headers.get("set-cookie")!;
  expect(setCookie.startsWith(COOKIE_AKUN + "=")).toBe(true);
  for (const atribut of ["HttpOnly", "Secure", "SameSite=lax", "Path=/"]) expect(setCookie).toContain(atribut);
  expect(setCookie.toLowerCase()).not.toContain("domain=");
  const cookie = setCookie.split(";")[0];
  const req = new NextRequest("https://localhost/api/akun/saya", { headers: { cookie } });
  expect(await (await saya(req)).json()).toMatchObject({
    email: akun.email,
    usaha: { nama: "Usaha saya", sektor: "konveksi", contoh: false },
  });
  const km = await kotak(new NextRequest("https://localhost/api/kotak-masuk", { headers: { cookie } }));
  expect(km.status).toBe(200);
  expect(await km.json()).toEqual({ pesanan: [], permintaan: [] });
});

it("daftar email di akun_contoh menyalin K-DEMO dengan hari_tetap 2026-11-27 dan isi Kotak Masuk contoh (D-18)", async () => {
  const email = "juri-contoh@example.test", ip = "192.0.2.38";
  await sql`insert into public.akun_contoh (email) values (${email})`;
  const res = await daftar(post("daftar", "  JURI-CONTOH@example.test ", ip, {}, "sandi6"));
  expect(res.status).toBe(200);
  const cookie = res.headers.get("set-cookie")!.split(";")[0];

  const [ws] = await sql`
    select w.demo, w.hari_tetap::text as hari_tetap
    from public.workspaces w join public.akun a on a.id = w.akun_id
    where a.email = ${email}
  `;
  expect(ws).toEqual({ demo: false, hari_tetap: HARI_DEMO });

  const info = await (await saya(new NextRequest("https://localhost/api/akun/saya", { headers: { cookie } }))).json();
  expect(info).toMatchObject({
    email,
    usaha: { nama: "Konveksi Medan-A", hariIni: HARI_DEMO, contoh: true },
  });

  const km = await kotak(new NextRequest("https://localhost/api/kotak-masuk", { headers: { cookie } }));
  expect(km.status).toBe(200);
  const isi = await km.json() as DataKotakMasuk;
  expect(isi.pesanan.map((p) => p.kode)).toEqual(["k-demo", "sma-cendana", "desa-sunggal", "toko-pelita"]);
  expect(isi.permintaan).toEqual([]);
});

it("D-19: kata sandi 5 karakter ditolak 422, 6 karakter diterima saat daftar dan masuk", async () => {
  const email = "sandi6@example.test", ip = "192.0.2.39";
  for (const [nama, aksi] of [["daftar", daftar], ["masuk", masuk]] as const) {
    const pendek = await aksi(post(nama, email, ip, {}, "12345"));
    expect(pendek.status).toBe(422);
    expect(await pendek.json()).toEqual({ kode: "INPUT_TIDAK_VALID" });
  }
  expect(await sql`select 1 from batas_laju where kunci = ${tandaLaju("kuota", "akun/" + ip)}`).toHaveLength(0);
  expect((await daftar(post("daftar", email, ip, {}, "123456"))).status).toBe(200);
  expect((await masuk(post("masuk", email, ip, {}, "123456"))).status).toBe(200);
});

it("menerima 128 karakter unicode saat daftar dan masuk, serta menolak karakter ke-129", async () => {
  const email = "unicode@example.test", ip = "192.0.2.36";
  const sandiPenuh = "織".repeat(128);
  for (const [nama, aksi] of [["daftar", daftar], ["masuk", masuk]] as const) {
    expect((await aksi(post(nama, email, ip, {}, sandiPenuh + "a"))).status).toBe(422);
    expect((await aksi(post(nama, email, ip, {}, sandiPenuh))).status).toBe(200);
  }
});

it("menerima email 254 karakter dan menolak 255 sebelum mengambil kuota atau menulis akun", async () => {
  const ip = "192.0.2.32";
  const email = "a".repeat(64) + "@" + ["a".repeat(63), "b".repeat(63), "c".repeat(61)].join(".");
  expect(email.length).toBe(254);
  for (const [nama, aksi] of [["daftar", daftar], ["masuk", masuk]] as const) {
    const r = await aksi(post(nama, email + "d", ip));
    expect(r.status).toBe(422);
    expect(await r.json()).toEqual({ kode: "INPUT_TIDAK_VALID" });
  }
  expect(await sql`select 1 from batas_laju where kunci = ${tandaLaju("kuota", "akun/" + ip)}`).toHaveLength(0);
  expect((await daftar(post("daftar", email, ip))).status).toBe(200);
});

it("menyamakan kegagalan login dan membagi dua puluh slot per menit antara masuk dan daftar", async () => {
  const ip = "192.0.2.33", email = "kuota@example.test";
  expect((await daftar(post("daftar", email, ip))).status).toBe(200);
  const salah = await masuk(post("masuk", email, ip, {}, "salah-sandi"));
  const asing = await masuk(post("masuk", "asing@example.test", ip));
  expect([salah.status, asing.status]).toEqual([401, 401]);
  expect(await salah.json()).toEqual({ kode: "MASUK_GAGAL" });
  expect(await asing.json()).toEqual({ kode: "MASUK_GAGAL" });
  expect([...salah.headers]).toEqual([...asing.headers]);
  const [mulai] = await sql`select floor(extract(epoch from clock_timestamp()) * 1000)::float8 as ms`;
  for (let i = 3; i < 20; i++) expect((await daftar(post("daftar", email, ip))).status).toBe(409);
  for (const [nama, aksi] of [["masuk", masuk], ["daftar", daftar]] as const) {
    const r = await aksi(post(nama, email, ip));
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ kode: "TERLALU_SERING" });
  }
  const [kuota] = await sql`select jsonb_array_length(slot) as jumlah,
    (extract(epoch from kedaluwarsa_pada) * 1000)::float8 as sampai,
    (extract(epoch from clock_timestamp()) * 1000)::float8 as kini from batas_laju
    where kunci = ${tandaLaju("kuota", "akun/" + ip)}`;
  expect(kuota.jumlah).toBe(20);
  expect(kuota.sampai).toBeGreaterThanOrEqual(mulai.ms + 60_000);
  expect(kuota.sampai).toBeLessThanOrEqual(kuota.kini + 60_000);
  expect((await masuk(post("masuk", email, "192.0.2.34"))).status).toBe(200);
});

it.each([["daftar", daftar], ["masuk", masuk], ["keluar", keluar]] as const)(
  "menolak kedua sinyal CSRF secara terpisah pada %s", async (nama, aksi) => {
    for (const [header, nilai] of [["origin", "https://lain.test"], ["sec-fetch-site", "cross-site"]]) {
      const r = await aksi(post(nama, "csrf@example.test", "192.0.2.35", { [header]: nilai }));
      expect(r.status).toBe(403);
      expect(await r.json()).toEqual({ kode: "AKSES_DITOLAK" });
      expect(r.headers.has("set-cookie")).toBe(false);
    }
  },
);

it("RLS akun dan akun_contoh aktif, hak ketiga peran dicabut, dan akun hanya memiliki workspace nyata", async () => {
  for (const tabel of ["public.akun", "public.akun_contoh"]) {
    expect(await sql`select relrowsecurity from pg_class where oid = ${tabel}::regclass`).toEqual([{ relrowsecurity: true }]);
    expect(await sql`select rol, hak from unnest(array['anon','authenticated','service_role']) as rol
      cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) as hak
      where has_table_privilege(rol, ${tabel}, hak)`).toHaveLength(0);
  }
  const [akun] = await sql`insert into akun(email,sandi_hash) values('aturan@example.test','fixture') returning id`;
  await expect(sql`insert into workspaces(nama,template_id,versi_template,akun_id,demo)
    select 'Uji aturan',template_id,versi_template,${akun.id},true from workspaces limit 1`)
    .rejects.toMatchObject({ code: "23514", constraint_name: "workspaces_akun_bukan_demo" });
});
