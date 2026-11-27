import { existsSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { GET as ringkasanHttp } from "../../apps/web/app/api/b/[token]/route";
import { POST as responsHttp } from "../../apps/web/app/api/b/[token]/respons/route";
import { GET as pemasokHttp } from "../../apps/web/app/api/penawaran/[id]/route";
import { GET as ujiHttp } from "../../apps/web/app/api/penawaran/[id]/uji/route";
import { POST as tautanHttp, DELETE as cabutHttp } from "../../apps/web/app/api/penawaran/[id]/tautan/route";
import { POST as konfirmasiHttp } from "../../apps/web/app/api/penawaran/[id]/konfirmasi/route";
import { COOKIE_AKUN, nilaiCookieAkun } from "@/server/akun/sesi";
import { akunPembeli, idAkunPembeli } from "./pembeli-uji";
import { verifikasiBukti } from "../../apps/web/server/bukti/verifikasi";
import { tandaLaju } from "../../apps/web/server/cari/batas-laju";
import { HARI_DEMO, WORKSPACE_DEMO } from "../../apps/web/server/demo/konstanta";
import { konfirmasi } from "../../apps/web/server/konfirmasi/transaksi";
import {
  bacaTabel,
  beriRespons,
  cabut,
  jawabMinimum,
  ringkasanPembeli,
  ringkasanPenawaran,
  terbitkan,
} from "../../apps/web/server/pembeli/layanan";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: () => sql }));
let sql: postgres.Sql;
const akunUji: string[] = [];
const kuotaHttp: string[] = [];

let pembeli = "";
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
  pembeli = await idAkunPembeli(sql);
  const [p] =
    await sql`select current_setting('server_version_num')::integer / 10000 as versi`;
  expect(p.versi).toBe(17);
});

afterAll(async () => {
  if (!sql) return;
  try {
    if (kuotaHttp.length)
      await sql`delete from batas_laju where kunci in ${sql(kuotaHttp)}`;
    for (const idAkun of akunUji) {
      await sql.begin(async (tx) => {
        await tx`select id from workspaces where akun_id = ${idAkun} for update`;
        await tx`set constraints public.kesepakatan_workspace_id_kid_workspace_fkey deferred`;
        await tx`delete from pengecualian_lembur where workspace_id in (select id from workspaces where akun_id = ${idAkun})`;
        await tx`delete from akun where id = ${idAkun}`;
      });
    }
  } finally {
    await sql.end();
    vi.unstubAllEnvs();
  }
});

