import { randomBytes, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { POST as daftarAkun } from "@/app/api/akun/daftar/route";
import { GET as ringkasan } from "@/app/api/b/[token]/route";
import { POST as minimum } from "@/app/api/b/[token]/minimum/route";
import { POST as pilih } from "@/app/api/b/[token]/respons/route";
import { GET as tabel } from "@/app/api/b/[token]/tabel/route";
import { GET as dasbor } from "@/app/api/dasbor/route";
import { GET as kapasitas, PUT as ubahKapasitas } from "@/app/api/kapasitas/route";
import { POST as sahkan } from "@/app/api/kapasitas/sahkan/route";
import { GET as kotak } from "@/app/api/kotak-masuk/route";
import { POST as lapor } from "@/app/api/lapor-harian/route";
import { GET as saran } from "@/app/api/lapor-harian/saran/route";
import { GET as mitra, POST as tawarkan } from "@/app/api/mitra/route";
import { GET as detail } from "@/app/api/penawaran/[id]/route";
import { POST as konfirmasi } from "@/app/api/penawaran/[id]/konfirmasi/route";
import { POST as terbitkan } from "@/app/api/penawaran/[id]/tautan/route";
import { GET as uji } from "@/app/api/penawaran/[id]/uji/route";
import { GET as pengaturan, PUT as ubahPengaturan } from "@/app/api/pengaturan-produksi/route";
import { POST as catat } from "@/app/api/pesanan/route";
import { PUT as simpanProfil } from "@/app/api/profil-publik/route";
import { GET as bacaUsahaHttp, PUT as simpanUsahaHttp } from "@/app/api/usaha/route";
import { salinContoh } from "@/server/akun/contoh";
import { COOKIE_AKUN, nilaiCookieAkun, wajibAkun, workspaceAkun } from "@/server/akun/sesi";
import { buatWorkspace } from "@/server/akun/usaha";
import type { DataKotakMasuk } from "@/server/data/kontrak-kotak-masuk";
import { profil } from "@/server/data/profil-publik";
import { WORKSPACE_DEMO } from "@/server/demo/konstanta";
import { kunciWorkspace } from "@/server/konfirmasi/workspace";
import type { TabelPembeli } from "@/server/kontrak";
import type {
  HasilDasbor, HasilKapasitas, HasilPengaturanProduksi, HasilSaran, HasilUjiPenawaran,
} from "@/server/kontrak-pemasok";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: () => sql }));
let sql: postgres.Sql;
const VERCEL_IP = "192.0.2.10";

beforeAll(() => {
  vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(48).toString("hex"));
  vi.stubEnv("VERCEL", "1");
  sql = postgres(process.env.TEST_DATABASE_URL!, { prepare: false, connect_timeout: 5 });
});
afterAll(async () => {
  await sql?.end();
  vi.unstubAllEnvs();
});

function req(url: string, method = "GET", cookie?: string, data?: unknown) {
  const headers = new Headers({ "x-vercel-forwarded-for": VERCEL_IP });
  if (cookie) headers.set("cookie", cookie);
  if (data !== undefined) headers.set("content-type", "application/json");
  if (method === "POST") headers.set("Idempotency-Key", randomUUID());
  return new NextRequest("https://localhost/api/" + url, {
    method, headers, body: data === undefined ? undefined : JSON.stringify(data),
  });
}

async function hasil<T>(respons: Response) {
  expect(respons.headers.get("cache-control")).toBe("private, no-store");
  const isi = (await respons.json()) as T;
  expect(respons.status, JSON.stringify(isi)).toBe(200);
  return isi;
}

