import { tandaLaju } from "../../apps/web/server/cari/batas-laju";
import { GET as pemasokHttp } from "../../apps/web/app/api/penawaran/[id]/route";
import { COOKIE_AKUN, nilaiCookieAkun } from "@/server/akun/sesi";
import { POST as ubahHttp } from "@/app/api/demo/ubah-diam-diam/route";
import { POST as pulihkanHttp } from "@/app/api/demo/pulihkan/route";
import { POST as resetHttp } from "@/app/api/demo/reset/route";
import { NextRequest } from "next/server";
import { GET as ringkasanHttp } from "../../apps/web/app/api/b/[token]/route";
import { POST as responsHttp } from "../../apps/web/app/api/b/[token]/respons/route";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, it, expect, vi } from "vitest";
import postgres from "postgres";
import {
  terbitkan,
  cabut,
  bacaTabel,
  jawabMinimum,
  beriRespons,
  ringkasanPembeli,
  ringkasanPenawaran,
} from "../../apps/web/server/pembeli/layanan";
import { konfirmasi } from "../../apps/web/server/konfirmasi/transaksi";
import { ubahDiamDiam, verifikasiBukti } from "../../apps/web/server/bukti/verifikasi";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: () => sql }));
let sql: postgres.Sql;
const workspaces: string[] = [];
const kuotaHttp: string[] = [];
beforeAll(async () => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "");
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["127.0.0.1", "[::1]", "localhost"].includes(url.hostname) ||
    url.search
  )
    throw new Error("TEST_DATABASE_URL harus menunjuk ke PostgreSQL lokal");
  vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
  sql = postgres(url.href, { prepare: false, max: 6 });
  const [p] =
    await sql`select current_setting('server_version_num')::integer / 10000 as versi`;
  expect(p.versi).toBe(17);
});
afterAll(async () => {
  if (!sql) return;
  try {
    if (kuotaHttp.length)
      await sql`delete from batas_laju where kunci in ${sql(kuotaHttp)}`;
    for (const id of workspaces)
      await sql.begin(async (tx) => {
        await tx`set constraints public.kesepakatan_workspace_id_kid_workspace_fkey deferred`;
        await tx`delete from pengecualian_lembur where workspace_id=${id}`;
        await tx`delete from workspaces where demo and id=${id} and nama='Uji konfirmasi'`;
      });
  } finally {
    await sql.end();
    vi.unstubAllEnvs();
  }
});