// Pakai workspace akun nyata dengan hari_tetap = 2026-11-27 agar seluruh tes AT/INV deterministik kapan pun dijalankan.
async function fixture(awal = "2026-11-30", hariTetap = HARI_DEMO) {
  const ws = randomUUID();
  let akun = "";
  await sql.begin(async (tx) => {
    const [a] = await tx<{ id: string }[]>`
      insert into akun(email, sandi_hash) values (${randomUUID() + "@example.test"}, 'fixture') returning id
    `;
    akun = a.id;
    await tx`insert into workspaces(id, nama, template_id, versi_template, demo, akun_id, hari_tetap)
      select ${ws}, 'Uji konfirmasi', template_id, versi_template, false, ${akun}, ${hariTetap}::date
      from workspaces where id = ${WORKSPACE_DEMO}`;
    await tx`insert into tahap(workspace_id, kunci, nama, urutan, satuan, lag_hari)
      select ${ws}, kunci, nama, urutan, satuan, lag_hari from tahap where workspace_id = ${WORKSPACE_DEMO}`;
    await tx`insert into kapasitas_harian(workspace_id, tahap_id, tanggal, jenis_hari, kapasitas_normal, cadangan, disahkan_pada)
      select ${ws}, t.id, ${awal}::date + (c.tanggal - date '2026-11-30'), c.jenis_hari, c.kapasitas_normal, c.cadangan, clock_timestamp()
      from kapasitas_harian c join tahap s on s.id = c.tahap_id join tahap t on t.workspace_id = ${ws} and t.kunci = s.kunci
      where c.workspace_id = ${WORKSPACE_DEMO} and c.tanggal between '2026-11-30' and '2026-12-04'`;
    await tx`insert into pengaturan_gangguan(workspace_id, tahap_id, delta, disahkan_pada)
      select ${ws}, t.id, g.delta, clock_timestamp() from pengaturan_gangguan g join tahap s on s.id = g.tahap_id
      join tahap t on t.workspace_id = ${ws} and t.kunci = s.kunci where g.workspace_id = ${WORKSPACE_DEMO}`;
    await tx`insert into kebijakan_lembur(workspace_id, tahap_id, jam_per_hari, jam_per_minggu, unit_per_jam, tarif_jam_pertama, tarif_jam_berikutnya, aktif, disahkan_pada)
      select ${ws}, t.id, jam_per_hari, jam_per_minggu, unit_per_jam, tarif_jam_pertama, tarif_jam_berikutnya, aktif, b.disahkan_pada
      from kebijakan_lembur b join tahap s on s.id = b.tahap_id join tahap t on t.workspace_id = ${ws} and t.kunci = s.kunci where b.workspace_id = ${WORKSPACE_DEMO}`;
  });
  akunUji.push(akun);
  const pesanan = async () => {
    const kode = randomUUID();
    const [p] = await sql`
      insert into pesanan(workspace_id, kode, label_pembeli, keluarga_produk, jumlah_total)
      values(${ws}, ${kode}, 'Contoh', 'tas', 500) returning id
    `;
    const [n] = await sql`
      insert into penawaran(workspace_id, pesanan_id, versi, permintaan, versi_template, prasyarat_pada)
      select ${ws}, ${p.id}, 1, jsonb_set(n.permintaan, '{tenggat}', (
        select jsonb_agg(jsonb_set(t, '{tanggal}', to_jsonb((${awal}::date + ((t->>'tanggal')::date - date '2026-11-30'))::text)) order by ord)
        from jsonb_array_elements(n.permintaan->'tenggat') with ordinality j(t, ord)
      )), 1, (${awal}::date + 1 + time '07:00') at time zone 'Asia/Jakarta'
      from penawaran n join pesanan o on o.id = n.pesanan_id where o.workspace_id = ${WORKSPACE_DEMO} and o.kode = 'k-demo' returning id
    `;
    return { id: String(n.id), pesanan: String(p.id) };
  };
  const lama = await pesanan();
  const [o] = await sql`
    insert into opsi_penawaran(workspace_id, penawaran_id, urutan, tenggat, kartu_bukti)
    values(${ws}, ${lama.id}, 1, '[]', '{}') returning id
  `;
  const [j] = await sql`
    insert into kesepakatan(workspace_id, pesanan_id, penawaran_id, opsi_id)
    values(${ws}, ${lama.pesanan}, ${lama.id}, ${o.id}) returning id
  `;
  await sql`
    insert into alokasi(workspace_id, tahap_id, tanggal, pesanan_id, kesepakatan_id, jenis, jumlah)
    select ${ws}, t.id, ${awal}::date + (a.tanggal - date '2026-11-30'), ${lama.pesanan}, ${j.id}, a.jenis, a.jumlah
    from alokasi a join tahap s on s.id = a.tahap_id join tahap t on t.workspace_id = ${ws} and t.kunci = s.kunci
    where a.workspace_id = ${WORKSPACE_DEMO} and a.tanggal between '2026-11-30' and '2026-12-04'
  `;
  return { ws, akun, cookie: `${COOKIE_AKUN}=${nilaiCookieAkun(akun).nilai}`, awal, lama, pesanan };
}

