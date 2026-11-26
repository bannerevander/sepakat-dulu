import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/kotak-masuk/route";
import { kirimPermintaan } from "@/app/cari/aksi";
import { cari, inputUntuk } from "@/lib/cari/bengkel";
import { LajuDb, tandaLaju } from "@/server/cari/batas-laju";
import { COOKIE_KOTAK_MASUK, idPermintaanDemo } from "@/server/data/akses-kotak-masuk";
import type { ResponsKotakMasuk } from "@/server/data/kontrak-kotak-masuk";
import { WORKSPACE_DEMO } from "@/server/data/kotak-masuk";
import { bacaBengkel } from "@/server/data/pencarian-bengkel";
import { profil } from "@/server/data/profil-publik";
import { salinDemo } from "@/server/demo/salin";
import { COOKIE_SESI_DEMO } from "@/server/demo/sesi";

let sql: postgres.Sql;
let sesi: string;
const cookie = new Map<string, string>();
const tulisCookie = vi.fn((key: string, isi: string) => cookie.set(key, isi));

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: () => sql }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (key: string) => cookie.has(key) ? { value: cookie.get(key) } : undefined,
    set: tulisCookie,
  }),
}));

beforeAll(async () => {
  sql = postgres(process.env.TEST_DATABASE_URL!, { prepare: false, connect_timeout: 5 });
  ({ sesi } = await sql.begin(salinDemo));
});
afterEach(() => {
  cookie.clear();
  tulisCookie.mockClear();
  vi.unstubAllEnvs();
});
afterAll(async () => sql?.end());

const medan = "konveksi-medan-a";
const binjai = "konveksi-binjai-b";
const kebutuhan = { produk: "tas", kota: "", jumlah: 400, hari: 3 } as const;
const formulir = { ...kebutuhan, label: " Panitia uji ", kontak: "+62 812-3456-7890", catatan: "a".repeat(280) };

async function kotak(workspace = "demo", akses?: string) {
  const cookies = [`${COOKIE_SESI_DEMO}=${sesi}.${tandaLaju("sesi-demo", sesi)}`];
  if (akses) cookies.push(`${COOKIE_KOTAK_MASUK}=${akses}`);
  const headers = { cookie: cookies.join("; ") };
  const r = await GET(new NextRequest(`http://localhost/api/kotak-masuk?workspace=${workspace}`, { headers }));
  expect(r.headers.get("cache-control")).toBe("private, no-store");
  return { status: r.status, isi: await r.json() as ResponsKotakMasuk };
}

it("membaca pesanan yang disalin dari seed tanpa cookie permintaan", async () => {
  vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
  const hasil = await kotak();
  expect(hasil.status).toBe(200);
  expect(hasil.isi).toMatchObject({
    ok: true,
    hasil: {
      pesanan: ["k-demo", "sma-cendana", "desa-sunggal", "toko-pelita"].map((kode) => ({ kode })),
      permintaan: [],
    },
  });
});