// Pakai tanggal tetap kalender demo agar tes tetap berlaku setelah tanggal lomba.
// Semua mutasi skenario memakai workspace milik tes sendiri.
async function fixture(awal = "2026-11-30") {
  const ws = randomUUID(),
    seed = "20000000-0000-4000-8000-000000000001";
  await sql.begin(async (tx) => {
    await tx`insert into workspaces(id,nama,template_id,versi_template,demo)
      select ${ws},'Uji konfirmasi',template_id,versi_template,true from workspaces where id=${seed}`;
    await tx`insert into tahap(workspace_id,kunci,nama,urutan,satuan,lag_hari)
      select ${ws},kunci,nama,urutan,satuan,lag_hari from tahap where workspace_id=${seed}`;
    await tx`insert into kapasitas_harian(workspace_id,tahap_id,tanggal,jenis_hari,kapasitas_normal,cadangan,disahkan_pada)
      select ${ws},t.id,${awal}::date+(c.tanggal-date '2026-11-30'),c.jenis_hari,c.kapasitas_normal,c.cadangan,clock_timestamp()
      from kapasitas_harian c join tahap s on s.id=c.tahap_id join tahap t on t.workspace_id=${ws} and t.kunci=s.kunci
      where c.workspace_id=${seed} and c.tanggal between '2026-11-30' and '2026-12-04'`;
    await tx`insert into pengaturan_gangguan(workspace_id,tahap_id,delta,disahkan_pada)
      select ${ws},t.id,g.delta,clock_timestamp() from pengaturan_gangguan g join tahap s on s.id=g.tahap_id
      join tahap t on t.workspace_id=${ws} and t.kunci=s.kunci where g.workspace_id=${seed}`;
    await tx`insert into kebijakan_lembur(workspace_id,tahap_id,jam_per_hari,jam_per_minggu,unit_per_jam,tarif_jam_pertama,tarif_jam_berikutnya,aktif,disahkan_pada)
      select ${ws},t.id,jam_per_hari,jam_per_minggu,unit_per_jam,tarif_jam_pertama,tarif_jam_berikutnya,aktif,b.disahkan_pada
      from kebijakan_lembur b join tahap s on s.id=b.tahap_id join tahap t on t.workspace_id=${ws} and t.kunci=s.kunci where b.workspace_id=${seed}`;
  });
  workspaces.push(ws);
  const pesanan = async () => {
    const kode = randomUUID();
    const [p] =
      await sql`insert into pesanan(workspace_id,kode,label_pembeli,keluarga_produk,jumlah_total)
      values(${ws},${kode},'Contoh','tas',500) returning id`;
    const [n] =
      await sql`insert into penawaran(workspace_id,pesanan_id,versi,permintaan,versi_template,prasyarat_pada)
      select ${ws},${p.id},1,jsonb_set(n.permintaan,'{tenggat}',(
        select jsonb_agg(jsonb_set(t,'{tanggal}',to_jsonb((${awal}::date+((t->>'tanggal')::date-date '2026-11-30'))::text)) order by ord)
        from jsonb_array_elements(n.permintaan->'tenggat') with ordinality j(t,ord)
      )),1,(${awal}::date+1+time '07:00') at time zone 'Asia/Jakarta'
      from penawaran n join pesanan o on o.id=n.pesanan_id where o.workspace_id=${seed} and o.kode='k-demo' returning id`;
    return { id: String(n.id), pesanan: String(p.id) };
  };
  const lama = await pesanan();
  const [o] =
    await sql`insert into opsi_penawaran(workspace_id,penawaran_id,urutan,tenggat,kartu_bukti) values
    (${ws},${lama.id},1,'[]','{}') returning id`;
  const [j] =
    await sql`insert into kesepakatan(workspace_id,pesanan_id,penawaran_id,opsi_id)
    values(${ws},${lama.pesanan},${lama.id},${o.id}) returning id`;
  await sql`insert into alokasi(workspace_id,tahap_id,tanggal,pesanan_id,kesepakatan_id,jenis,jumlah)
    select ${ws},t.id,${awal}::date+(a.tanggal-date '2026-11-30'),${lama.pesanan},${j.id},a.jenis,a.jumlah
    from alokasi a join tahap s on s.id=a.tahap_id join tahap t on t.workspace_id=${ws} and t.kunci=s.kunci
    where a.workspace_id=${seed} and a.tanggal between '2026-11-30' and '2026-12-04'`;
  return { ws, awal, lama, pesanan };
}
async function pilih(id: string, urutan = 0) {
  const { token } = await terbitkan(sql, id, null);
  expect((await ringkasanPembeli(sql, token)).status).toBe("menunggu_jawaban");
  await expect(bacaTabel(sql, token)).rejects.toMatchObject({
    kode: "MINIMUM_DIPERLUKAN",
  });
  await jawabMinimum(sql, token, { minimum: 340, bertahap: true });
  const tabel = await bacaTabel(sql, token);
  expect(tabel.opsi[0].tenggat.map((t) => t.jumlah)).toEqual([360, 140]);
  const jawaban = {
    jenis: "pilih" as const,
    idOpsi: tabel.opsi[urutan].idOpsi,
    sidikJari: tabel.sidikJari,
  };
  const kunci = randomUUID();
  const [r, ulang] = await Promise.all([
    beriRespons(sql, token, kunci, jawaban),
    beriRespons(sql, token, kunci, jawaban),
  ]);
  expect(r).toEqual(ulang);
  await expect(
    beriRespons(sql, token, kunci, { jenis: "tolak", alasan: "uji" }),
  ).rejects.toMatchObject({ kode: "KUNCI_BERBEDA_ISI" });
  return { id, token, r };
}

