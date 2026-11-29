import { randomBytes, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as kotakHttp } from "@/app/api/kotak-masuk/route";
import { GET as bacaProfilHttp, PUT as simpanProfilHttp } from "@/app/api/profil-publik/route";
import { kirimPermintaan } from "@/app/cari/aksi";
import { cari, inputUntuk } from "@/lib/cari/bengkel";
import { hariCari } from "@/lib/cari/umum";
import { salinContoh } from "@/server/akun/contoh";
import { COOKIE_AKUN, nilaiCookieAkun } from "@/server/akun/sesi";
import { buatWorkspace } from "@/server/akun/usaha";
import { LajuDb, tandaLaju } from "@/server/cari/batas-laju";
import { slugPublik } from "@/server/cari/validasi";
import type { DataKotakMasuk } from "@/server/data/kontrak-kotak-masuk";
import { bacaBengkel } from "@/server/data/pencarian-bengkel";
import { profil } from "@/server/data/profil-publik";
import { WORKSPACE_DEMO } from "@/server/demo/konstanta";
import { idAkunPembeli } from "./pembeli-uji";

let sql: postgres.Sql;
const ipHeader = new Headers();

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: () => sql }));
let idPembeli = "";
vi.mock("next/headers", () => ({
  headers: async () => ipHeader,
  // D-26: server action minta/pasang wajib akun pembeli; cookie dihitung dengan RATE_LIMIT_SECRET saat itu.
  cookies: async () => ({ get: () => (idPembeli ? { value: nilaiCookieAkun(idPembeli).nilai } : undefined) }),
}));

beforeAll(async () => {
  sql = postgres(process.env.TEST_DATABASE_URL!, { prepare: false, connect_timeout: 5 });
  idPembeli = await idAkunPembeli(sql);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  ipHeader.delete("x-vercel-forwarded-for");
});
afterAll(async () => sql?.end());

const medan = "konveksi-medan-a";
const binjai = "konveksi-binjai-b";
const kebutuhan = { produk: "tas", kota: "", jumlah: 400, hari: 3 } as const;
const formulir = { ...kebutuhan, label: " Panitia uji ", kontak: "+62 812-3456-7890", catatan: "a".repeat(280) };

async function buatAkun(jenis: "kosong" | "contoh" = "kosong") {
  return sql.begin(async (tx) => {
    const [a] = await tx<{ id: string }[]>`
      insert into public.akun (email, sandi_hash) values (${randomUUID() + "@example.test"}, 'fixture') returning id
    `;
    const ws = jenis === "contoh"
      ? await salinContoh(tx, a.id)
      : (await buatWorkspace(tx, a.id), (await tx<{ id: string }[]>`select id from public.workspaces where akun_id = ${a.id}`)[0].id);
    return { akun: a.id, ws, cookie: `${COOKIE_AKUN}=${nilaiCookieAkun(a.id).nilai}` };
  });
}

async function kotak(cookie?: string) {
  const headers: Record<string, string> = cookie ? { cookie } : {};
  const r = await kotakHttp(new NextRequest("https://localhost/api/kotak-masuk", { headers }));
  expect(r.headers.get("cache-control")).toBe("private, no-store");
  return { status: r.status, isi: await r.json() as DataKotakMasuk & { kode?: string } };
}