async function akunBaru(jenis: "contoh" | "kosong" = "contoh") {
  return sql.begin(async (tx) => {
    const [a] = await tx<{ id: string }[]>`
      insert into public.akun (email, sandi_hash) values (${randomUUID() + "@example.test"}, 'fixture') returning id
    `;
    const idWorkspace = jenis === "contoh"
      ? await salinContoh(tx, a.id)
      : (await buatWorkspace(tx, a.id), (await tx<{ id: string }[]>`select id from public.workspaces where akun_id = ${a.id}`)[0].id);
    return {
      idAkun: a.id,
      idWorkspace,
      cookie: `${COOKIE_AKUN}=${nilaiCookieAkun(a.id).nilai}`,
    };
  });
}

async function daftarKotak(cookie: string) {
  return hasil<DataKotakMasuk>(await kotak(req("kotak-masuk", "GET", cookie)));
}

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const idKDemo = async (cookie: string) => (await daftarKotak(cookie)).pesanan.find((p) => p.kode === "k-demo")!.idPenawaran!;

it("mengisolasi baca dan tulis antara dua akun serta menolak seed contoh dan cookie tak sah", async () => {
  async function daftarViaHttp(email: string) {
    const r = await daftarAkun(req("akun/daftar", "POST", undefined, { email, sandi: "sandi6" }));
    await hasil(r);
    const cookie = r.headers.get("set-cookie")!.split(";")[0];
    const [w] = await sql`select w.id from workspaces w join akun a on a.id = w.akun_id where a.email = ${email}`;
    return { cookie, idWorkspace: w.id as string };
  }
  const a = await daftarViaHttp("akses-a@example.test");
  const b = await daftarViaHttp("akses-b@example.test");
  for (const pemilik of [a, b]) {
    const akunId = wajibAkun(req("dasbor", "GET", pemilik.cookie));
    for (const tulis of [false, true]) {
      const w = await sql.begin((tx) => workspaceAkun(tx, akunId, tulis));
      expect(w?.id).toBe(pemilik.idWorkspace);
      expect(w?.id).not.toBe(WORKSPACE_DEMO);
    }
  }
  const [pesanan] = await sql`
    insert into pesanan (workspace_id, kode, label_pembeli, keluarga_produk, jumlah_total)
    values (${b.idWorkspace}, 'pesanan-b', 'Uji B', 'tas', 500) returning id
  `;
  const [milikB] = await sql`
    insert into penawaran(workspace_id, pesanan_id, versi, permintaan, versi_template, prasyarat_pada)
    select ${b.idWorkspace}, ${pesanan.id}, 1, n.permintaan, n.versi_template, n.prasyarat_pada from penawaran n
    join pesanan p on p.id = n.pesanan_id where p.workspace_id = ${WORKSPACE_DEMO} and p.kode = 'k-demo' returning id
  `;
  const [seed] = await sql`
    select n.id from penawaran n join pesanan p on p.id = n.pesanan_id
    where p.workspace_id = ${WORKSPACE_DEMO} and p.kode = 'k-demo'
  `;
  expect(await sql.begin((tx) => kunciWorkspace(tx, seed.id))).toHaveLength(0);
  expect((await detail(req("penawaran", "GET", b.cookie), ctx(milikB.id))).status).toBe(200);

  for (const [id, cookie] of [[milikB.id, a.cookie], [seed.id, a.cookie], [seed.id, b.cookie]]) {
    for (const respons of [
      await detail(req("penawaran", "GET", cookie), ctx(id)),
      await uji(req("penawaran/uji", "GET", cookie), ctx(id)),
      await terbitkan(req("penawaran/tautan", "POST", cookie), ctx(id)),
    ]) {
      expect(respons.status).toBe(403);
      expect(await respons.json()).toEqual({ kode: "AKSES_DITOLAK" });
    }
  }
  expect(await sql`select penawaran_id from tautan_pembeli where penawaran_id in ${sql([milikB.id, seed.id])}`).toHaveLength(0);
});