async function kaitkanAkun(ws: string) {
  return sql.begin(async tx => {
    const [a] = await tx`insert into akun(email,sandi_hash) values(${randomUUID() + "@example.test"},'fixture') returning id`;
    await tx`update workspaces set demo=false, sesi_demo_id=null, akun_id=${a.id} where id=${ws}`;
    return String(a.id);
  });
}

it("tautan workspace akun mewajibkan token aktif dari minimum sampai konfirmasi", async () => {
  const [kalender] = await sql`select (date_trunc('week', now() at time zone 'Asia/Jakarta')::date + 7)::text as senin`;
  const f = await fixture(kalender.senin);
  const akun = await kaitkanAkun(f.ws);
  const { id } = await f.pesanan();
  const awal = await terbitkan(sql, id, akun);
  const { token } = await terbitkan(sql, id, akun);
  const minimum = { minimum: 340, bertahap: true };
  for (const salah of [awal.token, randomBytes(32).toString("base64url")]) {
    await expect(jawabMinimum(sql, salah, minimum)).rejects.toMatchObject({ kode: "TAUTAN_TIDAK_BERLAKU" });
  }
  await jawabMinimum(sql, token, minimum);
  const tabel = await bacaTabel(sql, token);
  const pilihan = { jenis: "pilih" as const, idOpsi: tabel.opsi[0].idOpsi, sidikJari: tabel.sidikJari };
  await expect(beriRespons(sql, awal.token, randomUUID(), pilihan)).rejects.toMatchObject({ kode: "TAUTAN_TIDAK_BERLAKU" });
  const r = await beriRespons(sql, token, randomUUID(), pilihan);
  await cabut(sql, id, akun);
  await expect(konfirmasi(sql, id, akun, randomUUID(), r)).rejects.toMatchObject({ kode: "AKSES_DITOLAK" });
  const baru = await terbitkan(sql, id, akun);
  await jawabMinimum(sql, baru.token, minimum);
  const opsi = await bacaTabel(sql, baru.token);
  const sah = await beriRespons(sql, baru.token, randomUUID(), { jenis: "pilih", idOpsi: opsi.opsi[0].idOpsi, sidikJari: opsi.sidikJari });
  await konfirmasi(sql, id, akun, randomUUID(), sah);
  expect((await ringkasanPembeli(sql, baru.token)).status).toBe("terkunci");
});

// Terbitkan bukti lewat alur demo, lalu jadikan fixture ini workspace akun.
// Dengan begitu uji guard kuitansi dan FK tetap independen dari pembacaan token akun.
async function akunDenganBukti() {
  const f = await fixture();
  const x = await pilih((await f.pesanan()).id, 2);
  const hasil = await konfirmasi(sql, x.id, null, randomUUID(), { ...x.r, atestasi: {
    sebagaiKepalaProduksi: true, persetujuanPekerja: true, upah: true, konsumsi: true, jumlahPekerja: 1,
  } });
  const akun = await kaitkanAkun(f.ws);
  const [bukti] = await sql`select hash_kuitansi as hash, kuitansi from kesepakatan where id=${hasil.idKesepakatan}`;
  expect(await verifikasiBukti(sql, bukti.hash)).toMatchObject({ status: "utuh", demo: false });
  return { ws: f.ws, akun, bukti };
}