async function pilih(id: string, akun: string, urutan = 0) {
  const { token } = await terbitkan(sql, id, akun);
  expect((await ringkasanPembeli(sql, token)).status).toBe("menunggu_jawaban");
  await expect(bacaTabel(sql, token, pembeli)).rejects.toMatchObject({ kode: "MINIMUM_DIPERLUKAN" });
  await jawabMinimum(sql, token, { minimum: 340, bertahap: true }, pembeli);
  const tabel = await bacaTabel(sql, token, pembeli);
  expect(tabel.opsi[0].tenggat.map((t) => t.jumlah)).toEqual([360, 140]);
  const jawaban = {
    jenis: "pilih" as const,
    idOpsi: tabel.opsi[urutan].idOpsi,
    sidikJari: tabel.sidikJari,
  };
  const kunci = randomUUID();
  const [r, ulang] = await Promise.all([
    beriRespons(sql, token, kunci, jawaban, pembeli),
    beriRespons(sql, token, kunci, jawaban, pembeli),
  ]);
  expect(r).toEqual(ulang);
  await expect(
    beriRespons(sql, token, kunci, { jenis: "tolak", alasan: "uji" }, pembeli),
  ).rejects.toMatchObject({ kode: "KUNCI_BERBEDA_ISI" });
  return { id, token, r };
}

async function akunDenganBukti() {
  const f = await fixture();
  const x = await pilih((await f.pesanan()).id, f.akun, 2);
  const hasil = await konfirmasi(sql, x.id, f.akun, randomUUID(), {
    ...x.r,
    atestasi: {
      sebagaiKepalaProduksi: true,
      persetujuanPekerja: true,
      upah: true,
      konsumsi: true,
      jumlahPekerja: 1,
    },
  });
  const [bukti] = await sql`select hash_kuitansi as hash, kuitansi from kesepakatan where id = ${hasil.idKesepakatan}`;
  expect(await verifikasiBukti(sql, bukti.hash)).toMatchObject({ status: "utuh", demo: false });
  return { ws: f.ws, akun: f.akun, bukti };
}

it("tautan workspace akun mewajibkan token aktif dari minimum sampai konfirmasi", async () => {
  const f = await fixture();
  const { id } = await f.pesanan();
  const awal = await terbitkan(sql, id, f.akun);
  const { token } = await terbitkan(sql, id, f.akun);
  const minimum = { minimum: 340, bertahap: true };
  for (const salah of [awal.token, randomBytes(32).toString("base64url")]) {
    await expect(jawabMinimum(sql, salah, minimum, pembeli)).rejects.toMatchObject({ kode: "TAUTAN_TIDAK_BERLAKU" });
  }
  await jawabMinimum(sql, token, minimum, pembeli);
  const tabel = await bacaTabel(sql, token, pembeli);
  const pilihan = { jenis: "pilih" as const, idOpsi: tabel.opsi[0].idOpsi, sidikJari: tabel.sidikJari };
  await expect(beriRespons(sql, awal.token, randomUUID(), pilihan, pembeli)).rejects.toMatchObject({ kode: "TAUTAN_TIDAK_BERLAKU" });
  const r = await beriRespons(sql, token, randomUUID(), pilihan, pembeli);
  await cabut(sql, id, f.akun);
  await expect(konfirmasi(sql, id, f.akun, randomUUID(), r)).rejects.toMatchObject({ kode: "AKSES_DITOLAK" });
  const baru = await terbitkan(sql, id, f.akun);
  await jawabMinimum(sql, baru.token, minimum, pembeli);
  const opsi = await bacaTabel(sql, baru.token, pembeli);
  const sah = await beriRespons(sql, baru.token, randomUUID(), {
    jenis: "pilih",
    idOpsi: opsi.opsi[0].idOpsi,
    sidikJari: opsi.sidikJari,
  }, pembeli);
  await konfirmasi(sql, id, f.akun, randomUUID(), sah);
  expect((await ringkasanPembeli(sql, baru.token)).status).toBe("terkunci");
});