it("rute pemasok wajib akun (401) dan menjaga alur penuh uji → tautan → pembeli → kunci lintas dua akun", async () => {
  for (const tanpa of [
    await kotak(req("kotak-masuk")),
    await kapasitas(req("kapasitas?dari=2026-11-30")),
    await pengaturan(req("pengaturan-produksi")),
    await dasbor(req("dasbor")),
    await saran(req("lapor-harian/saran")),
    await mitra(req("mitra")),
    await bacaUsahaHttp(req("usaha")),
  ]) {
    expect(tanpa.status).toBe(401);
    expect(await tanpa.json()).toEqual({ kode: "MASUK_DIPERLUKAN" });
  }
  const [seed] = await sql<{ id: string }[]>`
    select n.id from public.penawaran n join public.pesanan p on p.id = n.pesanan_id
    where p.kode = 'k-demo' and p.workspace_id = ${WORKSPACE_DEMO}
  `;
  const a = await akunBaru("contoh");
  const b = await akunBaru("contoh");
  expect(a.idWorkspace).not.toBe(b.idWorkspace);
  const idA = await idKDemo(a.cookie);
  const idB = await idKDemo(b.cookie);
  expect(idA).not.toBe(idB);

  expect((await terbitkan(req("penawaran/tautan", "POST"), ctx(seed.id))).status).toBe(401);
  expect((await terbitkan(req("penawaran/tautan", "POST", a.cookie), ctx(seed.id))).status).toBe(403);
  expect((await uji(req("penawaran/uji", "GET", b.cookie), ctx(idA))).status).toBe(403);

  const palsu = a.cookie.slice(0, -1) + (a.cookie.endsWith("0") ? "1" : "0");
  expect((await dasbor(req("dasbor", "GET", palsu))).status).toBe(401);

  const sebelum = await hasil<HasilUjiPenawaran>(await uji(req("penawaran/uji", "GET", b.cookie), ctx(idB)));
  expect(sebelum).toMatchObject({
    statusAsli: "rapuh", inputSah: true, delta: { jahit: 40 },
    tenggat: [{ dibutuhkan: 400, siapNominal: 400, siapTerburuk: 360 }, { dibutuhkan: 500 }],
    opsi: expect.arrayContaining([expect.objectContaining({ pakaiLembur: true })]),
  });
  const { token } = await hasil<{ token: string }>(await terbitkan(req("penawaran/tautan", "POST", a.cookie), ctx(idA)));
  const pembeli = { params: Promise.resolve({ token }) };
  await hasil(await minimum(req("b/minimum", "POST", undefined, { minimum: 340, bertahap: true }), pembeli));
  const daftarOpsi = await hasil<TabelPembeli>(await tabel(req("b/tabel"), pembeli));
  const opsi = daftarOpsi.opsi.find((o) => o.pakaiLembur)!;
  const { idRespons } = await hasil<{ idRespons: string }>(await pilih(req("b/respons", "POST", undefined, {
    jenis: "pilih", idOpsi: opsi.idOpsi, sidikJari: daftarOpsi.sidikJari,
  }), pembeli));
  await hasil(await konfirmasi(req("penawaran/konfirmasi", "POST", a.cookie, {
    idRespons, atestasi: { sebagaiKepalaProduksi: true, persetujuanPekerja: true, upah: true, konsumsi: false, jumlahPekerja: 1 },
  }), ctx(idA)));
  expect(await hasil(await ringkasan(req("b"), pembeli))).toMatchObject({ status: "terkunci" });
  expect(await hasil(await uji(req("penawaran/uji", "GET", b.cookie), ctx(idB)))).toEqual(sebelum);
  expect(await hasil(await dasbor(req("dasbor", "GET", a.cookie)))).toMatchObject({
    pesananLainAman: { pembilang: 1, penyebut: 1 },
  });
  expect(await sql`select status from public.penawaran where id = ${seed.id}`).toEqual([{ status: "draf" }]);
});