describe("Pencarian dari PostgreSQL", () => {
  it("menerapkan alokasi demo dan templat pada mesin, serta hanya mengembalikan profil publik", async () => {
    const bengkel = await bacaBengkel(kebutuhan);
    const a = bengkel.find((b) => b.slug === medan)!;
    expect(inputUntuk(a, kebutuhan)).toMatchObject({
      bebas: [expect.any(Array), [120, 140, 140, 120, 160, 140, 140, 140, 140, 140], expect.any(Array)],
      delta: { jahit: 40 },
      kelipatanBatch: 20,
      aturanSerah: "bertahap",
    });
    const hasil = cari(kebutuhan, bengkel);
    expect(hasil.sanggup.map((b) => b.slug)).toEqual([binjai]);
    expect(hasil.penyesuaian.map((b) => b.slug)).toEqual([medan]);
    expect(hasil.penyesuaian[0]).toStrictEqual(await profil(medan));
    expect(Object.keys(hasil.penyesuaian[0]).sort()).toEqual([
      "deskripsi", "ditepati", "kota", "minimum", "nama", "produk", "sektor", "slug",
    ]);
    expect((await profil(medan))?.ditepati).toEqual([11, 12]);
    expect((await profil("sablon-deli-jaya"))?.ditepati).toBeNull();
  });

  it("membedakan kapasitas nol, perkiraan, dan baris kosong serta memakai saldo lembur", async () => {
    const [{ id: jahit }] = await sql<{ id: string }[]>`
      select id from public.tahap where workspace_id = ${WORKSPACE_DEMO} and kunci = 'jahit'
    `;
    const [{ disahkan_pada: disahkan }] = await sql<{ disahkan_pada: Date }[]>`
      select disahkan_pada from public.kapasitas_harian where tahap_id = ${jahit} and tanggal = '2026-12-01'
    `;
    let idLembur: string | undefined;
    try {
      const [lembur] = await sql<{ id: string }[]>`
        insert into public.pengecualian_lembur (
          workspace_id, kesepakatan_id, tahap_id, tanggal, jam, biaya, atestasi_persetujuan_pekerja,
          atestasi_upah, jumlah_pekerja_setuju, disetujui_pada
        )
        select k.workspace_id, k.id, ${jahit}, '2026-12-02', 2, 10000, true, true, 1, now()
        from public.kesepakatan k join public.pesanan p on p.id = k.pesanan_id
        where p.workspace_id = ${WORKSPACE_DEMO} and p.kode = 'sma-cendana' and k.status = 'aktif'
        returning id
      `;
      idLembur = lembur.id;
      await sql`
        update public.kapasitas_harian set disahkan_pada = null
        where tahap_id = ${jahit} and tanggal = '2026-12-01'
      `;
      await sql`delete from public.kapasitas_harian where tahap_id = ${jahit} and tanggal = '2026-12-03'`;
      await sql`
        update public.kapasitas_harian set kapasitas_normal = 0
        where tahap_id = ${jahit} and tanggal = '2026-11-30'
      `;
      const bengkel = await bacaBengkel(kebutuhan);
      const a = bengkel.find((b) => b.slug === medan)!;
      expect(a.bebas[1].slice(0, 4)).toEqual([0, null, 140, null]);
      expect(a.jenisHari?.slice(0, 4)).toEqual(["kerja", "tidak_diketahui", "kerja", "tidak_diketahui"]);
      expect(a.lembur[0].sisaJamHari[2]).toBe(0);
      expect(a.lembur[0].sisaJamMinggu).toEqual([8, 8, 8, 8, 8, 10, 10, 10, 10, 10]);
      expect(cari(kebutuhan, bengkel).penyesuaian).toEqual([]);
    } finally {
      if (idLembur) await sql`delete from public.pengecualian_lembur where id = ${idLembur}`;
      await sql`
        update public.kapasitas_harian
        set disahkan_pada = ${disahkan}, kapasitas_normal = case when tanggal = '2026-11-30' then 120 else kapasitas_normal end
        where tahap_id = ${jahit} and tanggal in ('2026-11-30', '2026-12-01')
      `;
      await sql`
        insert into public.kapasitas_harian (
          workspace_id, tahap_id, tanggal, jenis_hari, kapasitas_normal, sumber, disahkan_pada
        ) values (${WORKSPACE_DEMO}, ${jahit}, '2026-12-03', 'kerja', 120, 'impor', ${disahkan})
        on conflict do nothing
      `;
    }
  });
});

describe("Batas laju PostgreSQL", () => {
  it("atomic untuk kuota serentak dan variasi, dengan HMAC, RLS dan pembersihan kedaluwarsa", async () => {
    vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
    const a = new LajuDb();
    const b = new LajuDb();
    const kunci = "uji/192.0.2.1";
    const hasil = await Promise.all(
      Array.from({ length: 30 }, (_, i) => (i % 2 ? a : b).ambil(kunci, 20, 60_000)),
    );
    expect(hasil.filter(Boolean)).toHaveLength(20);
    expect(await a.ambil("kontak/6281234567890", 1, 60_000, 100)).toBe(true);
    expect(await b.ambil("kontak/6281234567890", 1, 60_000, 100)).toBe(true);
    expect(await b.ambil("kontak/6281234567890", 1, 60_000, 101)).toBe(false);
    expect(await sql`select kunci from public.batas_laju where kunci in (
      ${tandaLaju("kuota", kunci)}, ${tandaLaju("kuota", "kontak/6281234567890")}
    ) order by kunci`).toEqual([
      { kunci: tandaLaju("kuota", kunci) },
      { kunci: tandaLaju("kuota", "kontak/6281234567890") },
    ].sort((x, y) => x.kunci.localeCompare(y.kunci)));
    await sql`update public.batas_laju set slot = '[{"sampai":1}]', kedaluwarsa_pada = '-infinity'
      where kunci = ${tandaLaju("kuota", kunci)}`;
    expect(await a.ambil("pembersih", 1, 60_000)).toBe(true);
    expect(await sql`select kunci from public.batas_laju where kunci = ${tandaLaju("kuota", kunci)}`).toHaveLength(0);
    expect(await b.ambil(kunci, 20, 60_000)).toBe(true);
    expect(await sql`
      select rowsecurity,
        has_table_privilege('anon', 'public.batas_laju', 'SELECT, INSERT, UPDATE, DELETE') as anon,
        has_table_privilege('authenticated', 'public.batas_laju', 'SELECT, INSERT, UPDATE, DELETE') as authenticated
      from pg_tables where schemaname = 'public' and tablename = 'batas_laju'
    `).toEqual([{ rowsecurity: true, anon: false, authenticated: false }]);
  });
});