it("rute ubah, pulihkan, dan reset demo menjaga kuitansi dan workspace akun", async () => {
  const { ws, akun, bukti } = await akunDenganBukti();
  const cookie = COOKIE_AKUN + "=" + nilaiCookieAkun(akun).nilai;
  for (const [nama, aksi, status, kode] of [
    ["ubah-diam-diam", ubahHttp, 404, "BUKTI_TIDAK_DITEMUKAN"], ["pulihkan", pulihkanHttp, 404, "BUKTI_TIDAK_DITEMUKAN"],
    ["reset", resetHttp, 403, "SESI_DEMO_DIPERLUKAN"],
  ] as const) {
    const req = new NextRequest("https://localhost/api/demo/" + nama, {
      method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ hash: bukti.hash }),
    });
    const respons = await aksi(req);
    expect(respons.status).toBe(status);
    expect(await respons.json()).toEqual({ kode });
    expect(await sql`select kuitansi from kesepakatan where workspace_id=${ws} and hash_kuitansi=${bukti.hash}`)
      .toEqual([{ kuitansi: bukti.kuitansi }]);
    expect(await sql`select id from workspaces where akun_id=${akun}`).toEqual([{ id: ws }]);
  }
});

// Belum ada fitur hapus akun. DELETE langsung ditolak FK seluruhnya (tanpa hapus sebagian);
// penghapusan manual wajib memakai prosedur transaksi di bawah (sama dengan hapusSesi demo).
it("hapus akun langsung ditolak utuh setelah Kunci Janji dan Bukti Sepakat", async () => {
  const { ws, akun } = await akunDenganBukti();
  await expect(sql`delete from akun where id=${akun}`).rejects.toMatchObject({ code: "23503" });
  expect(await sql`select id from workspaces where id=${ws} and akun_id=${akun}`).toHaveLength(1);
  expect((await sql`select 1 from kesepakatan where workspace_id=${ws}`).length).toBeGreaterThan(0);
});

it("hapus akun lewat prosedur transaksi setelah Kunci Janji, lembur, dan Bukti Sepakat", async () => {
  const { ws, akun } = await akunDenganBukti();
  expect((await sql`select 1 from pengecualian_lembur where workspace_id=${ws}`).length).toBeGreaterThan(0);
  expect((await sql`select 1 from kunci_workspace where workspace_id=${ws}`).length).toBeGreaterThan(0);
  await sql.begin(async tx => {
    await tx`select id from workspaces where akun_id=${akun} for update`;
    await tx`set constraints public.kesepakatan_workspace_id_kid_workspace_fkey deferred`;
    await tx`delete from pengecualian_lembur where workspace_id in (select id from workspaces where akun_id=${akun})`;
    await tx`delete from akun where id=${akun}`;
  });
  expect(await sql`select id from akun where id=${akun}`).toHaveLength(0);
  expect(await sql`select id from workspaces where id=${ws}`).toHaveLength(0);
  for (const tabel of ["kesepakatan", "kunci_workspace", "pengecualian_lembur", "alokasi", "penawaran", "pesanan", "tautan_pembeli", "tahap"]) {
    expect(await sql`select 1 from ${sql(tabel)} where workspace_id=${ws}`).toHaveLength(0);
  }
});