it("PUT /api/usaha: ganti sektor percetakan, jaga kapasitas sah, tolak ganti sektor setelah ada pesanan (SEKTOR_TERKUNCI)", async () => {
  const { cookie, idWorkspace } = await akunBaru("kosong");
  // Set hari_tetap untuk uji 28 hari deterministik.
  await sql`update public.workspaces set hari_tetap = '2026-11-30' where id = ${idWorkspace}`;

  const awal = await hasil<{ nama: string; sektor: string; hariIni: string; contoh: boolean }>(await bacaUsahaHttp(req("usaha", "GET", cookie)));
  expect(awal).toMatchObject({ nama: "Usaha saya", sektor: "konveksi", hariIni: "2026-11-30", contoh: true });

  // Simpan profil publik sebelum ganti sektor untuk memeriksa sinkronisasi sektor (review §5.6 #2).
  const prof = await hasil<{ slug: string }>(await simpanProfil(req("profil-publik", "PUT", cookie, {
    tampil: true, nama: "Usaha Ganti Sektor", kota: "Medan", produk: ["buku"], minimum: 50, deskripsi: "Uji sektor",
  })));
  expect((await profil(prof.slug))?.sektor).toBe("konveksi");

  // Panjang kapasitas salah untuk percetakan (3 alih-alih 2) -> 422, rollback utuh.
  const salah = await simpanUsahaHttp(req("usaha", "PUT", cookie, {
    nama: "Percetakan Gagal", zonaWaktu: "Asia/Jakarta", sektor: "percetakan", polaHariKerja: 5, kapasitas: [100, 100, 100],
  }));
  expect(salah.status).toBe(422);
  expect((await hasil<{ sektor: string }>(await bacaUsahaHttp(req("usaha", "GET", cookie)))).sektor).toBe("konveksi");

  // Ganti ke percetakan -> 2 tahap (cetak, jilid) + 28 hari kapasitas perkiraan (Sen–Jum kerja, Sab–Min istirahat).
  await hasil(await simpanUsahaHttp(req("usaha", "PUT", cookie, {
    nama: "Percetakan Maju", zonaWaktu: "Asia/Jakarta", sektor: "percetakan", polaHariKerja: 5, kapasitas: [2000, 1500],
  })));
  expect(await hasil(await bacaUsahaHttp(req("usaha", "GET", cookie)))).toMatchObject({
    nama: "Percetakan Maju", sektor: "percetakan", polaHariKerja: 5,
  });
  // Ganti sektor: sektor profil ikut diperbarui dan profil disembunyikan sampai pemilik meninjau produknya (R03-07).
  expect(await sql`select sektor, tampil from public.profil_publik where slug = ${prof.slug}`).toEqual([{ sektor: "percetakan", tampil: false }]);
  expect(await profil(prof.slug)).toBeNull();

  const tahap = await sql<{ id: string; kunci: string }[]>`
    select id, kunci from public.tahap where workspace_id = ${idWorkspace} order by urutan
  `;
  expect(tahap.map((t) => t.kunci)).toEqual(["cetak", "jilid"]);
  const [hitung] = await sql<{ total: number; kerja: number; istirahat: number; sah: number }[]>`
    select count(*)::int as total,
      count(*) filter (where jenis_hari = 'kerja' and kapasitas_normal > 0)::int as kerja,
      count(*) filter (where jenis_hari = 'istirahat' and kapasitas_normal = 0)::int as istirahat,
      count(*) filter (where disahkan_pada is not null)::int as sah
    from public.kapasitas_harian where workspace_id = ${idWorkspace}
  `;
  expect(hitung).toEqual({ total: 56, kerja: 40, istirahat: 16, sah: 0 });

  // Sahkan 1 sel kapasitas, lalu simpan ulang PUT /api/usaha dengan angka berbeda -> sel sah TIDAK ditimpa!
  await hasil(await sahkan(req("kapasitas/sahkan", "POST", cookie, {
    peran: "kepala_produksi", sel: [{ idTahap: tahap[0].id, tanggal: "2026-11-30" }],
  })));
  await hasil(await simpanUsahaHttp(req("usaha", "PUT", cookie, {
    nama: "Percetakan Maju", zonaWaktu: "Asia/Jakarta", sektor: "percetakan", polaHariKerja: 5, kapasitas: [999, 888],
  })));
  const [selSah, selPerkiraan] = await sql<{ tanggal: string; kapasitas_normal: number; sah: boolean }[]>`
    select tanggal::text, kapasitas_normal, disahkan_pada is not null as sah
    from public.kapasitas_harian
    where workspace_id = ${idWorkspace} and tahap_id = ${tahap[0].id} and tanggal in ('2026-11-30', '2026-12-01')
    order by tanggal
  `;
  expect(selSah).toEqual({ tanggal: "2026-11-30", kapasitas_normal: 2000, sah: true });
  expect(selPerkiraan).toEqual({ tanggal: "2026-12-01", kapasitas_normal: 999, sah: false });

  // Setelah ada pesanan, ganti sektor kembali ke konveksi ditolak 409 SEKTOR_TERKUNCI.
  await sql`
    insert into public.pesanan (workspace_id, kode, label_pembeli, keluarga_produk, jumlah_total)
    values (${idWorkspace}, 'p-kunci', 'Pembeli', 'buku', 100)
  `;
  const terkunci = await simpanUsahaHttp(req("usaha", "PUT", cookie, {
    nama: "Jadi Konveksi", zonaWaktu: "Asia/Jakarta", sektor: "konveksi", polaHariKerja: 5, kapasitas: [300, 140, 300],
  }));
  expect(terkunci.status).toBe(409);
  expect(await terkunci.json()).toEqual({ kode: "SEKTOR_TERKUNCI" });
});

