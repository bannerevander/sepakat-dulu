import { randomBytes, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { GET as chatPembeliGet, POST as chatPembeliPost } from "../../apps/web/app/api/b/[token]/chat/route";
import { GET as chatPemasokGet, POST as chatPemasokPost } from "../../apps/web/app/api/penawaran/[id]/chat/route";
import { salinContoh } from "../../apps/web/server/akun/contoh";
import { COOKIE_AKUN, nilaiCookieAkun } from "../../apps/web/server/akun/sesi";
import { bacaKotakMasuk } from "../../apps/web/server/data/kotak-masuk";
import { cabut, terbitkan } from "../../apps/web/server/pembeli/layanan";
import { akunPembeli } from "./pembeli-uji";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: () => sql }));
let sql: postgres.Sql;
const akunUji: string[] = [];

beforeAll(async () => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "");
  if (!["127.0.0.1", "[::1]", "localhost"].includes(url.hostname)) throw new Error("TEST_DATABASE_URL harus lokal");
  vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
  sql = postgres(url.href, { prepare: false, max: 6 });
  cookiePembeli = (await akunPembeli(sql)).cookie;
});
let cookiePembeli = "";

afterAll(async () => {
  if (!sql) return;
  try {
    for (const id of akunUji) await sql`delete from akun where id = ${id}`;
  } finally {
    await sql.end();
    vi.unstubAllEnvs();
  }
});

// Akun percobaan (salinan K-DEMO, hari 27 Nov) + tautan pembeli aktif untuk pesanan 500 tas.
async function siapkan() {
  const akun = await sql.begin(async (tx) => {
    const [a] = await tx<{ id: string }[]>`insert into akun (email, sandi_hash) values (${randomUUID() + "@contoh.test"}, 'uji') returning id`;
    await salinContoh(tx, a.id);
    return a.id;
  });
  akunUji.push(akun);
  const [p] = await sql<{ id: string; ws: string }[]>`
    select n.id, n.workspace_id as ws from penawaran n join pesanan o on o.id = n.pesanan_id
    join workspaces w on w.id = o.workspace_id where w.akun_id = ${akun} and o.kode = 'k-demo'`;
  const { token } = await terbitkan(sql, p.id, akun);
  return { akun, ws: p.ws, id: p.id, token, cookie: `${COOKIE_AKUN}=${nilaiCookieAkun(akun).nilai}` };
}

const ctxToken = (token: string) => ({ params: Promise.resolve({ token }) });
const ctxId = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (isi: unknown) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(isi) });
async function hasil(r: Response) {
  return { status: r.status, isi: (await r.json()) as { pesan?: { dari: string; isi: string }[]; belumDibaca?: number; kode?: string } };
}
const pembeliGet = (token: string, tandai = false) =>
  chatPembeliGet(new NextRequest(`https://localhost/api/b/${token}/chat${tandai ? "?tandai=1" : ""}`, { headers: { cookie: cookiePembeli } }), ctxToken(token)).then(hasil);
// D-26: mengirim chat wajib akun pembeli (satu akun pembeli untuk semua penawaran di berkas ini).
const pembeliKirim = (token: string, isi: unknown) =>
  chatPembeliPost(new NextRequest(`https://localhost/api/b/${token}/chat`, { ...json(isi), headers: { "content-type": "application/json", cookie: cookiePembeli } }), ctxToken(token)).then(hasil);
const pemasokGet = (id: string, cookie: string | null, tandai = false) =>
  chatPemasokGet(new NextRequest(`https://localhost/api/penawaran/${id}/chat${tandai ? "?tandai=1" : ""}`, { headers: cookie ? { cookie } : {} }), ctxId(id)).then(hasil);
const pemasokKirim = (id: string, cookie: string | null, isi: unknown) =>
  chatPemasokPost(new NextRequest(`https://localhost/api/penawaran/${id}/chat`, { ...json(isi), headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) } }), ctxId(id)).then(hasil);
const pesanBaruKotak = async (ws: string, id: string) =>
  (await sql.begin((tx) => bacaKotakMasuk(tx, ws))).pesanan.find((p) => p.idPenawaran === id)?.pesanBaru;

it("pembeli ↔ UMKM: pesan terkirim dua arah, penanda belum dibaca di kedua sisi dan di Kotak Masuk (D-22)", async () => {
  const f = await siapkan();
  expect((await pembeliGet(f.token)).isi).toEqual({ pesan: [], belumDibaca: 0 });

  const kirim = await pembeliKirim(f.token, { isi: "  Bisa warna biru?  " });
  expect(kirim.status).toBe(200);
  expect(kirim.isi.pesan).toMatchObject([{ dari: "pembeli", isi: "Bisa warna biru?" }]);
  expect(kirim.isi.belumDibaca).toBe(0);

  expect((await pemasokGet(f.id, f.cookie)).isi.belumDibaca).toBe(1);
  expect(await pesanBaruKotak(f.ws, f.id)).toBe(1);
  expect((await pemasokGet(f.id, f.cookie, true)).isi.belumDibaca).toBe(0);
  expect(await pesanBaruKotak(f.ws, f.id)).toBe(0);

  expect((await pemasokKirim(f.id, f.cookie, { isi: "Bisa, <b>tanpa</b> biaya tambahan." })).status).toBe(200);
  const sisiPembeli = await pembeliGet(f.token);
  expect(sisiPembeli.isi.belumDibaca).toBe(1);
  expect(sisiPembeli.isi.pesan?.map((p) => [p.dari, p.isi])).toEqual([
    ["pembeli", "Bisa warna biru?"],
    ["pemasok", "Bisa, <b>tanpa</b> biaya tambahan."],
  ]);
  expect((await pembeliGet(f.token, true)).isi.belumDibaca).toBe(0);
  expect(await pesanBaruKotak(f.ws, f.id)).toBe(0);
});