it("dua pesanan berebut kapasitas: tepat satu terkunci dan INV-8/9 serta AT-23 tetap benar", async () => {
  const f = await fixture();
  const bacaLama = () =>
    sql`select * from alokasi where pesanan_id=${f.lama.pesanan} order by id`;
  const lama = await bacaLama();
  expect(lama.length).toBeGreaterThan(0);
  const a = await pilih((await f.pesanan()).id),
    b = await pilih((await f.pesanan()).id);
  const permintaan = [a, b].map((x) => ({ ...x, kunci: randomUUID() }));
  const hasil = await Promise.allSettled(
    permintaan.map((x) => konfirmasi(sql, x.id, null, x.kunci, x.r)),
  );
  expect(hasil.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  const gagal = hasil.find((x) => x.status === "rejected");
  expect(gagal?.reason).toMatchObject({
    kode: "DATA_BERUBAH",
    opsi: expect.any(Array),
  });
  const i = hasil.findIndex((x) => x.status === "fulfilled"),
    x = permintaan[i],
    lain = permintaan[1 - i];
  const ulang = await konfirmasi(sql, x.id, null, x.kunci, x.r);
  expect(hasil[i]).toMatchObject({ value: ulang });
  await expect(
    konfirmasi(sql, x.id, null, x.kunci, { idRespons: randomUUID() }),
  ).rejects.toMatchObject({ kode: "KUNCI_BERBEDA_ISI" });
  await expect(
    konfirmasi(sql, x.id, null, randomUUID(), x.r),
  ).rejects.toMatchObject({ kode: "PENAWARAN_TIDAK_AKTIF" });
  expect(await bacaLama()).toEqual(lama);
  const cad =
    await sql`select jenis,jumlah from alokasi a join tahap t on t.id=a.tahap_id
    where a.kesepakatan_id=${ulang.idKesepakatan} and t.kunci='jahit' and tanggal=${f.awal}::date+4 order by jenis`;
  expect([...cad]).toEqual([
    { jenis: "cadangan_pemulihan", jumlah: 40 },
    { jenis: "normal", jumlah: 100 },
  ]);
  expect((await ringkasanPembeli(sql, x.token)).status).toBe("terkunci");
  expect((await ringkasanPenawaran(sql, x.id, null)).kesepakatan).toMatchObject({
    ...ulang,
    bukti: { hash: expect.stringMatching(/^[0-9a-f]{64}$/) },
  });
  expect((await bacaTabel(sql, lain.token)).opsi).toEqual(gagal?.reason.opsi);
});

it("perubahan kapasitas memperbarui opsi pada tautan sama; jawaban lama diarsipkan", async () => {
  const f = await fixture(),
    x = await pilih((await f.pesanan()).id);
  await sql`update kapasitas_harian c set kapasitas_normal=kapasitas_normal-40 from tahap t where t.id=c.tahap_id
    and c.workspace_id=${f.ws} and c.tanggal=${f.awal}::date+4 and t.kunci='jahit'`;
  await expect(
    konfirmasi(sql, x.id, null, randomUUID(), x.r),
  ).rejects.toMatchObject({ kode: "DATA_BERUBAH" });
  const t = await bacaTabel(sql, x.token);
  expect(t.opsi[0].tenggat.map((q) => q.jumlah)).toEqual([400, 100]);
  const baru = await beriRespons(sql, x.token, randomUUID(), {
    jenis: "pilih",
    idOpsi: t.opsi[0].idOpsi,
    sidikJari: t.sidikJari,
  });
  await expect(
    konfirmasi(sql, x.id, null, randomUUID(), x.r),
  ).rejects.toMatchObject({ kode: "AKSES_DITOLAK" });
  await expect(
    konfirmasi(sql, x.id, null, randomUUID(), baru),
  ).resolves.toHaveProperty("idKesepakatan");
});

it("opsi C memerlukan atestasi; persetujuan yang lengkap menyimpan 2 jam dan Rp150.000", async () => {
  const f = await fixture(),
    x = await pilih((await f.pesanan()).id, 2);
  const kunci = randomUUID();
  await expect(konfirmasi(sql, x.id, null, kunci, x.r)).rejects.toMatchObject({
    kode: "ATESTASI_DIPERLUKAN",
  });
  expect(
    (await sql`select id from kesepakatan where penawaran_id=${x.id}`).length,
  ).toBe(0);
  const atestasi = {
    sebagaiKepalaProduksi: true,
    persetujuanPekerja: true,
    upah: true,
    konsumsi: false,
    jumlahPekerja: 2,
  } as const;
  const hasil = await konfirmasi(sql, x.id, null, kunci, { ...x.r, atestasi });
  expect([
    ...(await sql`select jam,biaya from pengecualian_lembur where kesepakatan_id=${hasil.idKesepakatan}`),
  ]).toEqual([{ jam: 2, biaya: 150000 }]);
});

it("token salah, dicabut, dan kedaluwarsa memberi galat yang sama; akses non-demo dan lintas sesi ditolak", async () => {
  const f = await fixture(),
    { id } = await f.pesanan();
  const { token } = await terbitkan(sql, id, null);
  await sql`update tautan_pembeli set kedaluwarsa_pada=now()-interval '1 second' where penawaran_id=${id}`;
  await expect(bacaTabel(sql, token)).rejects.toMatchObject({
    kode: "TAUTAN_TIDAK_BERLAKU",
    status: 404,
  });
  const baru = await terbitkan(sql, id, null);
  await cabut(sql, id, null);
  for (const salah of [
    token,
    baru.token,
    randomBytes(32).toString("base64url"),
  ]) {
    await expect(ringkasanPembeli(sql, salah)).rejects.toMatchObject({
      kode: "TAUTAN_TIDAK_BERLAKU",
      status: 404,
    });
    await expect(
      jawabMinimum(sql, salah, { minimum: 340, bertahap: true }),
    ).rejects.toMatchObject({ kode: "TAUTAN_TIDAK_BERLAKU" });
    await expect(
      beriRespons(sql, salah, randomUUID(), { jenis: "tolak", alasan: "uji" }),
    ).rejects.toMatchObject({ kode: "TAUTAN_TIDAK_BERLAKU" });
  }
  const sesi = randomUUID();
  await sql`update workspaces set sesi_demo_id=${sesi} where id=${f.ws}`;
  await expect(terbitkan(sql, id, null)).rejects.toMatchObject({
    kode: "AKSES_DITOLAK",
  });
  const alamat = "http://localhost/api/penawaran/" + id;
  const akses = (nilai: string) =>
    pemasokHttp(
      new NextRequest(alamat, {
        headers: { cookie: "__Host-sepakat-sesi-demo=" + nilai },
      }),
      { params: Promise.resolve({ id }) },
    );
  expect((await akses(sesi)).status).toBe(403);
  const tanda = createHmac("sha256", process.env.RATE_LIMIT_SECRET!)
    .update("sesi-demo\0" + sesi)
    .digest("hex");
  expect((await akses(sesi + "." + tanda)).status).toBe(200);
  await expect(cabut(sql, id, randomUUID())).rejects.toMatchObject({
    kode: "AKSES_DITOLAK",
  });
  await sql`update workspaces set demo=false,sesi_demo_id=null where id=${f.ws}`;
  try {
    await expect(terbitkan(sql, id, null)).rejects.toMatchObject({
      kode: "AKSES_DITOLAK",
    });
  } finally {
    await sql`update workspaces set demo=true where id=${f.ws}`;
  }
});
it("ringkasan HTTP tertutup cache dan simulasi sebelum minimum; respons mensyaratkan Idempotency-Key", async () => {
  const f = await fixture(),
    { id } = await f.pesanan(),
    { token } = await terbitkan(sql, id, null);
  kuotaHttp.push(
    tandaLaju("kuota", "pembeli/bersama"),
    tandaLaju("kuota", "bersama/" + token),
  );
  const url = "http://localhost/api/b/" + token,
    ctx = { params: Promise.resolve({ token }) };
  const res = await ringkasanHttp(new NextRequest(url), ctx);
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect(res.headers.get("referrer-policy")).toBe("no-referrer");
  const summary = await res.json();
  expect(Object.keys(summary).sort()).toEqual([
    "berlakuSampai",
    "bolehBertahap",
    "bukti",
    "jumlah",
    "minimumTercatat",
    "namaUsaha",
    "produk",
    "satuan",
    "status",
    "tenggatDiminta",
  ]);
  const post = await responsHttp(
    new NextRequest(url + "/respons", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jenis: "tolak", alasan: "uji" }),
    }),
    ctx,
  );
  expect(post.status).toBe(422);
  expect(await post.json()).toEqual({ kode: "INPUT_TIDAK_VALID" });
});

