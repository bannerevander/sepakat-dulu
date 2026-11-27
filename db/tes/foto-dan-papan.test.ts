import { randomBytes, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as fotoPublikHttp } from "@/app/api/foto/[slug]/route";
import { GET as kotakHttp } from "@/app/api/kotak-masuk/route";
import { GET as papanHttp } from "@/app/api/papan/route";
import { POST as tanggapiHttp } from "@/app/api/papan/tanggapi/route";
import { DELETE as hapusFotoHttp, PUT as unggahFotoHttp } from "@/app/api/profil-publik/foto/route";
import { PUT as simpanProfilHttp } from "@/app/api/profil-publik/route";
import { pasangPermintaan } from "@/app/cari/aksi";
import { hariCari } from "@/lib/cari/umum";
import { COOKIE_AKUN, nilaiCookieAkun } from "@/server/akun/sesi";
import { buatWorkspace } from "@/server/akun/usaha";
import { LajuDb } from "@/server/cari/batas-laju";
import { pasangTerbatas } from "@/server/cari/layanan";
import { MAKS_FOTO } from "@/server/data/foto";
import type { DataKotakMasuk } from "@/server/data/kontrak-kotak-masuk";
import type { BarisPapan } from "@/server/data/papan";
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
  vi.unstubAllEnvs();
  ipHeader.delete("x-vercel-forwarded-for");
});
afterAll(async () => sql?.end());

// Struktur minimal yang sah (R03-14: server mengurai struktur dan membuang EXIF/GPS).
const WEBP_SAH = Buffer.concat([Buffer.from("RIFF"), Buffer.from([16, 0, 0, 0]), Buffer.from("WEBP"), Buffer.from("VP8 "), Buffer.from([4, 0, 0, 0, 1, 2, 3, 4])]);
const JPEG_KEPALA = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xda, 0x00, 0x02]);
const JPEG_SAH = Buffer.concat([JPEG_KEPALA, Buffer.from([1, 2, 3, 0xff, 0xd9])]);

async function buatAkun() {
  return sql.begin(async (tx) => {
    const [a] = await tx<{ id: string }[]>`
      insert into public.akun (email, sandi_hash) values (${randomUUID() + "@example.test"}, 'fixture') returning id
    `;
    await buatWorkspace(tx, a.id);
    const [w] = await tx<{ id: string }[]>`select id from public.workspaces where akun_id = ${a.id}`;
    return { akun: a.id, ws: w.id, cookie: `${COOKIE_AKUN}=${nilaiCookieAkun(a.id).nilai}` };
  });
}

async function pasangProfil(cookie: string, nama: string, tampil = true) {
  const r = await simpanProfilHttp(new NextRequest("https://localhost/api/profil-publik", {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ tampil, nama, kota: "Medan", produk: ["tas"], minimum: 50, deskripsi: "Uji" }),
  }));
  expect(r.status).toBe(200);
  return ((await r.json()) as { slug: string }).slug;
}