async function simpanProfil(cookie: string, body: Record<string, unknown>) {
  const r = await simpanProfilHttp(new NextRequest("https://localhost/api/profil-publik", {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
  return { status: r.status, isi: await r.json() as { tersimpan?: boolean; slug?: string; kode?: string } };
}

it("Kotak Masuk mewajibkan akun (401 tanpa cookie atau cookie demo lama) dan membaca pesanan salinan contoh", async () => {
  vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
  const tanpa = await kotak();
  expect(tanpa.status).toBe(401);
  expect(tanpa.isi).toEqual({ kode: "MASUK_DIPERLUKAN" });
  const demoLama = await kotak("__Host-sepakat-sesi-demo=lama.deadbeef");
  expect(demoLama.status).toBe(401);
  expect(demoLama.isi).toEqual({ kode: "MASUK_DIPERLUKAN" });

  const juri = await buatAkun("contoh");
  const hasil = await kotak(juri.cookie);
  expect(hasil.status).toBe(200);
  expect(hasil.isi).toMatchObject({
    pesanan: ["k-demo", "sma-cendana", "desa-sunggal", "toko-pelita"].map((kode) => ({ kode })),
    permintaan: [],
  });
});

describe("Pencarian dari PostgreSQL", () => {
  it("menerapkan alokasi demo dan templat pada mesin, serta hanya mengembalikan profil publik (H-06)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-27T05:00:00Z"));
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
    // Halaman profil menambah alamat; hasil pencarian tetap kolom publik ringkas.
    const { alamat, ...publik } = (await profil(medan))!;
    expect(alamat).toBeNull();
    expect(hasil.penyesuaian[0]).toStrictEqual(publik);
    expect(Object.keys(hasil.penyesuaian[0]).sort()).toEqual([
      "contoh", "deskripsi", "ditepati", "foto", "kota", "minimum", "nama", "produk", "sektor", "slug",
    ]);
    expect(hasil.penyesuaian[0].contoh).toBe(true);
    expect(hasil.penyesuaian[0].foto).toBeNull();
    expect((await profil(medan))?.ditepati).toEqual([11, 12]);
    expect((await profil("sablon-deli-jaya"))?.ditepati).toBeNull();
  });

  it("membedakan kapasitas nol, perkiraan, dan baris kosong serta memakai saldo lembur", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-27T05:00:00Z"));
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

describe("Profil publik dan Permintaan akun (D-18)", () => {
  it("PUT /api/profil-publik membuat slug unik (termasuk serentak), menjaga slug tetap, dan valid untuk nama berdiakritik", async () => {
    vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
    const a = await buatAkun();
    const b = await buatAkun();
    const c = await buatAkun();
    const d = await buatAkun();
    const dasar = { tampil: true, nama: "Konveksi Kembar", kota: "Medan", produk: ["tas"], minimum: 50, deskripsi: "Uji profil" };

    // Dua akun menyimpan nama yang sama secara serentak: keduanya harus 200 dengan slug berbeda.
    const [ra, rb] = await Promise.all([simpanProfil(a.cookie, dasar), simpanProfil(b.cookie, dasar)]);
    expect([ra.status, rb.status]).toEqual([200, 200]);
    expect(ra.isi.slug).toBeTruthy();
    expect(rb.isi.slug).toBeTruthy();
    expect(ra.isi.slug).not.toBe(rb.isi.slug);
    expect(slugPublik.safeParse(ra.isi.slug).success).toBe(true);
    expect(slugPublik.safeParse(rb.isi.slug).success).toBe(true);

    // Ubah nama tampil: slug tidak berubah.
    const ubah = await simpanProfil(a.cookie, { ...dasar, nama: "Konveksi Berganti Nama" });
    expect(ubah.status).toBe(200);
    expect(ubah.isi.slug).toBe(ra.isi.slug);
    const bacaA = await bacaProfilHttp(new NextRequest("https://localhost/api/profil-publik", { headers: { cookie: a.cookie } }));
    expect(bacaA.status).toBe(200);
    expect(await bacaA.json()).toMatchObject({ slug: ra.isi.slug, nama: "Konveksi Berganti Nama", tampil: true });

    // Review §5.6 #1a: nama dengan diakritik NFKD panjang (31× "é") harus menghasilkan slug sah (tanpa akhiran "-").
    const diakritik = await simpanProfil(c.cookie, { ...dasar, nama: "é".repeat(31) });
    expect(diakritik.status).toBe(200);
    expect(slugPublik.safeParse(diakritik.isi.slug).success).toBe(true);
    expect(await profil(diakritik.isi.slug!)).not.toBeNull();

    // Review §5.6 #1b: tabrakan dengan akhiran workspace.slice(0, 6) yang sudah dipakai akun lain tidak boleh 503.
    const bentrok = await simpanProfil(d.cookie, { ...dasar, nama: `Konveksi Khusus ${a.ws.slice(0, 6)}` });
    expect(bentrok.status).toBe(200);
    const e = await buatAkun();
    const f = await buatAkun();
    await simpanProfil(e.cookie, { ...dasar, nama: "Konveksi Khusus" });
    await simpanProfil(f.cookie, { ...dasar, nama: `Konveksi Khusus ${f.ws.slice(0, 6)}` });
    const g = await buatAkun();
    const h = await buatAkun();
    await simpanProfil(g.cookie, { ...dasar, nama: `Konveksi Unik ${h.ws.slice(0, 6)}` });
    const i = await buatAkun();
    await simpanProfil(i.cookie, { ...dasar, nama: "Konveksi Unik" });
    const rh = await simpanProfil(h.cookie, { ...dasar, nama: "Konveksi Unik" });
    expect(rh.status).toBe(200);
    expect(slugPublik.safeParse(rh.isi.slug).success).toBe(true);
    expect(await profil(rh.isi.slug!)).not.toBeNull();
  });

  it("permintaan ke bengkel akun masuk Kotak Masuk akun itu saja; bengkel contoh ditolak tanpa menghabiskan kuota kontak", async () => {
    vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
    vi.stubEnv("VERCEL", "1");
    ipHeader.set("x-vercel-forwarded-for", "192.0.2.71");

    // Bengkel contoh (tanpa akun) ditolak, tidak menyimpan baris, dan tidak mengurangi kuota kontak harian.
    const nomorUji = "+62 812-3456-7890";
    for (let i = 0; i < 6; i++) {
      expect(await kirimPermintaan(medan, { ...formulir, kontak: nomorUji })).toEqual({ ok: false, galat: ["PRODUK"] });
    }
    expect(await sql`select id from public.permintaan_masuk where workspace_id = ${WORKSPACE_DEMO}`).toHaveLength(0);
    expect(await sql`select 1 from public.batas_laju where kunci = ${tandaLaju("kuota", "kontak/6281234567890")}`).toHaveLength(0);

    // Siapkan dua bengkel akun nyata: A (tampil=true, kapasitas+Δ sah) dan B.
    const a = await buatAkun("contoh");
    const b = await buatAkun("kosong");
    const profilA = await simpanProfil(a.cookie, {
      tampil: true, nama: "Konveksi Nyata A", kota: "Medan", produk: ["tas"], minimum: 100, deskripsi: "Bengkel nyata A",
    });
    expect(profilA.status).toBe(200);
    const slugA = profilA.isi.slug!;

    // Jebakan bot pura-pura ok tanpa menyimpan; catatan > 280 ditolak.
    // D-26: tanpa akun pembeli, permintaan ditolak sebelum disimpan.
    const simpan = idPembeli;
    idPembeli = "";
    expect(await kirimPermintaan(slugA, formulir)).toEqual({ ok: false, kode: "MASUK_DIPERLUKAN", galat: ["umum"] });
    idPembeli = simpan;
    expect(await kirimPermintaan(slugA, { ...formulir, situs: "bot" })).toEqual({ ok: true });
    expect(await kirimPermintaan(slugA, { ...formulir, catatan: "x".repeat(281) })).toEqual({ ok: false, galat: ["CATATAN"] });
    expect(await sql`select id from public.permintaan_masuk where workspace_id = ${a.ws}`).toHaveLength(0);

    // Permintaan sah masuk Kotak Masuk A saja (tidak terlihat di B); nomor WA tampil untuk bengkel penerima (R03-09).
    expect(await kirimPermintaan(slugA, { ...formulir, kontak: nomorUji })).toEqual({ ok: true });
    expect(await sql`
      select kontak_whatsapp, label_pembeli, status
      from public.permintaan_masuk where workspace_id = ${a.ws}
    `).toEqual([{ kontak_whatsapp: "6281234567890", label_pembeli: "Panitia uji", status: "baru" }]);

    const kmA = await kotak(a.cookie);
    expect(kmA.status).toBe(200);
    expect(kmA.isi.permintaan).toEqual([{
      id: expect.any(String),
      label: "Panitia uji",
      produk: "tas",
      jumlah: 400,
      tanggalWajib: hariCari()[3],
      catatan: "a".repeat(280),
      kontak: "6281234567890",
    }]);
    const kmB = await kotak(b.cookie);
    expect(kmB.status).toBe(200);
    expect(kmB.isi.permintaan).toEqual([]);
    expect(JSON.stringify(kmB.isi)).not.toContain("6281234567890");

    // Status selain 'baru' hilang dari Kotak Masuk.
    const idPerm = kmA.isi.permintaan[0].id;
    await sql`update public.permintaan_masuk set status = 'ditolak' where id = ${idPerm}`;
    expect((await kotak(a.cookie)).isi.permintaan).toEqual([]);

    // tampil = false: tidak muncul di profil() maupun bacaBengkel(), dan permintaan ditolak.
    const tutup = await simpanProfil(a.cookie, {
      tampil: false, nama: "Konveksi Nyata A", kota: "Medan", produk: ["tas"], minimum: 100, deskripsi: "Bengkel nyata A",
    });
    expect(tutup.status).toBe(200);
    expect(await profil(slugA)).toBeNull();
    expect((await bacaBengkel(kebutuhan)).map((x) => x.slug)).not.toContain(slugA);
    expect(await kirimPermintaan(slugA, formulir)).toEqual({ ok: false, galat: ["PRODUK"] });
  });
});