it("rute /api/demo/* sudah dihapus seluruhnya (D-18)", () => {
  for (const berkas of [
    "apps/web/app/api/demo/mulai/route.ts",
    "apps/web/app/api/demo/reset/route.ts",
    "apps/web/app/api/demo/ubah-diam-diam/route.ts",
    "apps/web/app/api/demo/pulihkan/route.ts",
    "apps/web/server/demo/sesi.ts",
    "apps/web/server/demo/http.ts",
  ]) {
    expect(existsSync(new URL("../../" + berkas, import.meta.url)), berkas).toBe(false);
  }
});

it("hapus akun langsung ditolak utuh setelah Kunci Janji dan Bukti Sepakat", async () => {
  const { ws, akun } = await akunDenganBukti();
  await expect(sql`delete from akun where id = ${akun}`).rejects.toMatchObject({ code: "23503" });
  expect(await sql`select id from workspaces where id = ${ws} and akun_id = ${akun}`).toHaveLength(1);
  expect((await sql`select 1 from kesepakatan where workspace_id = ${ws}`).length).toBeGreaterThan(0);
});

it("hapus akun lewat prosedur transaksi setelah Kunci Janji, lembur, dan Bukti Sepakat", async () => {
  const { ws, akun } = await akunDenganBukti();
  expect((await sql`select 1 from pengecualian_lembur where workspace_id = ${ws}`).length).toBeGreaterThan(0);
  expect((await sql`select 1 from kunci_workspace where workspace_id = ${ws}`).length).toBeGreaterThan(0);
  await sql.begin(async (tx) => {
    await tx`select id from workspaces where akun_id = ${akun} for update`;
    await tx`set constraints public.kesepakatan_workspace_id_kid_workspace_fkey deferred`;
    await tx`delete from pengecualian_lembur where workspace_id in (select id from workspaces where akun_id = ${akun})`;
    await tx`delete from akun where id = ${akun}`;
  });
  expect(await sql`select id from akun where id = ${akun}`).toHaveLength(0);
  expect(await sql`select id from workspaces where id = ${ws}`).toHaveLength(0);
  for (const tabel of ["kesepakatan", "kunci_workspace", "pengecualian_lembur", "alokasi", "penawaran", "pesanan", "tautan_pembeli", "tahap"]) {
    expect(await sql`select 1 from ${sql(tabel)} where workspace_id = ${ws}`).toHaveLength(0);
  }
});

