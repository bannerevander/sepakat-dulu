import { randomBytes, randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { salinContoh } from "../../apps/web/server/akun/contoh";
import {
  bacaPercakapan,
  daftarPercakapan,
  kirimPenawaran,
  kirimPesan,
  mulaiPercakapan,
  pihakDari,
} from "../../apps/web/server/chat/percakapan";
import { terbitkan } from "../../apps/web/server/pembeli/layanan";
import { idAkunPembeli } from "./pembeli-uji";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: () => sql }));
let sql: postgres.Sql;
const akunUji: string[] = [];

beforeAll(async () => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "");
  if (!["127.0.0.1", "[::1]", "localhost"].includes(url.hostname)) throw new Error("TEST_DATABASE_URL harus lokal");
  vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
  sql = postgres(url.href, { prepare: false, max: 6 });
});

afterAll(async () => {
  if (!sql) return;
  try {
    for (const id of akunUji) await sql`delete from akun where id = ${id}`;
  } finally {
    await sql.end();
    vi.unstubAllEnvs();
  }
});

// Akun UMKM dengan salinan data contoh + tautan pembeli aktif untuk pesanan K-DEMO (500 tas).
async function bengkel() {
  const akun = await sql.begin(async (tx) => {
    const [a] = await tx<{ id: string }[]>`insert into akun (email, sandi_hash) values (${randomUUID() + "@contoh.test"}, 'uji') returning id`;
    await salinContoh(tx, a.id);
    return a.id;
  });
  akunUji.push(akun);
  const [p] = await sql<{ id: string; pesanan: string }[]>`
    select n.id, o.id as pesanan from penawaran n join pesanan o on o.id = n.pesanan_id
    join workspaces w on w.id = o.workspace_id where w.akun_id = ${akun} and o.kode = 'k-demo'`;
  const { token } = await terbitkan(sql, p.id, akun);
  return { ...p, token, pihak: await pihakDari(sql, akun) };
}
async function pembeli() {
  const id = await idAkunPembeli(sql);
  akunUji.push(id);
  return pihakDari(sql, id);
}
const gagal = (j: Promise<unknown>) => j.then(() => "lolos", (e: { kode?: string }) => e.kode);

it("D-28: pembeli mulai dari tautan, pesanan terikat, tanda dibaca dua arah, kartu penawaran dari UMKM", async () => {
  const b = await bengkel();
  const a = await pembeli();
  const { id } = await mulaiPercakapan(sql, a, { token: b.token });
  // Mulai lagi = percakapan yang sama; pesanan kini milik pembeli ini (bengkel bisa membalas dan mengirim penawaran).
  expect((await mulaiPercakapan(sql, a, { token: b.token })).id).toBe(id);
  expect((await sql`select akun_pembeli_id from pesanan where id = ${b.pesanan}`)[0].akun_pembeli_id).toBe(a.akun);
  expect((await mulaiPercakapan(sql, b.pihak, { idPesanan: b.pesanan })).id).toBe(id);

  await kirimPesan(sql, id, a, "Bisa bordir logo?");
  expect((await daftarPercakapan(sql, b.pihak)).belumDibaca).toBe(1);
  // Membaca tanpa ?tandai tidak mengubah penanda.
  await bacaPercakapan(sql, id, b.pihak, false);
  expect((await daftarPercakapan(sql, b.pihak)).belumDibaca).toBe(1);
  const dibaca = await bacaPercakapan(sql, id, b.pihak, true);
  expect(dibaca.pesan).toMatchObject([{ dari: "pembeli", jenis: "teks", isi: "Bisa bordir logo?" }]);
  expect((await daftarPercakapan(sql, b.pihak)).belumDibaca).toBe(0);
  // Pembeli melihat pesannya sudah dibaca bengkel.
  const isiA = await bacaPercakapan(sql, id, a, false);
  expect(new Date(isiA.dibacaLawan!).getTime()).toBeGreaterThanOrEqual(new Date(isiA.pesan[0].pada).getTime());
  expect(isiA.terakhirAktif).not.toBeNull();

  const kartu = await kirimPenawaran(sql, id, b.pihak, b.id);
  expect(kartu.pesan.at(-1)).toMatchObject({ dari: "pemasok", jenis: "penawaran", penawaran: { idPesanan: b.pesanan, idPenawaran: b.id, jumlah: 500 } });
  const daftarA = await daftarPercakapan(sql, a);
  expect(daftarA.belumDibaca).toBe(1);
  expect(daftarA.percakapan[0]).toMatchObject({ id, jenisTerakhir: "penawaran", dariSaya: false });
});

