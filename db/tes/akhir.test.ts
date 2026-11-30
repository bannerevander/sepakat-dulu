import { randomBytes, randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { salinContoh } from "../../apps/web/server/akun/contoh";
import { gantiSandi, gantiSandiSkema, hapusAkun } from "../../apps/web/server/akun/data-pribadi";
import { cocokSandi, hashSandi } from "../../apps/web/server/akun/sandi";
import { aturUlangSandi, buatTokenReset } from "../../apps/web/server/akun/reset-sandi";
import { bacaPeringatan } from "../../apps/web/server/data/peringatan";
import { catatRealisasi } from "../../apps/web/server/data/realisasi";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: () => sql }));
let sql: postgres.Sql;

beforeAll(async () => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "");
  if (!["127.0.0.1", "[::1]", "localhost"].includes(url.hostname)) throw new Error("TEST_DATABASE_URL harus lokal");
  vi.stubEnv("RATE_LIMIT_SECRET", randomBytes(32).toString("hex"));
  sql = postgres(url.href, { prepare: false, max: 6 });
});
afterAll(async () => {
  await sql?.end();
  vi.unstubAllEnvs();
});

// Akun UMKM dengan salinan data contoh K-DEMO (janji aktif SMA Cendana & Toko Buku Pelita, Bukti Sepakat, alokasi).
async function umkmContoh() {
  const email = randomUUID() + "@contoh.test";
  const hash = await hashSandi("rahasia123");
  const akun = await sql.begin(async (tx) => {
    const [a] = await tx<{ id: string }[]>`insert into akun (email, sandi_hash) values (${email}, ${hash}) returning id`;
    await salinContoh(tx, a.id);
    return a.id;
  });
  const [ws] = await sql<{ id: string }[]>`select id from workspaces where akun_id = ${akun}`;
  return { akun, email, ws: ws.id };
}
const gagal = (j: Promise<unknown>) => j.then(() => "lolos", (e: { kode?: string }) => e.kode);

it("hapus akun UMKM: wajib email + kata sandi; seluruh usaha (janji, alokasi, bukti) ikut terhapus", async () => {
  const u = await umkmContoh();
  expect(await gagal(hapusAkun(sql, u.akun, u.email, "salah"))).toBe("MASUK_GAGAL");
  expect(await gagal(hapusAkun(sql, u.akun, "orang@lain.test", "rahasia123"))).toBe("MASUK_GAGAL");
  expect(await hapusAkun(sql, u.akun, u.email, "rahasia123")).toEqual({ terhapus: true });
  expect(await sql`select 1 from workspaces where id = ${u.ws}`).toHaveLength(0);
  expect(await sql`select 1 from kesepakatan where workspace_id = ${u.ws}`).toHaveLength(0);
  expect(await sql`select 1 from akun where id = ${u.akun}`).toHaveLength(0);
});

it("ganti kata sandi: wajib sandi lama; sesudahnya hanya sandi baru yang cocok", async () => {
  const u = await umkmContoh();
  expect(await gagal(gantiSandi(sql, u.akun, "salah", "baru12345"))).toBe("MASUK_GAGAL");
  expect(await gantiSandi(sql, u.akun, "rahasia123", "baru12345")).toEqual({ diganti: true });
  const [a] = await sql<{ sandi_hash: string }[]>`select sandi_hash from akun where id = ${u.akun}`;
  expect(await cocokSandi("baru12345", a.sandi_hash)).toBe(true);
  expect(await cocokSandi("rahasia123", a.sandi_hash)).toBe(false);
  // R08-02: dua penggantian serentak dengan sandi lama yang sama → tepat satu berhasil (compare-and-swap).
  const hasil = await Promise.all([gantiSandi(sql, u.akun, "baru12345", "satu12345"), gantiSandi(sql, u.akun, "baru12345", "dua12345")].map(gagal));
  expect(hasil.sort()).toEqual(["MASUK_GAGAL", "lolos"]);
  const [b] = await sql<{ sandi_hash: string }[]>`select sandi_hash from akun where id = ${u.akun}`;
  const sandiAkhir = (await cocokSandi("satu12345", b.sandi_hash)) ? "satu12345" : "dua12345";
  expect(await cocokSandi(sandiAkhir, b.sandi_hash)).toBe(true);
  await hapusAkun(sql, u.akun, u.email, sandiAkhir);
});

it("skema ganti sandi: tolak sandi baru spasi saja, berkarakter kontrol, atau sama dengan yang lama", () => {
  for (const sandiBaru of ["      ", "abc\ndefg", "rahasia123"]) {
    expect(gantiSandiSkema.safeParse({ sandiLama: "rahasia123", sandiBaru }).success).toBe(false);
  }
  expect(gantiSandiSkema.safeParse({ sandiLama: "rahasia123", sandiBaru: "baru 12345" }).success).toBe(true);
});