it("pengesahan kapasitas per peran, perubahan kembali perkiraan, dan reservasi tetap", async () => {
  const { cookie } = await akunBaru("contoh");
  const baca = () => kapasitas(req("kapasitas?dari=2026-12-02&hari=1", "GET", cookie)).then(hasil<HasilKapasitas>);
  const jalur = (h: HasilKapasitas) => h.tahap.find(({ kunci }) => kunci === "jahit")!;
  const { idTahap, sel: [asal] } = jalur(await baca());
  expect(asal).toMatchObject({ status: "sah", kapasitasNormal: 260, terpakai: 120 });
  const titik = { idTahap, tanggal: asal.tanggal };
  const payload = { peran: "pemilik", sel: [{ ...titik, kapasitasNormal: 250, cadangan: 5, jenisHari: "kerja" }] };
  await hasil(await ubahKapasitas(req("kapasitas", "PUT", cookie, payload)));
  expect(jalur(await baca()).sel[0]).toMatchObject({ status: "perkiraan", terpakai: 120, disahkanPada: null, cadangan: 5 });
  expect((await sahkan(req("kapasitas/sahkan", "POST", cookie, { peran: "pemilik", sel: [titik] }))).status).toBe(403);
  await hasil(await sahkan(req("kapasitas/sahkan", "POST", cookie, { peran: "kepala_produksi", sel: [titik] })));
  expect(jalur(await baca()).sel[0]).toMatchObject({ status: "sah", kapasitasNormal: 250, terpakai: 120 });
  await hasil(await ubahKapasitas(req("kapasitas", "PUT", cookie, payload)));
  expect(jalur(await baca()).sel[0].status).toBe("sah");
  expect((await ubahKapasitas(req("kapasitas", "PUT", cookie, {
    ...payload, sel: [{ ...payload.sel[0], tanggal: "2026-12-06" }],
  }))).status).toBe(422);
  expect((await ubahKapasitas(req("kapasitas", "PUT", cookie, {
    ...payload, sel: [payload.sel[0], { ...payload.sel[0], idTahap: randomUUID() }],
  }))).status).toBe(403);
  expect(jalur(await baca()).sel[0].status).toBe("sah");
});

