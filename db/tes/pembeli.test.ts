import { randomBytes, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { POST as daftarRute } from "@/app/api/akun/daftar/route";
import { GET as sayaAkun } from "@/app/api/akun/saya/route";
import { GET as ringkasanRute } from "@/app/api/b/[token]/route";
import { POST as minimumRute } from "@/app/api/b/[token]/minimum/route";
import { GET as tabelRute } from "@/app/api/b/[token]/tabel/route";
import { GET as chatGet } from "@/app/api/b/[token]/chat/route";
import { GET as kotakRute } from "@/app/api/kotak-masuk/route";
import { POST as catatRute } from "@/app/api/pesanan/route";
import { GET as sayaRute } from "@/app/api/saya/route";
import { POST as bukaRute } from "@/app/api/saya/pesanan/[id]/buka/route";
import { salinContoh } from "@/server/akun/contoh";
import { COOKIE_AKUN, nilaiCookieAkun } from "@/server/akun/sesi";
import { simpanPermintaan } from "@/server/data/permintaan-masuk";
import type { DataPesananSaya } from "@/server/pembeli/akun-pembeli";
import { cabut, terbitkan } from "@/server/pembeli/layanan";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: () => sql }));
let sql: postgres.Sql;
const akunUji: string[] = [];

beforeAll(() => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "");
  if (!["127.0.0.1", "[::1]", "localhost"].includes(url.hostname)) throw new Error("TEST_DATABASE_URL harus lokal");
  vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("VERCEL", "1");
  sql = postgres(url.href, { prepare: false, max: 6 });
});
afterAll(async () => {
  if (!sql) return;
  try {
    // Pulihkan bengkel contoh yang diambil alih sebelum akunnya dihapus (hapus akun berantai ke workspace).
    await sql`update workspaces set akun_id = null, demo = true where id = '20000000-0000-4000-8000-000000000002'`;
    for (const id of akunUji) await sql`delete from akun where id = ${id}`;
  } finally {
    await sql.end();
    vi.unstubAllEnvs();
  }
});

const cookieDari = (id: string) => `${COOKIE_AKUN}=${nilaiCookieAkun(id).nilai}`;
async function akun(jenis: "pembeli" | "umkm-contoh") {
  return sql.begin(async (tx) => {
    const [a] = await tx<{ id: string }[]>`insert into akun (email, sandi_hash, jenis)
      values (${randomUUID() + "@contoh.test"}, 'uji', ${jenis === "pembeli" ? "pembeli" : "umkm"}) returning id`;
    if (jenis === "umkm-contoh") await salinContoh(tx, a.id);
    akunUji.push(a.id);
    return { id: a.id, cookie: cookieDari(a.id) };
  });
}
function req(url: string, cookie: string | null, data?: unknown, ip = "198.51.100.7") {
  const headers = new Headers({ "x-vercel-forwarded-for": ip });
  if (cookie) headers.set("cookie", cookie);
  if (data !== undefined) headers.set("content-type", "application/json");
  if (data !== undefined) headers.set("Idempotency-Key", randomUUID());
  return new NextRequest("https://localhost/api/" + url, { method: data === undefined ? "GET" : "POST", headers, body: data === undefined ? undefined : JSON.stringify(data) });
}
const ctxToken = (token: string) => ({ params: Promise.resolve({ token }) });
const kode = async (r: Response) => ({ status: r.status, kode: ((await r.json()) as { kode?: string }).kode });

// Tautan pembeli aktif untuk pesanan contoh 500 tas milik akun UMKM baru.
async function tautan() {
  const umkm = await akun("umkm-contoh");
  const [p] = await sql<{ id: string; pesanan: string }[]>`select n.id, n.pesanan_id as pesanan from penawaran n
    join pesanan o on o.id = n.pesanan_id join workspaces w on w.id = o.workspace_id where w.akun_id = ${umkm.id} and o.kode = 'k-demo'`;
  const { token } = await terbitkan(sql, p.id, umkm.id);
  return { umkm, token, idPenawaran: p.id, idPesanan: p.pesanan };
}