describe("D-20 · Foto usaha (keamanan, ukuran, MIME palsu, privasi tampil=false, RLS)", () => {
  it("menerima WebP dan JPEG sah, menaikkan versi, mengirim header nosniff + CSP, dan menyembunyikan saat tampil=false atau dihapus", async () => {
    vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
    const u = await buatAkun();
    const slug = await pasangProfil(u.cookie, "Bengkel Foto Uji", true);

    // Unggah WebP sah.
    const r1 = await unggahFotoHttp(new NextRequest("https://localhost/api/profil-publik/foto", {
      method: "PUT", headers: { cookie: u.cookie, "content-type": "application/octet-stream" }, body: WEBP_SAH,
    }));
    expect(r1.status).toBe(200);
    expect(await r1.json()).toEqual({ versi: 1 });

    const g1 = await fotoPublikHttp(new NextRequest("https://localhost/api/foto/" + slug), { params: Promise.resolve({ slug }) });
    expect(g1.status).toBe(200);
    expect(g1.headers.get("content-type")).toBe("image/webp");
    expect(g1.headers.get("x-content-type-options")).toBe("nosniff");
    expect(g1.headers.get("content-security-policy")).toBe("default-src 'none'");
    expect(Buffer.from(await g1.arrayBuffer())).toEqual(WEBP_SAH);

    // Ganti ke JPEG sah -> versi naik ke 2.
    const r2 = await unggahFotoHttp(new NextRequest("https://localhost/api/profil-publik/foto", {
      method: "PUT", headers: { cookie: u.cookie }, body: JPEG_SAH,
    }));
    expect(r2.status).toBe(200);
    expect(await r2.json()).toEqual({ versi: 2 });
    const g2 = await fotoPublikHttp(new NextRequest("https://localhost/api/foto/" + slug), { params: Promise.resolve({ slug }) });
    expect(g2.status).toBe(200);
    expect(g2.headers.get("content-type")).toBe("image/jpeg");
    expect(g2.headers.get("x-content-type-options")).toBe("nosniff");
    expect(g2.headers.get("content-security-policy")).toBe("default-src 'none'");

    // Profil tampil=false -> foto tidak terbaca (404).
    await pasangProfil(u.cookie, "Bengkel Foto Uji", false);
    const tertutup = await fotoPublikHttp(new NextRequest("https://localhost/api/foto/" + slug), { params: Promise.resolve({ slug }) });
    expect(tertutup.status).toBe(404);

    // Nyalakan lagi -> terbaca, lalu hapus -> 404.
    await pasangProfil(u.cookie, "Bengkel Foto Uji", true);
    expect((await fotoPublikHttp(new NextRequest("https://localhost/api/foto/" + slug), { params: Promise.resolve({ slug }) })).status).toBe(200);
    const del = await hapusFotoHttp(new NextRequest("https://localhost/api/profil-publik/foto", {
      method: "DELETE", headers: { cookie: u.cookie },
    }));
    expect(del.status).toBe(200);
    expect(await del.json()).toEqual({ versi: null });
    expect((await fotoPublikHttp(new NextRequest("https://localhost/api/foto/" + slug), { params: Promise.resolve({ slug }) })).status).toBe(404);
  });

  it("menolak SVG/HTML/PNG dengan Content-Type palsu, berkas >300 KB (tanpa/palsu Content-Length), tanpa akun, dan CSRF", async () => {
    vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
    const u = await buatAkun();

    // Tanpa akun -> 401.
    expect((await unggahFotoHttp(new NextRequest("https://localhost/api/profil-publik/foto", { method: "PUT", body: JPEG_SAH }))).status).toBe(401);
    expect((await hapusFotoHttp(new NextRequest("https://localhost/api/profil-publik/foto", { method: "DELETE" }))).status).toBe(401);

    // Lintas situs (Origin asing & Sec-Fetch-Site: cross-site) -> 403.
    for (const [h, v] of [["origin", "https://asing.test"], ["sec-fetch-site", "cross-site"]] as const) {
      const rPut = await unggahFotoHttp(new NextRequest("https://localhost/api/profil-publik/foto", {
        method: "PUT", headers: { cookie: u.cookie, [h]: v }, body: JPEG_SAH,
      }));
      expect(rPut.status).toBe(403);
      const rDel = await hapusFotoHttp(new NextRequest("https://localhost/api/profil-publik/foto", {
        method: "DELETE", headers: { cookie: u.cookie, [h]: v },
      }));
      expect(rDel.status).toBe(403);
    }

    // Bukan WebP/JPEG (SVG, HTML, PNG, AVI, kosong) dengan Content-Type palsu -> 415.
    const palsu = [
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      Buffer.from("<!doctype html><html><body><script>alert(1)</script></body></html>"),
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]),
      Buffer.from("RIFF\x20\x00\x00\x00AVI LIST\x00\x00"),
      Buffer.alloc(0),
    ];
    for (const isi of palsu) {
      for (const ct of ["image/webp", "image/jpeg"]) {
        const r = await unggahFotoHttp(new NextRequest("https://localhost/api/profil-publik/foto", {
          method: "PUT", headers: { cookie: u.cookie, "content-type": ct }, body: isi,
        }));
        expect(r.status).toBe(415);
      }
    }

    // > 300 KB tanpa Content-Length (stream) dan dengan Content-Length palsu kecil -> 413.
    const besar = Buffer.concat([JPEG_SAH, Buffer.alloc(MAKS_FOTO + 1 - JPEG_SAH.length, 0x41)]);
    const stream = () => new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(besar.subarray(0, 150_000));
        c.enqueue(besar.subarray(150_000));
        c.close();
      },
    });
    const tanpaLen = await unggahFotoHttp(new NextRequest("https://localhost/api/profil-publik/foto", {
      method: "PUT", headers: { cookie: u.cookie, "content-type": "image/jpeg" }, body: stream(), duplex: "half",
    } as never));
    expect(tanpaLen.status).toBe(413);

    const lenPalsu = await unggahFotoHttp(new NextRequest("https://localhost/api/profil-publik/foto", {
      method: "PUT",
      headers: { cookie: u.cookie, "content-type": "image/jpeg", "content-length": "100" },
      body: stream(),
      duplex: "half",
    } as never));
    expect(lenPalsu.status).toBe(413);

    // Tepat 300.000 byte JPEG sah -> diterima (200).
    const pas = Buffer.concat([JPEG_KEPALA, Buffer.alloc(MAKS_FOTO - JPEG_KEPALA.length - 2, 0x42), Buffer.from([0xff, 0xd9])]);
    const okPas = await unggahFotoHttp(new NextRequest("https://localhost/api/profil-publik/foto", {
      method: "PUT", headers: { cookie: u.cookie, "content-type": "image/jpeg" }, body: pas,
    }));
    expect(okPas.status).toBe(200);
  });

  it("menolak slug aneh serta sisa sesi_demo_id di /api/foto/[slug], dan menegakkan RLS tabel D-20", async () => {
    vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
    for (const slug of ["../etc/passwd", "UPPER", "a--b", "' OR 1=1--", "a".repeat(81), "spasi slug", ""]) {
      const r = await fotoPublikHttp(new NextRequest("https://localhost/api/foto/x"), { params: Promise.resolve({ slug }) });
      expect(r.status).toBe(404);
    }

    // Review §5.6 #4: foto pada workspace sisa sesi_demo_id tidak boleh tampil publik (konsisten dengan profil()).
    const slugSesi = "sesi-demo-tersembunyi";
    const [wsSesi] = await sql<{ id: string }[]>`
      insert into public.workspaces (nama, template_id, versi_template, demo, sesi_demo_id)
      select 'Sesi lama', template_id, versi_template, true, gen_random_uuid() from public.workspaces limit 1 returning id
    `;
    try {
      await sql`
        insert into public.profil_publik (workspace_id, slug, nama_tampil, kota, sektor, keluarga_produk, minimum_pesanan, deskripsi, tampil)
        values (${wsSesi.id}, ${slugSesi}, 'Sesi lama', 'Medan', 'konveksi', array['tas'], 10, 'uji', true)
      `;
      await sql`insert into public.foto_usaha (workspace_id, mime, data) values (${wsSesi.id}, 'image/jpeg', ${JPEG_SAH})`;
      const r = await fotoPublikHttp(new NextRequest("https://localhost/api/foto/" + slugSesi), { params: Promise.resolve({ slug: slugSesi }) });
      expect(r.status).toBe(404);
    } finally {
      await sql`delete from public.workspaces where id = ${wsSesi.id}`;
    }

    for (const tabel of ["public.foto_usaha", "public.permintaan_terbuka", "public.tanggapan_terbuka"]) {
      expect(await sql`select relrowsecurity from pg_class where oid = ${tabel}::regclass`).toEqual([{ relrowsecurity: true }]);
      expect(await sql`
        select rol, hak from unnest(array['anon','authenticated','service_role']) as rol
        cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) as hak
        where has_table_privilege(rol, ${tabel}, hak)
      `).toHaveLength(0);
    }
  });
});