it("menolak kebijakan di atas 4/18 di API dan DB serta memblokir pembagian sebelum sah", async () => {
  const { cookie, idWorkspace } = await akunBaru("contoh");
  const baca = () => pengaturan(req("pengaturan-produksi", "GET", cookie)).then(hasil<HasilPengaturanProduksi>);
  const jahit = (h: HasilPengaturanProduksi) => h.tahap.find(({ kunci }) => kunci === "jahit")!;
  const { idTahap, lembur: kebijakan } = jahit(await baca());
  const lembur = {
    aktif: kebijakan.aktif, unitPerJam: kebijakan.unitPerJam, jamPerHari: 4, jamPerMinggu: 18,
    tarifJamPertama: kebijakan.tarifJamPertama, tarifJamBerikutnya: kebijakan.tarifJamBerikutnya,
  };
  for (const aturan of [{ jamPerHari: 5 }, { jamPerMinggu: 19 }]) {
    const gagal = await ubahPengaturan(req("pengaturan-produksi", "PUT", cookie, {
      peran: "kepala_produksi", tahap: [{ idTahap, delta: 50, lembur: { ...lembur, ...aturan } }],
    }));
    expect(gagal.status).toBe(422);
  }
  for (const [hari, minggu] of [[5, 18], [4, 19]]) {
    await expect(sql`
      update public.kebijakan_lembur set jam_per_hari = ${hari}, jam_per_minggu = ${minggu}
      where workspace_id = ${idWorkspace} and tahap_id = ${idTahap}
    `).rejects.toMatchObject({ code: "23514" });
  }
  const tahap = [{ idTahap, delta: 50, lembur }];
  await hasil(await ubahPengaturan(req("pengaturan-produksi", "PUT", cookie, { peran: "pemilik", tahap })));
  expect(jahit(await baca())).toMatchObject({ delta: 50, deltaDisahkanPada: null, lembur: { disahkanPada: null } });
  const id = await idKDemo(cookie);
  const gagal = await terbitkan(req("penawaran/tautan", "POST", cookie), ctx(id));
  expect(await gagal.json()).toEqual({ kode: "DATA_BELUM_SAH" });
  await hasil(await ubahPengaturan(req("pengaturan-produksi", "PUT", cookie, { peran: "kepala_produksi", tahap })));
  expect(jahit(await baca())).toMatchObject({
    deltaDisahkanPada: expect.any(String), lembur: { disahkanPada: expect.any(String), jamPerHari: 4, jamPerMinggu: 18 },
  });
});

it("menghitung dasbor dan saran Δ dari salinan contoh serta membatasi laporan ke kepala produksi", async () => {
  const { cookie } = await akunBaru("contoh");
  const d = await hasil<HasilDasbor>(await dasbor(req("dasbor?rentang=30", "GET", cookie)));
  expect(d).toMatchObject({
    dari: "2026-10-29", sampai: "2026-11-27", ditepati: { pembilang: 11, penyebut: 12 }, ditahan: 0,
    lembur: { menitPengecualian: 0, menitRealisasi: 0, batasMenitMingguan: 600 }, unitMitra: 0, pesananLainAman: null,
  });
  expect(d.akurasi.find((t) => t.kunci === "jahit")?.nilai).toBeCloseTo(1 - 260 / 1680);
  expect((await hasil<HasilDasbor>(await dasbor(req("dasbor?rentang=7", "GET", cookie)))).ditepati).toBeNull();
  const data = await hasil<HasilSaran>(await saran(req("lapor-harian/saran", "GET", cookie)));
  const jahit = data.tahap.find((t) => t.kunci === "jahit")!;
  expect(jahit).toMatchObject({ n: 12, dari: "2026-11-02", sampai: "2026-11-17", saran: 40, deltaSaatIni: 40 });
  expect(data.tahap.find((t) => t.kunci === "potong")).toMatchObject({ n: 0, saran: null });
  const laporan = { idTahap: jahit.idTahap, tanggal: "2026-11-27", keluargaProduk: "tas", rencana: 100, aktualLolosQc: 80, menitLembur: 30 };
  expect((await lapor(req("lapor-harian", "POST", cookie, { ...laporan, peran: "pemilik" }))).status).toBe(403);
  await hasil(await lapor(req("lapor-harian", "POST", cookie, { ...laporan, peran: "kepala_produksi" })));
  const baru = await hasil<HasilDasbor>(await dasbor(req("dasbor", "GET", cookie)));
  expect(baru.lembur?.menitRealisasi).toBe(30);
  expect(baru.akurasi.find((t) => t.kunci === "jahit")?.nilai).toBeCloseTo(0.8);
});