it("dua pesanan berebut kapasitas: tepat satu terkunci dan INV-8/9 serta AT-23 tetap benar", async () => {
  const f = await fixture();
  const bacaLama = () => sql`select * from alokasi where pesanan_id = ${f.lama.pesanan} order by id`;
  const lama = await bacaLama();
  expect(lama.length).toBeGreaterThan(0);
  const a = await pilih((await f.pesanan()).id, f.akun);
  const b = await pilih((await f.pesanan()).id, f.akun);
  const permintaan = [a, b].map((x) => ({ ...x, kunci: randomUUID() }));
  const hasil = await Promise.allSettled(
    permintaan.map((x) => konfirmasi(sql, x.id, f.akun, x.kunci, x.r)),
  );
  expect(hasil.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  const gagal = hasil.find((x) => x.status === "rejected");
  expect(gagal?.reason).toMatchObject({ kode: "DATA_BERUBAH", opsi: expect.any(Array) });
  const i = hasil.findIndex((x) => x.status === "fulfilled");
  const x = permintaan[i];
  const lain = permintaan[1 - i];
  const ulang = await konfirmasi(sql, x.id, f.akun, x.kunci, x.r);
  expect(hasil[i]).toMatchObject({ value: ulang });
  await expect(
    konfirmasi(sql, x.id, f.akun, x.kunci, { idRespons: randomUUID() }),
  ).rejects.toMatchObject({ kode: "KUNCI_BERBEDA_ISI" });
  await expect(
    konfirmasi(sql, x.id, f.akun, randomUUID(), x.r),
  ).rejects.toMatchObject({ kode: "PENAWARAN_TIDAK_AKTIF" });
  expect(await bacaLama()).toEqual(lama);
  const cad = await sql`
    select jenis, jumlah from alokasi a join tahap t on t.id = a.tahap_id
    where a.kesepakatan_id = ${ulang.idKesepakatan} and t.kunci = 'jahit' and tanggal = ${f.awal}::date + 4 order by jenis
  `;
  expect([...cad]).toEqual([
    { jenis: "cadangan_pemulihan", jumlah: 40 },
    { jenis: "normal", jumlah: 100 },
  ]);
  expect((await ringkasanPembeli(sql, x.token)).status).toBe("terkunci");
  expect((await ringkasanPenawaran(sql, x.id, f.akun)).kesepakatan).toMatchObject({
    ...ulang,
    bukti: { hash: expect.stringMatching(/^[0-9a-f]{64}$/) },
  });
  expect((await bacaTabel(sql, lain.token, pembeli)).opsi).toEqual(gagal?.reason.opsi);
});

it("perubahan kapasitas memperbarui opsi pada tautan sama; jawaban lama diarsipkan", async () => {
  const f = await fixture();
  const x = await pilih((await f.pesanan()).id, f.akun);
  await sql`
    update kapasitas_harian c set kapasitas_normal = kapasitas_normal - 40 from tahap t where t.id = c.tahap_id
      and c.workspace_id = ${f.ws} and c.tanggal = ${f.awal}::date + 4 and t.kunci = 'jahit'
  `;
  await expect(konfirmasi(sql, x.id, f.akun, randomUUID(), x.r)).rejects.toMatchObject({ kode: "DATA_BERUBAH" });
  const t = await bacaTabel(sql, x.token, pembeli);
  expect(t.opsi[0].tenggat.map((q) => q.jumlah)).toEqual([400, 100]);
  const baru = await beriRespons(sql, x.token, randomUUID(), {
    jenis: "pilih",
    idOpsi: t.opsi[0].idOpsi,
    sidikJari: t.sidikJari,
  }, pembeli);
  await expect(konfirmasi(sql, x.id, f.akun, randomUUID(), x.r)).rejects.toMatchObject({ kode: "AKSES_DITOLAK" });
  await expect(konfirmasi(sql, x.id, f.akun, randomUUID(), baru)).resolves.toHaveProperty("idKesepakatan");
});

it("opsi C memerlukan atestasi; persetujuan yang lengkap menyimpan 2 jam dan Rp150.000", async () => {
  const f = await fixture();
  const x = await pilih((await f.pesanan()).id, f.akun, 2);
  const kunci = randomUUID();
  await expect(konfirmasi(sql, x.id, f.akun, kunci, x.r)).rejects.toMatchObject({ kode: "ATESTASI_DIPERLUKAN" });
  expect((await sql`select id from kesepakatan where penawaran_id = ${x.id}`).length).toBe(0);
  const atestasi = {
    sebagaiKepalaProduksi: true,
    persetujuanPekerja: true,
    upah: true,
    konsumsi: false,
    jumlahPekerja: 2,
  } as const;
  const hasil = await konfirmasi(sql, x.id, f.akun, kunci, { ...x.r, atestasi });
  expect([
    ...(await sql`select jam, biaya from pengecualian_lembur where kesepakatan_id = ${hasil.idKesepakatan}`),
  ]).toEqual([{ jam: 2, biaya: 150000 }]);
});

it("token salah, dicabut, kedaluwarsa, atau milik workspace tanpa akun ditolak; isolasi lintas akun ditegakkan di semua rute penawaran", async () => {
  const f = await fixture();
  const lain = await fixture();
  const { id } = await f.pesanan();
  const { token } = await terbitkan(sql, id, f.akun);
  await sql`update tautan_pembeli set kedaluwarsa_pada = now() - interval '1 second' where penawaran_id = ${id}`;
  await expect(bacaTabel(sql, token, pembeli)).rejects.toMatchObject({ kode: "TAUTAN_TIDAK_BERLAKU", status: 404 });

  const baru = await terbitkan(sql, id, f.akun);
  await cabut(sql, id, f.akun);
  for (const salah of [token, baru.token, randomBytes(32).toString("base64url")]) {
    await expect(ringkasanPembeli(sql, salah)).rejects.toMatchObject({ kode: "TAUTAN_TIDAK_BERLAKU", status: 404 });
    await expect(jawabMinimum(sql, salah, { minimum: 340, bertahap: true }, pembeli)).rejects.toMatchObject({ kode: "TAUTAN_TIDAK_BERLAKU" });
    await expect(beriRespons(sql, salah, randomUUID(), { jenis: "tolak", alasan: "uji" }, pembeli)).rejects.toMatchObject({ kode: "TAUTAN_TIDAK_BERLAKU" });
  }

  // Isolasi penuh akun B terhadap penawaran akun A (baca, uji, terbitkan, cabut, konfirmasi) + tanpa cookie -> 401.
  const aktif = await pilih(id, f.akun);
  const ctx = { params: Promise.resolve({ id }) };
  const reqB = (url: string, method = "GET", body?: unknown) => new NextRequest("https://localhost/api/penawaran/" + id + url, {
    method,
    headers: {
      cookie: lain.cookie,
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(method === "POST" ? { "Idempotency-Key": randomUUID() } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const r of [
    await pemasokHttp(reqB(""), ctx),
    await ujiHttp(reqB("/uji"), ctx),
    await tautanHttp(reqB("/tautan", "POST"), ctx),
    await cabutHttp(reqB("/tautan", "DELETE"), ctx),
    await konfirmasiHttp(reqB("/konfirmasi", "POST", aktif.r), ctx),
  ]) {
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ kode: "AKSES_DITOLAK" });
  }

  // Review §5.6 #6e: permintaan tanpa akun ke rute penawaran (termasuk id bukan UUID) wajib 401 MASUK_DIPERLUKAN.
  for (const idCek of [id, "bukan-uuid"]) {
    const r = await pemasokHttp(new NextRequest("https://localhost/api/penawaran/" + idCek), { params: Promise.resolve({ id: idCek }) });
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ kode: "MASUK_DIPERLUKAN" });
  }

  // Pemilik sah mendapat 200.
  expect((await pemasokHttp(new NextRequest("https://localhost/api/penawaran/" + id, { headers: { cookie: f.cookie } }), ctx)).status).toBe(200);

  // Tautan milik workspace tanpa akun (seperti seed/demo) -> TAUTAN_TIDAK_BERLAKU, dan aksi pemasok -> AKSES_DITOLAK.
  await sql`update workspaces set akun_id = null, demo = true where id = ${f.ws}`;
  try {
    await expect(ringkasanPembeli(sql, aktif.token)).rejects.toMatchObject({ kode: "TAUTAN_TIDAK_BERLAKU", status: 404 });
    await expect(terbitkan(sql, id, f.akun)).rejects.toMatchObject({ kode: "AKSES_DITOLAK" });
  } finally {
    await sql`update workspaces set demo = false, akun_id = ${f.akun} where id = ${f.ws}`;
  }
});