it("revisi hanya mengganti reservasi sejak hari ini dan mempertahankan komitmen sebelum revisi lolos", async () => {
  const f = await fixture(),
    awal = await f.pesanan(),
    x = await pilih(awal.id);
  const lama = await konfirmasi(sql, awal.id, null, randomUUID(), x.r);
  const [masaLalu] =
    await sql`insert into alokasi(workspace_id,pesanan_id,kesepakatan_id,tahap_id,tanggal,jenis,jumlah)
    select ${f.ws},${awal.pesanan},${lama.idKesepakatan},id,date '2026-11-25','normal',1
    from tahap where workspace_id=${f.ws} and urutan=1 returning id`;
  const [revisi] =
    await sql`insert into penawaran(workspace_id,pesanan_id,versi,permintaan,versi_template,prasyarat_pada)
    select workspace_id,pesanan_id,2,permintaan,versi_template,prasyarat_pada from penawaran where id=${awal.id} returning id`;
  const pilihRevisi = await pilih(revisi.id, 2);
  await expect(
    konfirmasi(sql, revisi.id, null, randomUUID(), pilihRevisi.r),
  ).rejects.toMatchObject({ kode: "ATESTASI_DIPERLUKAN" });
  expect(
    (
      await sql`select id from alokasi where kesepakatan_id=${lama.idKesepakatan}`
    ).length,
  ).toBeGreaterThan(1);
  const tabel = await bacaTabel(sql, pilihRevisi.token);
  const respons = await beriRespons(sql, pilihRevisi.token, randomUUID(), {
    jenis: "pilih",
    idOpsi: tabel.opsi[0].idOpsi,
    sidikJari: tabel.sidikJari,
  });
  await konfirmasi(sql, revisi.id, null, randomUUID(), respons);
  expect([
    ...(await sql`select id from alokasi where kesepakatan_id=${lama.idKesepakatan}`),
  ]).toEqual([{ id: masaLalu.id }]);
  expect(
    (
      await sql`select status from kesepakatan where id=${lama.idKesepakatan}`
    )[0].status,
  ).toBe("diganti");
});