it("mencatat tawaran mitra dengan RLS dan mencatat pesanan tanpa menahan kapasitas", async () => {
  const { cookie, idWorkspace } = await akunBaru("contoh");
  expect(await hasil(await mitra(req("mitra", "GET", cookie)))).toEqual({ tawaran: [] });
  const tawaran = {
    peran: "pemilik", namaSamaran: "Bengkel B", jumlah: 140, tanggalSiap: "2026-12-03",
    slotSiap: "setelah_produksi", hargaPerUnit: 5_000, berlakuSampai: "2026-12-02",
  };
  const tersimpan = await hasil(await tawarkan(req("mitra", "POST", cookie, tawaran)));
  expect(tersimpan).toMatchObject({ terpakai: 0, jumlah: 140 });
  expect(await hasil(await mitra(req("mitra", "GET", cookie)))).toEqual({ tawaran: [tersimpan] });
  await expect(sql`update public.tawaran_mitra set terpakai = jumlah + 1 where workspace_id = ${idWorkspace}`)
    .rejects.toMatchObject({ code: "23514" });
  expect(await sql`
    select rowsecurity, has_table_privilege('anon', 'public.tawaran_mitra', 'SELECT') as anon
    from pg_tables where schemaname = 'public' and tablename = 'tawaran_mitra'
  `).toEqual([{ rowsecurity: true, anon: false }]);

  const order = {
    peran: "pemilik", labelPembeli: "Pembeli Tes", keluargaProduk: "tas", jumlahTotal: 500,
    prasyarat: "2026-12-01", aturanSerah: "bertahap", minimumWajib: 340, prasyaratBisaDimajukan: true,
    tenggat: [
      { tanggal: "2026-12-03", batas: "setelah_produksi", jumlah: 400 },
      { tanggal: "2026-12-04", batas: "setelah_produksi", jumlah: 100 },
    ],
  };
  const at09 = await catat(req("pesanan", "POST", cookie, {
    ...order, tenggat: [{ ...order.tenggat[0], jumlah: 395 }, { ...order.tenggat[1], jumlah: 105 }],
  }));
  expect(at09.status).toBe(422);
  expect(await at09.json()).toEqual({ kode: "INPUT_TIDAK_VALID", mesin: ["TENGGAT_BUKAN_KELIPATAN_BATCH"] });
  expect((await daftarKotak(cookie)).pesanan).toHaveLength(4);
  const { idPesanan, idPenawaran } = await hasil<{ idPesanan: string; idPenawaran: string }>(
    await catat(req("pesanan", "POST", cookie, order)),
  );
  expect((await daftarKotak(cookie)).pesanan).toContainEqual(expect.objectContaining({ id: idPesanan, idPenawaran }));
  expect(await sql`select id from public.alokasi where pesanan_id = ${idPesanan}`).toHaveLength(0);
  expect(await hasil(await dasbor(req("dasbor?rentang=7", "GET", cookie)))).toMatchObject({ ditahan: 1 });
});