it("ringkasan HTTP tertutup cache dan simulasi sebelum minimum; respons mensyaratkan Idempotency-Key", async () => {
  const f = await fixture();
  const { id } = await f.pesanan();
  const { token } = await terbitkan(sql, id, f.akun);
  kuotaHttp.push(tandaLaju("kuota", "pembeli/bersama"), tandaLaju("kuota", "bersama/" + token));
  const url = "http://localhost/api/b/" + token;
  const ctx = { params: Promise.resolve({ token }) };
  const res = await ringkasanHttp(new NextRequest(url), ctx);
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect(res.headers.get("referrer-policy")).toBe("no-referrer");
  const summary = await res.json();
  expect(Object.keys(summary).sort()).toEqual([
    "berlakuSampai", "bolehBertahap", "bukti", "jumlah", "minimumTercatat",
    "namaUsaha", "produk", "satuan", "status", "tenggatDiminta",
  ]);
  const post = await responsHttp(
    new NextRequest(url + "/respons", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: (await akunPembeli(sql)).cookie },
      body: JSON.stringify({ jenis: "tolak", alasan: "uji" }),
    }),
    ctx,
  );
  expect(post.status).toBe(422);
  expect(await post.json()).toEqual({ kode: "INPUT_TIDAK_VALID" });
});