describe("Permintaan dan Kotak Masuk demo", () => {
  it("menyimpan isian sah, lalu menampilkan permintaan baru hanya untuk pemegang cookie yang sah", async () => {
    vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
    expect(await kirimPermintaan(medan, { ...formulir, situs: "bot" })).toEqual({ ok: true });
    expect(await kirimPermintaan(medan, { ...formulir, catatan: "x".repeat(281) })).toEqual({
      ok: false, galat: ["CATATAN"],
    });
    expect(await kirimPermintaan(medan, formulir)).toEqual({ ok: true });

    const token = cookie.get(COOKIE_KOTAK_MASUK)!;
    expect(tulisCookie).toHaveBeenCalledOnce();
    expect(tulisCookie).toHaveBeenCalledWith(COOKIE_KOTAK_MASUK, token, {
      httpOnly: true, secure: true, sameSite: "lax", path: "/", expires: expect.any(Date),
    });
    expect(idPermintaanDemo(token, Date.now() + 86_400_000)).toEqual([]);
    expect(await sql`
      select kontak_whatsapp, label_pembeli, status
      from public.permintaan_masuk where workspace_id = ${WORKSPACE_DEMO}
    `).toEqual([{ kontak_whatsapp: "6281234567890", label_pembeli: "Panitia uji", status: "baru" }]);

    const tanpaCookie = await kotak();
    expect(tanpaCookie.status).toBe(200);
    expect(tanpaCookie.isi).toMatchObject({ ok: true, hasil: { permintaan: [] } });
    expect(await kotak("demo", token + "x")).toEqual(tanpaCookie);
    const denganCookie = await kotak("demo", token);
    expect(denganCookie.status).toBe(200);
    expect(denganCookie.isi).toMatchObject({
      ok: true,
      hasil: {
        pesanan: [expect.objectContaining({ kode: "k-demo" }), expect.any(Object), expect.any(Object), expect.any(Object)],
        permintaan: [{
          id: idPermintaanDemo(token)[0], label: "Panitia uji", produk: "tas", jumlah: 400,
          tanggalWajib: "2026-12-03", catatan: "a".repeat(280),
        }],
      },
    });
    expect(JSON.stringify(denganCookie)).not.toContain("6281234567890");
    expect((await kotak(medan, token)).status).toBe(403);
    expect((await kotak("demo&workspace=demo", token)).status).toBe(403);

    const id = idPermintaanDemo(token)[0];
    await sql`update public.permintaan_masuk set status = 'ditolak' where id = ${id}`;
    expect(await kotak("demo", token)).toEqual(tanpaCookie);
    await sql`delete from public.permintaan_masuk where id = ${id}`;
  });

  it("menolak profil yang dimatikan dan workspace demo milik sesi lain atau non-demo", async () => {
    vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
    try {
      await sql`update public.profil_publik set tampil = false where slug = ${medan}`;
      expect(await profil(medan)).toBeNull();
      expect((await bacaBengkel(kebutuhan)).map((b) => b.slug)).toEqual([binjai]);
      expect(await kirimPermintaan(medan, formulir)).toEqual({ ok: false, galat: ["PRODUK"] });
      await sql`update public.workspaces set sesi_demo_id = gen_random_uuid() where id = ${WORKSPACE_DEMO}`;
      expect((await kotak()).status).toBe(200);
      await sql`update public.workspaces set sesi_demo_id = null, demo = false where id = ${WORKSPACE_DEMO}`;
      expect((await kotak()).status).toBe(200);
    } finally {
      await sql`update public.workspaces set sesi_demo_id = null, demo = true where id = ${WORKSPACE_DEMO}`;
      await sql`update public.profil_publik set tampil = true where slug = ${medan}`;
    }
  });
});