it("akun pembeli tanpa workspace: /saya jenis pembeli, halaman UMKM ditolak KHUSUS_UMKM (D-26)", async () => {
  const r = await daftarRute(req("akun/daftar", null, { email: `PB-${randomUUID()}@contoh.test`, sandi: "rahasia1", jenis: "pembeli" }, "198.51.100.21"));
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: true, jenis: "pembeli", siap: true });
  const cookie = r.headers.get("set-cookie")!.split(";")[0];
  const [a] = await sql<{ id: string; ws: number }[]>`select a.id, (select count(*)::integer from workspaces w where w.akun_id = a.id) as ws
    from akun a where a.id = ${cookie.split("=")[1].split(".")[0]}`;
  akunUji.push(a.id);
  expect(a.ws).toBe(0);
  expect(await (await sayaAkun(req("akun/saya", cookie))).json()).toMatchObject({ jenis: "pembeli", usaha: null });
  expect(await kode(await kotakRute(req("kotak-masuk", cookie)))).toEqual({ status: 403, kode: "KHUSUS_UMKM" });
  expect(await (await sayaRute(req("saya", cookie))).json()).toEqual({ pesanan: [], permintaan: [] });
});

it("menjawab penawaran wajib akun pembeli dan mengikat pesanan ke satu akun; melihat tetap tanpa akun", async () => {
  const { umkm, token, idPesanan } = await tautan();
  const [a, b] = [await akun("pembeli"), await akun("pembeli")];
  const minimum = (cookie: string | null) => minimumRute(req(`b/${token}/minimum`, cookie, { minimum: 360, bertahap: true }), ctxToken(token));
  expect((await ringkasanRute(req(`b/${token}`, null), ctxToken(token))).status).toBe(200);
  expect(await kode(await minimum(null))).toEqual({ status: 401, kode: "MASUK_DIPERLUKAN" });
  expect(await kode(await minimum(umkm.cookie))).toEqual({ status: 403, kode: "KHUSUS_PEMBELI" });
  expect((await minimum(a.cookie)).status).toBe(200);
  expect(await kode(await minimum(b.cookie))).toEqual({ status: 403, kode: "TAUTAN_MILIK_AKUN_LAIN" });
  expect(await sql`select akun_pembeli_id from pesanan where id = ${idPesanan}`).toEqual([{ akun_pembeli_id: a.id }]);
  // Token palsu tetap 404 walau masuk sebagai pembeli.
  const palsu = randomBytes(32).toString("base64url");
  expect(await kode(await minimumRute(req(`b/${palsu}/minimum`, a.cookie, { minimum: 1, bertahap: true }), ctxToken(palsu)))).toEqual({ status: 404, kode: "TAUTAN_TIDAK_BERLAKU" });
});

it("Pesanan saya: Buka memberi token akun tanpa mematikan token UMKM; akun lain 404; dicabut → keduanya mati", async () => {
  const { umkm, token, idPesanan, idPenawaran } = await tautan();
  const [a, b] = [await akun("pembeli"), await akun("pembeli")];
  await minimumRute(req(`b/${token}/minimum`, a.cookie, { minimum: 360, bertahap: true }), ctxToken(token));
  const daftar = (await (await sayaRute(req("saya", a.cookie))).json()) as DataPesananSaya;
  expect(daftar.pesanan).toEqual([expect.objectContaining({ id: idPesanan, bengkel: "Konveksi Medan-A", jumlah: 500, status: "dibagikan", bisaDibuka: true, pesanBaru: 0 })]);
  expect(await (await sayaRute(req("saya", b.cookie))).json()).toEqual({ pesanan: [], permintaan: [] });

  const buka = (cookie: string) => bukaRute(req(`saya/pesanan/${idPesanan}/buka`, cookie, {}), { params: Promise.resolve({ id: idPesanan }) });
  const { token: tokenAkun } = (await (await buka(a.cookie)).json()) as { token: string };
  expect(tokenAkun).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect((await ringkasanRute(req(`b/${tokenAkun}`, a.cookie), ctxToken(tokenAkun))).status).toBe(200);
  expect((await ringkasanRute(req(`b/${token}`, null), ctxToken(token))).status).toBe(200);
  expect(await kode(await buka(b.cookie))).toEqual({ status: 404, kode: "TAUTAN_TIDAK_BERLAKU" });
  expect(await kode(await buka(umkm.cookie))).toEqual({ status: 403, kode: "KHUSUS_PEMBELI" });

  await cabut(sql, idPenawaran, umkm.id);
  for (const t of [token, tokenAkun]) expect((await ringkasanRute(req(`b/${t}`, null), ctxToken(t))).status).toBe(404);
  expect(await kode(await buka(a.cookie))).toEqual({ status: 404, kode: "TAUTAN_TIDAK_BERLAKU" });
});