it("revisi hanya mengganti reservasi sejak hari ini dan mempertahankan komitmen sebelum revisi lolos", async () => {
  const f = await fixture();
  const awal = await f.pesanan();
  const x = await pilih(awal.id, f.akun);
  const lama = await konfirmasi(sql, awal.id, f.akun, randomUUID(), x.r);
  const [masaLalu] = await sql`
    insert into alokasi(workspace_id, pesanan_id, kesepakatan_id, tahap_id, tanggal, jenis, jumlah)
    select ${f.ws}, ${awal.pesanan}, ${lama.idKesepakatan}, id, date '2026-11-25', 'normal', 1
    from tahap where workspace_id = ${f.ws} and urutan = 1 returning id
  `;
  const [revisi] = await sql`
    insert into penawaran(workspace_id, pesanan_id, versi, permintaan, versi_template, prasyarat_pada)
    select workspace_id, pesanan_id, 2, permintaan, versi_template, prasyarat_pada from penawaran where id = ${awal.id} returning id
  `;
  const pilihRevisi = await pilih(revisi.id, f.akun, 2);
  await expect(konfirmasi(sql, revisi.id, f.akun, randomUUID(), pilihRevisi.r)).rejects.toMatchObject({ kode: "ATESTASI_DIPERLUKAN" });
  expect((await sql`select id from alokasi where kesepakatan_id = ${lama.idKesepakatan}`).length).toBeGreaterThan(1);
  const tabel = await bacaTabel(sql, pilihRevisi.token, pembeli);
  const respons = await beriRespons(sql, pilihRevisi.token, randomUUID(), {
    jenis: "pilih",
    idOpsi: tabel.opsi[0].idOpsi,
    sidikJari: tabel.sidikJari,
  }, pembeli);
  await konfirmasi(sql, revisi.id, f.akun, randomUUID(), respons);
  expect([...(await sql`select id from alokasi where kesepakatan_id = ${lama.idKesepakatan}`)]).toEqual([{ id: masaLalu.id }]);
  expect((await sql`select status from kesepakatan where id = ${lama.idKesepakatan}`)[0].status).toBe("diganti");
});

async function pilihPertama(id: string, akun: string) {
  const { token } = await terbitkan(sql, id, akun);
  await jawabMinimum(sql, token, { minimum: 340, bertahap: true }, pembeli);
  const tabel = await bacaTabel(sql, token, pembeli);
  const r = await beriRespons(sql, token, randomUUID(), {
    jenis: "pilih",
    idOpsi: tabel.opsi[0].idOpsi,
    sidikJari: tabel.sidikJari,
  }, pembeli);
  return { id, r };
}