describe("D-20 · Papan permintaan terbuka (privasi WA, idempoten, tenggat lewat, isolasi, batas laju, jebakan, validasi)", () => {
  const formulirSah = {
    produk: "tas", jumlah: 350, kota: "Medan", hari: 4,
    label: "Panitia Papan Uji", kontak: "0813-5555-7777", catatan: "Sablon 2 warna",
  } as const;

  it("melindungi nomor WA di GET /api/papan, tanggapi idempoten & terisolasi, dan tolak permintaan kadaluwarsa/palsu", async () => {
    vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
    vi.stubEnv("VERCEL", "1");
    ipHeader.set("x-vercel-forwarded-for", "192.0.2.81");

    const a = await buatAkun();
    const b = await buatAkun();

    // Tanpa akun -> 401.
    expect((await papanHttp(new NextRequest("https://localhost/api/papan"))).status).toBe(401);
    expect((await tanggapiHttp(new NextRequest("https://localhost/api/papan/tanggapi", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idPermintaan: randomUUID() }),
    }))).status).toBe(401);

    // Jebakan situs pura-pura sukses tanpa menyimpan dan tanpa menghabiskan kuota kontak.
    expect(await pasangPermintaan({ ...formulirSah, situs: "https://bot.test" })).toEqual({ ok: true });
    expect(await sql`select id from public.permintaan_terbuka where label_pembeli = 'Panitia Papan Uji'`).toHaveLength(0);

    // Pasang permintaan sah.
    expect(await pasangPermintaan(formulirSah)).toEqual({ ok: true });
    const [tersimpan] = await sql<{ id: string; kontak_whatsapp: string }[]>`
      select id, kontak_whatsapp from public.permintaan_terbuka where label_pembeli = 'Panitia Papan Uji'
    `;
    expect(tersimpan.kontak_whatsapp).toBe("6281355557777");

    // GET /api/papan menampilkan permintaan TANPA nomor WA.
    const resPapanA = await papanHttp(new NextRequest("https://localhost/api/papan", { headers: { cookie: a.cookie } }));
    expect(resPapanA.status).toBe(200);
    const teksPapan = await resPapanA.text();
    expect(teksPapan).not.toContain("6281355557777");
    expect(teksPapan).not.toContain("81355557777");
    expect(teksPapan).not.toContain("kontak");
    const daftarA = (JSON.parse(teksPapan) as { permintaan: BarisPapan[] }).permintaan;
    const baris = daftarA.find((x) => x.id === tersimpan.id)!;
    expect(baris).toMatchObject({
      produk: "tas", jumlah: 350, kota: "Medan", tanggalWajib: hariCari()[4],
      label: "Panitia Papan Uji", catatan: "Sablon 2 warna", ditanggapi: false,
    });

    // Tanggapi dua kali (termasuk serentak) harus idempoten, tanpa nomor WA di respons.
    const postTanggapi = (cookie: string, idPermintaan: string) => tanggapiHttp(new NextRequest("https://localhost/api/papan/tanggapi", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ idPermintaan }),
    }));
    const [t1, t2] = await Promise.all([postTanggapi(a.cookie, tersimpan.id), postTanggapi(a.cookie, tersimpan.id)]);
    expect([t1.status, t2.status]).toEqual([200, 200]);
    const j1 = await t1.json() as { idPermintaanMasuk: string };
    const j2 = await t2.json() as { idPermintaanMasuk: string };
    expect(j1).toEqual(j2);
    expect(JSON.stringify(j1)).not.toContain("6281355557777");

    // Kontak disalin ke permintaan_masuk HANYA untuk akun A, tidak terlihat oleh akun B.
    expect(await sql`
      select id, kontak_whatsapp from public.permintaan_masuk where workspace_id = ${a.ws}
    `).toEqual([{ id: j1.idPermintaanMasuk, kontak_whatsapp: "6281355557777" }]);
    expect(await sql`select id from public.permintaan_masuk where workspace_id = ${b.ws}`).toHaveLength(0);

    const kmA = await (await kotakHttp(new NextRequest("https://localhost/api/kotak-masuk", { headers: { cookie: a.cookie } }))).json() as DataKotakMasuk;
    const kmB = await (await kotakHttp(new NextRequest("https://localhost/api/kotak-masuk", { headers: { cookie: b.cookie } }))).json() as DataKotakMasuk;
    expect(kmA.permintaan.map((x) => x.id)).toContain(j1.idPermintaanMasuk);
    expect(kmB.permintaan).toEqual([]);

    // Status ditanggapi true bagi A, tetap false bagi B.
    const papanAAkhir = await (await papanHttp(new NextRequest("https://localhost/api/papan", { headers: { cookie: a.cookie } }))).json() as { permintaan: BarisPapan[] };
    const papanBAkhir = await (await papanHttp(new NextRequest("https://localhost/api/papan", { headers: { cookie: b.cookie } }))).json() as { permintaan: BarisPapan[] };
    expect(papanAAkhir.permintaan.find((x) => x.id === tersimpan.id)?.ditanggapi).toBe(true);
    expect(papanBAkhir.permintaan.find((x) => x.id === tersimpan.id)?.ditanggapi).toBe(false);

    // idPermintaan palsu (UUID tak ada -> 404; bukan UUID -> 422); CSRF -> 403.
    expect((await postTanggapi(a.cookie, randomUUID())).status).toBe(404);
    expect((await postTanggapi(a.cookie, "bukan-uuid")).status).toBe(422);
    const csrf = await tanggapiHttp(new NextRequest("https://localhost/api/papan/tanggapi", {
      method: "POST",
      headers: { cookie: a.cookie, "content-type": "application/json", origin: "https://asing.test" },
      body: JSON.stringify({ idPermintaan: tersimpan.id }),
    }));
    expect(csrf.status).toBe(403);

    // Permintaan yang tenggatnya sudah lewat (kemarin WIB) ditolak untuk akun biasa MAUPUN akun dengan hari_tetap masa lalu (review §5.6 #5).
    const [lewat] = await sql<{ id: string }[]>`
      insert into public.permintaan_terbuka (keluarga_produk, jumlah, kota, tanggal_wajib, label_pembeli, kontak_whatsapp, catatan)
      values ('tas', 100, 'Medan', ((clock_timestamp() at time zone 'Asia/Jakarta')::date - 1), 'Lewat Tenggat', '6281999999999', '')
      returning id
    `;
    await sql`update public.workspaces set hari_tetap = ((clock_timestamp() at time zone 'Asia/Jakarta')::date - 7) where id = ${b.ws}`;
    expect((await postTanggapi(a.cookie, lewat.id)).status).toBe(404);
    // Akun dengan hari_tetap diperlakukan seperti akun biasa: tenggat tetap dinilai dengan tanggal sungguhan.
    expect((await postTanggapi(b.cookie, lewat.id)).status).toBe(404);
    const papanB = await (await papanHttp(new NextRequest("https://localhost/api/papan", { headers: { cookie: b.cookie } }))).json() as { permintaan: BarisPapan[] };
    expect(papanB.permintaan.some((x) => x.id === lewat.id)).toBe(false);
  });

  it("menegakkan validasi seluruh bidang dan batas laju papan/ per IP (10/10m) serta kontak/ per nomor (5/24j)", async () => {
    vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
    const laju = new LajuDb();

    // Batas laju diambil sebelum validasi (sama dengan Minta penawaran), jadi tiap kasus memakai IP sendiri.
    let ipKe = 0;
    const cekValidasi = async (patch: Record<string, unknown>, galat: string) => {
      const r = await pasangTerbatas(laju, `198.51.100.${++ipKe}`, { ...formulirSah, ...patch });
      expect(r).toEqual({ ok: false, galat: expect.arrayContaining([galat]) });
    };
    await cekValidasi({ produk: "sepatu" }, "PRODUK");
    await cekValidasi({ jumlah: 0 }, "JUMLAH");
    await cekValidasi({ jumlah: 20_001 }, "JUMLAH");
    await cekValidasi({ jumlah: 10.5 }, "JUMLAH");
    await cekValidasi({ kota: "Jakarta" }, "KOTA");
    await cekValidasi({ hari: 1 }, "TANGGAL");
    await cekValidasi({ hari: 10 }, "TANGGAL");
    await cekValidasi({ label: "   " }, "LABEL");
    await cekValidasi({ label: "a".repeat(61) }, "LABEL");
    await cekValidasi({ kontak: "0211234567" }, "KONTAK");
    await cekValidasi({ catatan: "c".repeat(281) }, "CATATAN");

    // Batas laju kontak/ per nomor (5/24j lintas IP dan lintas format nomor).
    const nomor = ["081411112222", "6281411112222", "+62 814-1111-2222"];
    for (let i = 0; i < 5; i++) {
      expect(await pasangTerbatas(laju, `192.0.2.${100 + i}`, { ...formulirSah, kontak: nomor[i % 3] })).toEqual({ ok: true });
    }
    expect(await pasangTerbatas(laju, "192.0.2.109", { ...formulirSah, kontak: "081411112222" })).toMatchObject({
      ok: false, kode: "TERLALU_SERING",
    });

    // Batas laju papan/ per IP (10/10m, termasuk permintaan tidak valid).
    for (let i = 0; i < 10; i++) {
      const r = await pasangTerbatas(laju, "192.0.2.120", { ...formulirSah, kontak: `0815000000${i}` });
      expect(r.ok).toBe(true);
    }
    expect(await pasangTerbatas(laju, "192.0.2.120", { ...formulirSah, kontak: "08150000099" })).toMatchObject({
      ok: false, kode: "TERLALU_SERING",
    });
  });
});