it("bengkel contoh diambil alih saat email-nya mendaftar; permintaan pembeli masuk dan tetap terikat saat dicatat", async () => {
  const r = await daftarRute(req("akun/daftar", null, { email: "binjai@test.com", sandi: "rahasia1" }, "198.51.100.22"));
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: true, jenis: "umkm", siap: true });
  const umkm = r.headers.get("set-cookie")!.split(";")[0];
  const [w] = await sql<{ akun: string; demo: boolean }[]>`select akun_id as akun, demo from workspaces where id = '20000000-0000-4000-8000-000000000002'`;
  akunUji.push(w.akun);
  expect(w.demo).toBe(false);
  expect(await sql`select count(*)::integer as n from workspaces where akun_id = ${w.akun}`).toEqual([{ n: 1 }]);

  const pembeli = await akun("pembeli");
  const minta = { produk: "tas", jumlah: 400, hari: 3, label: "Panitia Binjai", kontak: "6281234567890", catatan: "", kota: "" } as const;
  const baris = await simpanPermintaan("konveksi-binjai-b", minta as never, pembeli.id);
  expect(baris).not.toBeNull();
  const saya = (await (await sayaRute(req("saya", pembeli.cookie))).json()) as DataPesananSaya;
  expect(saya.permintaan).toEqual([expect.objectContaining({ id: baris!.id, bengkel: "Konveksi Binjai-B", jumlah: 400 })]);

  const order = {
    labelPembeli: "Panitia Binjai", keluargaProduk: "tas", jumlahTotal: 400, prasyarat: "2026-12-01", aturanSerah: "bertahap",
    minimumWajib: null, prasyaratBisaDimajukan: true, idPermintaan: baris!.id,
    tenggat: [{ tanggal: "2026-12-04", batas: "setelah_produksi", jumlah: 400 }],
  };
  const c = await catatRute(req("pesanan", umkm, order));
  expect(c.status).toBe(200);
  const { idPesanan } = (await c.json()) as { idPesanan: string };
  expect(await sql`select akun_pembeli_id from pesanan where id = ${idPesanan}`).toEqual([{ akun_pembeli_id: pembeli.id }]);
  expect(await sql`select status, pesanan_id from permintaan_masuk where id = ${baris!.id}`).toEqual([{ status: "dicatat", pesanan_id: idPesanan }]);
  const lagi = (await (await sayaRute(req("saya", pembeli.cookie))).json()) as DataPesananSaya;
  expect(lagi.permintaan).toEqual([]);
  expect(lagi.pesanan).toEqual([expect.objectContaining({ id: idPesanan, bengkel: "Konveksi Binjai-B", bisaDibuka: false })]);
  // Email bengkel contoh tidak bisa dipakai akun pembeli (R05-07).
  expect((await daftarRute(req("akun/daftar", null, { email: "deli@test.com", sandi: "rahasia1", jenis: "pembeli" }, "198.51.100.23"))).status).toBe(422);
  // idPermintaan yang sudah dicatat tidak mengikat pesanan baru ke pembeli yang sama (R05-06).
  const ulang = await catatRute(req("pesanan", umkm, order));
  const { idPesanan: idUlang } = (await ulang.json()) as { idPesanan: string };
  expect(await sql`select akun_pembeli_id from pesanan where id = ${idUlang}`).toEqual([{ akun_pembeli_id: null }]);
  // Pendaftaran berikutnya dengan email lain tidak ikut mengambil alih.
  expect(await sql`select count(*)::integer as n from workspaces where id = '20000000-0000-4000-8000-000000000002' and akun_id = ${w.akun}`).toEqual([{ n: 1 }]);
});