it("Bukti Sepakat: kuitansi bertanda tangan, rantai berurutan, verifikasi publik minimal, ubah diam-diam di DB ketahuan (FR-PROOF-01..04)", async () => {
  const f = await fixture();
  const a = await pilih((await f.pesanan()).id, f.akun);
  const ja = await konfirmasi(sql, a.id, f.akun, randomUUID(), a.r);
  const [ka] = await sql`select hash_kuitansi, hash_sebelumnya, kid_workspace, tanda_pemasok, kuitansi from kesepakatan where id = ${ja.idKesepakatan}`;
  expect(ka.hash_kuitansi).toMatch(/^[0-9a-f]{64}$/);
  expect(ka.hash_sebelumnya).toBeNull();
  expect(ka.tanda_pemasok).toBeTruthy();

  await sql`update kapasitas_harian set kapasitas_normal = kapasitas_normal + 1000 where workspace_id = ${f.ws} and jenis_hari = 'kerja'`;
  const b = await pilihPertama((await f.pesanan()).id, f.akun);
  const jb = await konfirmasi(sql, b.id, f.akun, randomUUID(), b.r);
  const [kb] = await sql`select hash_kuitansi, hash_sebelumnya, kid_workspace, kuitansi from kesepakatan where id = ${jb.idKesepakatan}`;
  expect(kb.hash_sebelumnya).toBe(ka.hash_kuitansi);
  expect(kb.kid_workspace).toBe(ka.kid_workspace);

  const v = await verifikasiBukti(sql, kb.hash_kuitansi);
  expect(v).toMatchObject({ status: "utuh", tandaPemasokSah: true, rantaiUtuh: true, tandaPembeli: "tidak_ada", demo: false });
  expect(v.sidikJari8).toBe(String(kb.hash_kuitansi).slice(0, 8).toUpperCase());
  const teks = JSON.stringify(v);
  for (const terlarang of [ka.hash_kuitansi, jb.idKesepakatan, b.id, "Contoh", "hashSebelumnya", "kontak"]) {
    expect(teks).not.toContain(String(terlarang));
  }

  // R-01 #1: induk dirusak diam-diam → bukti anak ikut "berubah" karena rantai ditelusuri sampai akar.
  await sql`update kesepakatan set kuitansi = jsonb_set(kuitansi, '{satuan}', '"pcs"') where hash_kuitansi = ${ka.hash_kuitansi}`;
  expect(await verifikasiBukti(sql, kb.hash_kuitansi)).toMatchObject({ status: "berubah", hashCocok: true, tandaPemasokSah: true, rantaiUtuh: false });
  await sql`update kesepakatan set kuitansi = ${ka.kuitansi} where hash_kuitansi = ${ka.hash_kuitansi}`;
  expect(await verifikasiBukti(sql, kb.hash_kuitansi)).toMatchObject({ status: "utuh", rantaiUtuh: true });

  // FR-PROOF-04: ubah isi bukti langsung di DB uji tanpa memperbarui hash → berubah; pulihkan → utuh.
  await sql`update kesepakatan set kuitansi = jsonb_set(kuitansi, '{tenggat,0,jumlah}', '999'::jsonb) where hash_kuitansi = ${kb.hash_kuitansi}`;
  expect(await verifikasiBukti(sql, kb.hash_kuitansi)).toMatchObject({ status: "berubah", hashCocok: false, tandaPemasokSah: false });
  expect(await verifikasiBukti(sql, ka.hash_kuitansi)).toMatchObject({ status: "utuh" });
  await sql`update kesepakatan set kuitansi = ${kb.kuitansi} where hash_kuitansi = ${kb.hash_kuitansi}`;
  expect(await verifikasiBukti(sql, kb.hash_kuitansi)).toMatchObject({ status: "utuh", hashCocok: true, tandaPemasokSah: true, rantaiUtuh: true });

  // R-01 #3: DB menolak cabang rantai (anak kedua dari induk yang sama).
  await expect(sql`update kesepakatan set hash_sebelumnya = ${ka.hash_kuitansi} where id = ${ja.idKesepakatan}`).rejects.toThrow();

  await expect(verifikasiBukti(sql, "0".repeat(64))).rejects.toMatchObject({ kode: "BUKTI_TIDAK_DITEMUKAN" });
  await expect(verifikasiBukti(sql, "bukan-hash")).rejects.toMatchObject({ kode: "BUKTI_TIDAK_DITEMUKAN" });
});