it("isolasi dan validasi: akun lain 403, tanpa akun 401, token salah/dicabut 404, isi kosong/terlalu panjang 422", async () => {
  const f = await siapkan();
  const lain = await siapkan();
  expect((await pemasokGet(f.id, lain.cookie)).status).toBe(403);
  expect((await pemasokKirim(f.id, lain.cookie, { isi: "menyusup" })).status).toBe(403);
  expect((await pemasokGet(f.id, null)).status).toBe(401);
  expect((await pembeliGet(randomBytes(32).toString("base64url"))).status).toBe(404);
  expect((await pembeliGet(lain.token)).isi.pesan).toEqual([]);

  for (const salah of [{ isi: "   " }, { isi: "x".repeat(1001) }, { isi: 5 }, { isi: "ok", lain: 1 }]) {
    expect((await pembeliKirim(f.token, salah)).status).toBe(422);
  }
  expect((await pembeliKirim(f.token, { isi: "x".repeat(1000) })).status).toBe(200);

  await cabut(sql, f.id, f.akun);
  expect((await pembeliGet(f.token)).status).toBe(404);
  expect((await pembeliKirim(f.token, { isi: "masih bisa?" })).status).toBe(404);
  // UMKM tetap bisa membaca riwayat walau tautan dicabut.
  expect((await pemasokGet(f.id, f.cookie)).isi.pesan).toHaveLength(1);
});

it("batas laju pembeli: 20 pesan per 10 menit per tautan", async () => {
  const f = await siapkan();
  for (let i = 0; i < 20; i++) expect((await pembeliKirim(f.token, { isi: `pesan ${i}` })).status).toBe(200);
  const lewat = await pembeliKirim(f.token, { isi: "ke-21" });
  expect(lewat.status).toBe(429);
  expect(lewat.isi.kode).toBe("TERLALU_SERING");
});

it("R-04: penawaran kedaluwarsa menutup chat pembeli; UMKM tetap bisa membaca", async () => {
  const f = await siapkan();
  expect((await pembeliKirim(f.token, { isi: "masih ada?" })).status).toBe(200);
  await sql`update penawaran set berlaku_sampai = now() - interval '1 minute' where id = ${f.id}`;
  expect((await pembeliGet(f.token)).status).toBe(404);
  expect((await pembeliKirim(f.token, { isi: "halo?" })).status).toBe(404);
  expect((await pemasokGet(f.id, f.cookie, true)).isi).toMatchObject({ belumDibaca: 0, pesan: [{ isi: "masih ada?" }] });
});

it("R-04: kiriman UMKM serentak tidak menghabiskan pool koneksi", async () => {
  const f = await siapkan();
  const hasilSemua = await Promise.all(Array.from({ length: 10 }, (_, i) => pemasokKirim(f.id, f.cookie, { isi: `serentak ${i}` })));
  expect(hasilSemua.map((h) => h.status)).toEqual(Array(10).fill(200));
});

it("R-04: NUL ditolak 422, draf 409, penuh 409, tandai lintas situs diabaikan", async () => {
  const f = await siapkan();
  expect((await pembeliKirim(f.token, { isi: "halo\u0000dunia" })).status).toBe(422);
  expect((await pembeliKirim(f.token, { isi: "baris\nbaru" })).status).toBe(200);

  const lintas = await chatPemasokGet(
    new NextRequest(`https://localhost/api/penawaran/${f.id}/chat?tandai=1`, { headers: { cookie: f.cookie, "sec-fetch-site": "cross-site" } }),
    ctxId(f.id),
  ).then(hasil);
  expect(lintas.isi.belumDibaca).toBe(1);
  expect((await pemasokGet(f.id, f.cookie, true)).isi.belumDibaca).toBe(0);

  await sql`insert into pesan_chat (workspace_id, penawaran_id, pengirim, isi)
    select ${f.ws}, ${f.id}, 'pemasok', 'isi ' || g from generate_series(1, 199) g`;
  const penuh = await pembeliKirim(f.token, { isi: "ke-201" });
  expect(penuh).toMatchObject({ status: 409, isi: { kode: "CHAT_PENUH" } });
  expect((await pembeliGet(f.token)).isi.pesan).toHaveLength(200);

  const d = await siapkan();
  await sql`update penawaran set status = 'draf' where id = ${d.id}`;
  expect((await pemasokKirim(d.id, d.cookie, { isi: "belum dibagikan" })).isi.kode).toBe("PENAWARAN_TIDAK_AKTIF");
});