// Pilihan opsi pertama tanpa menebak angka (dipakai saat kapasitas sudah berubah oleh janji lain).
async function pilihPertama(id: string) {
  const { token } = await terbitkan(sql, id, null);
  await jawabMinimum(sql, token, { minimum: 340, bertahap: true });
  const tabel = await bacaTabel(sql, token);
  const r = await beriRespons(sql, token, randomUUID(), { jenis: "pilih", idOpsi: tabel.opsi[0].idOpsi, sidikJari: tabel.sidikJari });
  return { id, r };
}

it("Bukti Sepakat: kuitansi bertanda tangan, rantai berurutan, verifikasi publik minimal, ubah diam-diam ketahuan (FR-PROOF-01..04)", async () => {
  const f = await fixture();
  const a = await pilih((await f.pesanan()).id);
  const ja = await konfirmasi(sql, a.id, null, randomUUID(), a.r);
  const [ka] = await sql`select hash_kuitansi, hash_sebelumnya, kid_workspace, tanda_pemasok from kesepakatan where id=${ja.idKesepakatan}`;
  expect(ka.hash_kuitansi).toMatch(/^[0-9a-f]{64}$/);
  expect(ka.hash_sebelumnya).toBeNull();
  expect(ka.tanda_pemasok).toBeTruthy();

  // Tambah kapasitas agar pesanan kedua juga bisa dikunci di workspace yang sama (rantai sama).
  await sql`update kapasitas_harian set kapasitas_normal = kapasitas_normal + 1000 where workspace_id=${f.ws} and jenis_hari='kerja'`;
  const b = await pilihPertama((await f.pesanan()).id);
  const jb = await konfirmasi(sql, b.id, null, randomUUID(), b.r);
  const [kb] = await sql`select hash_kuitansi, hash_sebelumnya, kid_workspace from kesepakatan where id=${jb.idKesepakatan}`;
  expect(kb.hash_sebelumnya).toBe(ka.hash_kuitansi);
  expect(kb.kid_workspace).toBe(ka.kid_workspace);

  const v = await verifikasiBukti(sql, kb.hash_kuitansi);
  expect(v).toMatchObject({ status: "utuh", tandaPemasokSah: true, rantaiUtuh: true, tandaPembeli: "tidak_ada", demo: true });
  expect(v.sidikJari8).toBe(String(kb.hash_kuitansi).slice(0, 8).toUpperCase());
  const teks = JSON.stringify(v);
  for (const terlarang of [ka.hash_kuitansi, jb.idKesepakatan, b.id, "Contoh", "hashSebelumnya", "kontak"]) expect(teks).not.toContain(String(terlarang));

  // R-01 #1: induk dirusak diam-diam → bukti anak ikut "berubah" karena rantai ditelusuri sampai akar.
  await sql`update kesepakatan set kuitansi = jsonb_set(kuitansi, '{satuan}', '"pcs"') where hash_kuitansi=${ka.hash_kuitansi}`;
  expect(await verifikasiBukti(sql, kb.hash_kuitansi)).toMatchObject({ status: "berubah", hashCocok: true, tandaPemasokSah: true, rantaiUtuh: false });
  await sql`update kesepakatan set kuitansi = jsonb_set(kuitansi, '{satuan}', '"tas"') where hash_kuitansi=${ka.hash_kuitansi}`;
  expect(await verifikasiBukti(sql, kb.hash_kuitansi)).toMatchObject({ status: "utuh", rantaiUtuh: true });

  // R-01 #2 / NFR-S-08: ubah diam-diam hanya di salinan sesi demo; seed dan workspace tanpa sesi ditolak.
  await expect(sql.begin((tx) => ubahDiamDiam(tx, f.ws, true, kb.hash_kuitansi))).rejects.toMatchObject({ kode: "BUKTI_TIDAK_DITEMUKAN" });
  await expect(sql.begin((tx) => ubahDiamDiam(tx, "20000000-0000-4000-8000-000000000001", true, kb.hash_kuitansi))).rejects.toMatchObject({ kode: "BUKTI_TIDAK_DITEMUKAN" });
  await sql`update workspaces set sesi_demo_id = gen_random_uuid() where id=${f.ws}`;

  // FR-PROOF-04: ubah isi bukti yang dibuka tanpa memperbarui hash → berubah; ubah lagi tidak menumpuk; pulihkan → utuh.
  await sql.begin((tx) => ubahDiamDiam(tx, f.ws, true, kb.hash_kuitansi));
  expect(await verifikasiBukti(sql, kb.hash_kuitansi)).toMatchObject({ status: "berubah", hashCocok: false, tandaPemasokSah: false });
  expect(await verifikasiBukti(sql, ka.hash_kuitansi)).toMatchObject({ status: "utuh" });
  await sql.begin((tx) => ubahDiamDiam(tx, f.ws, true, kb.hash_kuitansi));
  await sql.begin((tx) => ubahDiamDiam(tx, f.ws, false, kb.hash_kuitansi));
  expect(await verifikasiBukti(sql, kb.hash_kuitansi)).toMatchObject({ status: "utuh", tandaPemasokSah: true });

  // R-01 #3: DB menolak cabang rantai (anak kedua dari induk yang sama).
  await expect(sql`update kesepakatan set hash_sebelumnya=${ka.hash_kuitansi} where id=${ja.idKesepakatan}`).rejects.toThrow();

  await expect(verifikasiBukti(sql, "0".repeat(64))).rejects.toMatchObject({ kode: "BUKTI_TIDAK_DITEMUKAN" });
  await expect(verifikasiBukti(sql, "bukan-hash")).rejects.toMatchObject({ kode: "BUKTI_TIDAK_DITEMUKAN" });
});