it("D-28: pihak lain tidak bisa membaca, menulis, atau memulai percakapan orang lain (H-05)", async () => {
  const b = await bengkel();
  const lain = await bengkel();
  const a = await pembeli();
  const x = await pembeli();
  const { id } = await mulaiPercakapan(sql, a, { token: b.token });
  await kirimPesan(sql, id, a, "Rahasia");

  for (const p of [x, lain.pihak]) {
    expect(await gagal(bacaPercakapan(sql, id, p, true))).toBe("PERCAKAPAN_TIDAK_ADA");
    expect(await gagal(kirimPesan(sql, id, p, "halo"))).toBe("PERCAKAPAN_TIDAK_ADA");
    expect((await daftarPercakapan(sql, p)).percakapan.map((c) => c.id)).not.toContain(id);
  }
  // Tautan yang pesanannya sudah milik pembeli lain tidak membuka chat; UMKM lain tidak bisa memakai pesanan bengkel ini.
  expect(await gagal(mulaiPercakapan(sql, x, { token: b.token }))).toBe("TAUTAN_MILIK_AKUN_LAIN");
  expect(await gagal(mulaiPercakapan(sql, lain.pihak, { idPesanan: b.pesanan }))).toBe("PERCAKAPAN_TIDAK_ADA");
  // Hanya UMKM yang mengirim penawaran, hanya penawaran bengkelnya sendiri, ke percakapan bengkelnya sendiri.
  expect(await gagal(kirimPenawaran(sql, id, a, b.id))).toBe("KHUSUS_UMKM");
  expect(await gagal(kirimPenawaran(sql, id, lain.pihak, b.id))).toBe("PERCAKAPAN_TIDAK_ADA");
  expect(await gagal(kirimPenawaran(sql, id, lain.pihak, lain.id))).toBe("PERCAKAPAN_TIDAK_ADA");

  // Penawaran milik pembeli A tidak bisa dikirim ke percakapan dengan pembeli X.
  const [cx] = await sql<{ id: string }[]>`
    insert into percakapan (workspace_id, akun_pembeli_id) values (${(b.pihak as { ws: string }).ws}, ${x.akun}) returning id`;
  expect(await gagal(kirimPenawaran(sql, cx.id, b.pihak, b.id))).toBe("TAUTAN_MILIK_AKUN_LAIN");
  expect((await bacaPercakapan(sql, cx.id, x, false)).pesan).toEqual([]);
});

it("R-06: peran salah, tautan tidak berlaku, penawaran belum aktif, dan profil UMKM tidak bocor", async () => {
  const b = await bengkel();
  const a = await pembeli();
  // R06-09: peran yang salah.
  expect(await gagal(mulaiPercakapan(sql, b.pihak, { token: b.token }))).toBe("KHUSUS_PEMBELI");
  expect(await gagal(mulaiPercakapan(sql, a, { idPesanan: b.pesanan }))).toBe("KHUSUS_UMKM");

  // R06-01: tautan kedaluwarsa atau dicabut tidak membuka chat dan tidak mengikat pesanan.
  await sql`update tautan_pembeli set kedaluwarsa_pada = clock_timestamp() - interval '1 minute' where penawaran_id = ${b.id}`;
  expect(await gagal(mulaiPercakapan(sql, a, { token: b.token }))).toBe("TAUTAN_TIDAK_BERLAKU");
  await sql`update tautan_pembeli set kedaluwarsa_pada = clock_timestamp() + interval '1 day', dicabut_pada = clock_timestamp() where penawaran_id = ${b.id}`;
  expect(await gagal(mulaiPercakapan(sql, a, { token: b.token }))).toBe("TAUTAN_TIDAK_BERLAKU");
  expect((await sql`select akun_pembeli_id from pesanan where id = ${b.pesanan}`)[0].akun_pembeli_id).toBeNull();

  // R06-03: penawaran yang tautannya dicabut tidak bisa dikirim lewat chat, dan gagalnya tidak mengikat pesanan (R06-02).
  const [c] = await sql<{ id: string }[]>`
    insert into percakapan (workspace_id, akun_pembeli_id) values (${(b.pihak as { ws: string }).ws}, ${a.akun}) returning id`;
  expect(await gagal(kirimPenawaran(sql, c.id, b.pihak, b.id))).toBe("PENAWARAN_TIDAK_AKTIF");
  expect((await sql`select akun_pembeli_id from pesanan where id = ${b.pesanan}`)[0].akun_pembeli_id).toBeNull();
  expect((await bacaPercakapan(sql, c.id, a, false)).pesan).toEqual([]);

  // R06-07: UMKM tidak menerima slug/foto (bukan profil pembeli).
  expect((await daftarPercakapan(sql, b.pihak)).percakapan[0]).toMatchObject({ id: c.id, slug: null, foto: null });
});