it("R-05: tautan dicabut tidak bisa dipakai mengklaim; pesanan terikat tertutup bagi pembeli lain dan disamarkan bagi tamu", async () => {
  const { umkm, token, idPesanan, idPenawaran } = await tautan();
  const [a, b] = [await akun("pembeli"), await akun("pembeli")];
  await cabut(sql, idPenawaran, umkm.id);
  expect(await kode(await minimumRute(req(`b/${token}/minimum`, b.cookie, { minimum: 360, bertahap: true }), ctxToken(token)))).toEqual({ status: 404, kode: "TAUTAN_TIDAK_BERLAKU" });
  expect(await sql`select akun_pembeli_id from pesanan where id = ${idPesanan}`).toEqual([{ akun_pembeli_id: null }]);

  // Terbit ulang: klaim pertama oleh A; gagal validasi (422) tidak mengikat.
  const { token: baru } = await terbitkan(sql, idPenawaran, umkm.id);
  expect((await minimumRute(req(`b/${baru}/minimum`, b.cookie, { minimum: 999999, bertahap: true }), ctxToken(baru))).status).toBe(422);
  expect(await sql`select akun_pembeli_id from pesanan where id = ${idPesanan}`).toEqual([{ akun_pembeli_id: null }]);
  expect((await minimumRute(req(`b/${baru}/minimum`, a.cookie, { minimum: 360, bertahap: true }), ctxToken(baru))).status).toBe(200);

  const ringkas = async (cookie: string | null) => ringkasanRute(req(`b/${baru}`, cookie), ctxToken(baru));
  expect(await (await ringkas(a.cookie)).json()).toMatchObject({ minimumTercatat: 360 });
  expect(await (await ringkas(umkm.cookie)).json()).toMatchObject({ minimumTercatat: 360 });
  expect(await (await ringkas(null)).json()).toMatchObject({ minimumTercatat: null });
  expect(await kode(await ringkas(b.cookie))).toEqual({ status: 403, kode: "TAUTAN_MILIK_AKUN_LAIN" });
  const tabelB = await tabelRute(req(`b/${baru}/tabel`, b.cookie), ctxToken(baru));
  expect(await kode(tabelB)).toEqual({ status: 403, kode: "TAUTAN_MILIK_AKUN_LAIN" });
  expect(await kode(await tabelRute(req(`b/${baru}/tabel`, null), ctxToken(baru)))).toEqual({ status: 401, kode: "MASUK_DIPERLUKAN" });
  const chatB = await chatGet(new NextRequest(`https://localhost/api/b/${baru}/chat?tandai=1`, { headers: { cookie: b.cookie } }), ctxToken(baru));
  expect(await kode(chatB)).toEqual({ status: 403, kode: "TAUTAN_MILIK_AKUN_LAIN" });

  // Token akun: hanya pemilik; terbit ulang mematikannya (R05-04).
  const buka = await bukaRute(req(`saya/pesanan/${idPesanan}/buka`, a.cookie, {}), { params: Promise.resolve({ id: idPesanan }) });
  const { token: tokenAkun } = (await buka.json()) as { token: string };
  expect((await ringkasanRute(req(`b/${tokenAkun}`, null), ctxToken(tokenAkun))).status).toBe(404);
  expect((await ringkasanRute(req(`b/${tokenAkun}`, a.cookie), ctxToken(tokenAkun))).status).toBe(200);
  await terbitkan(sql, idPenawaran, umkm.id);
  expect((await ringkasanRute(req(`b/${tokenAkun}`, a.cookie), ctxToken(tokenAkun))).status).toBe(404);
});

it("R-05: klaim serentak oleh dua pembeli hanya dimenangkan satu akun", async () => {
  const { token, idPesanan } = await tautan();
  const pembeli = [await akun("pembeli"), await akun("pembeli"), await akun("pembeli")];
  const hasil = await Promise.all(pembeli.map((p) => minimumRute(req(`b/${token}/minimum`, p.cookie, { minimum: 360, bertahap: true }), ctxToken(token)).then((r) => r.status)));
  expect(hasil.filter((s) => s === 200)).toHaveLength(1);
  expect(hasil.filter((s) => s === 403)).toHaveLength(2);
  const [{ akun_pembeli_id }] = await sql<{ akun_pembeli_id: string }[]>`select akun_pembeli_id from pesanan where id = ${idPesanan}`;
  expect(pembeli[hasil.indexOf(200)].id).toBe(akun_pembeli_id);
  expect(await sql`select rowsecurity, has_table_privilege('anon', 'public.akun_bengkel', 'SELECT') as anon
    from pg_tables where schemaname = 'public' and tablename = 'akun_bengkel'`).toEqual([{ rowsecurity: true, anon: false }]);
});