it("lupa kata sandi: token hanya untuk email terdaftar, tersimpan sebagai hash, sekali pakai, kedaluwarsa ditolak", async () => {
  const u = await umkmContoh();
  expect(await buatTokenReset(sql, "tidak-ada-" + randomUUID() + "@contoh.test")).toBeNull();
  const lama = await buatTokenReset(sql, u.email);
  const token = await buatTokenReset(sql, u.email);
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const simpan = await sql<{ token_hash: string }[]>`select token_hash from reset_sandi where akun_id = ${u.akun}`;
  expect(simpan).toHaveLength(1); // token yang lebih dulu dibatalkan
  expect(simpan[0].token_hash).not.toContain(token!);
  expect(await gagal(aturUlangSandi(sql, lama!, "baru12345"))).toBe("TAUTAN_TIDAK_BERLAKU");
  // Dua pemakaian serentak dengan token yang sama → tepat satu berhasil.
  const hasil = await Promise.all([aturUlangSandi(sql, token!, "satu12345"), aturUlangSandi(sql, token!, "dua12345")].map(gagal));
  expect(hasil.sort()).toEqual(["TAUTAN_TIDAK_BERLAKU", "lolos"]);
  const [a] = await sql<{ sandi_hash: string }[]>`select sandi_hash from akun where id = ${u.akun}`;
  const sandi = (await cocokSandi("satu12345", a.sandi_hash)) ? "satu12345" : "dua12345";
  expect(await cocokSandi(sandi, a.sandi_hash)).toBe(true);
  expect(await cocokSandi("rahasia123", a.sandi_hash)).toBe(false);
  const basi = await buatTokenReset(sql, u.email);
  await sql`update reset_sandi set kedaluwarsa = now() - interval '1 minute' where akun_id = ${u.akun}`;
  expect(await gagal(aturUlangSandi(sql, basi!, "tiga12345"))).toBe("TAUTAN_TIDAK_BERLAKU");
  await hapusAkun(sql, u.akun, u.email, sandi);
  expect(await sql`select 1 from reset_sandi where akun_id = ${u.akun}`).toHaveLength(0);
});

it("hapus akun pembeli: nomor WhatsApp di permintaan yang sudah dicatat bengkel ikut dihapus (UU PDP)", async () => {
  const u = await umkmContoh();
  const email = randomUUID() + "@pembeli.test";
  const [pb] = await sql<{ id: string }[]>`insert into akun (email, sandi_hash, jenis) values (${email}, ${await hashSandi("rahasia123")}, 'pembeli') returning id`;
  const [r] = await sql<{ id: string }[]>`insert into permintaan_masuk (workspace_id, keluarga_produk, jumlah, tanggal_wajib, label_pembeli, kontak_whatsapp, status, akun_pembeli_id)
    values (${u.ws}, 'tas', 100, '2026-12-10', 'Panitia Uji', '6281200009999', 'dicatat', ${pb.id}) returning id`;
  await hapusAkun(sql, pb.id, email, "rahasia123");
  const [sisa] = await sql<{ kontak_whatsapp: string | null; akun_pembeli_id: string | null }[]>`select kontak_whatsapp, akun_pembeli_id from permintaan_masuk where id = ${r.id}`;
  expect(sisa).toEqual({ kontak_whatsapp: null, akun_pembeli_id: null });
  await hapusAkun(sql, u.akun, u.email, "rahasia123");
});

it("catat serah terima: hanya pemilik; semua tenggat tercatat → janji & pesanan selesai", async () => {
  const u = await umkmContoh();
  const lain = await umkmContoh();
  const [k] = await sql<{ penawaran: string; pesanan: string; tenggat: { tanggal: string; batas: "sebelum_produksi" | "setelah_produksi"; jumlah: number }[] }[]>`
    select k.penawaran_id as penawaran, k.pesanan_id as pesanan, o.tenggat from kesepakatan k join opsi_penawaran o on o.id = k.opsi_id
    where k.workspace_id = ${u.ws} and k.status = 'aktif' order by k.dibuat_pada limit 1`;
  const t = k.tenggat[0];
  const isi = { urutan: 1 as const, jumlah: t.jumlah, tanggal: t.tanggal, batas: t.batas, alasan: null };
  expect(await gagal(catatRealisasi(sql, k.penawaran, lain.akun, isi))).toBe("AKSES_DITOLAK");
  for (const [i, x] of k.tenggat.entries()) {
    await catatRealisasi(sql, k.penawaran, u.akun, { urutan: (i + 1) as 1 | 2, jumlah: x.jumlah, tanggal: x.tanggal, batas: x.batas, alasan: null });
  }
  const [s] = await sql<{ janji: string; pesanan: string }[]>`
    select k.status as janji, p.status as pesanan from kesepakatan k join pesanan p on p.id = k.pesanan_id where k.penawaran_id = ${k.penawaran}`;
  expect(s).toEqual({ janji: "selesai", pesanan: "selesai" });
  await hapusAkun(sql, u.akun, u.email, "rahasia123");
  await hapusAkun(sql, lain.akun, lain.email, "rahasia123");
});

it("peringatan dini: tanpa laporan kurang tidak ada peringatan; hasil hanya janji aktif milik workspace itu", async () => {
  const u = await umkmContoh();
  expect(await sql.begin((tx) => bacaPeringatan(tx, u.ws))).toEqual({ peringatan: [] });
  // Laporan jauh di bawah rencana di semua tahap pada hari kerja horizon janji aktif.
  await sql`insert into lapor_harian (workspace_id, tahap_id, keluarga_produk, tanggal, rencana, aktual_lolos_qc)
    select ${u.ws}, t.id, 'tas', d::date, 140, 0 from tahap t cross join generate_series('2026-11-30'::date, '2026-12-01'::date, interval '1 day') d
    where t.workspace_id = ${u.ws} on conflict do nothing`;
  const { peringatan } = await sql.begin((tx) => bacaPeringatan(tx, u.ws));
  const aktif = await sql<{ id: string }[]>`select penawaran_id as id from kesepakatan where workspace_id = ${u.ws} and status = 'aktif'`;
  for (const p of peringatan) expect(aktif.map((a) => a.id)).toContain(p.idPenawaran);
  expect(peringatan.every((p) => p.status === "rapuh" || p.status === "tidak_layak")).toBe(true);
  await hapusAkun(sql, u.akun, u.email, "rahasia123");
});
