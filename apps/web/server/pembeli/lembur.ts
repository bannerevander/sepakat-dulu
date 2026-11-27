import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type postgres from "postgres";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { tandaLaju } from "@/server/cari/batas-laju";
import { bacaInput } from "@/server/konfirmasi/input";
import { Galat, pemilikWorkspace, periksaAktif, tautanTidakBerlaku, type Tx } from "@/server/konfirmasi/workspace";
import { responsPembeli, tokenPembeli } from "@/server/kontrak";
import { pilihan } from "./kelayakan";

// FR-GATE-03 (P1): persetujuan lembur digital pekerja. Tanpa akun dan tanpa nama; hanya jumlah ya/tidak (H-08).
export const COOKIE_PERANGKAT = "__Host-sepakat-perangkat";
const sha256 = (isi: string) => createHash("sha256").update(isi).digest("hex");
// Batas wajar perangkat per undangan; mencegah penggelembungan baris (temuan Neon R03-04).
const MAKS_PERANGKAT = 500;

export interface BarisLembur { tahap: string; tanggal: string; jam: number }
export interface HasilUndangan { ada: boolean; setuju: number; tidak: number; kedaluwarsaPada: string | null; lembur: BarisLembur[] }

// Lembur pada pilihan pembeli yang sedang aktif (sama dengan yang akan menjadi pengecualian lembur saat Kunci janji).
async function lemburPilihan(tx: Tx, id: string): Promise<BarisLembur[]> {
  const [r] = await tx<{ persetujuan: { jawaban?: unknown } }[]>`
    select r.persetujuan from respons_pembeli r join tautan_pembeli l on l.id = r.tautan_id
    where l.penawaran_id = ${id} and r.aktif order by r.dibuat_pada desc, r.id limit 1`;
  const jawaban = responsPembeli.safeParse(r?.persetujuan?.jawaban);
  if (!jawaban.success || jawaban.data.jenis === "tolak") return [];
  try {
    const o = pilihan(await bacaInput(tx, id), jawaban.data);
    return o.lembur.map((l) => ({ tahap: l.namaTahap, tanggal: l.tanggal, jam: l.jam }));
  } catch (e) {
    if (e instanceof Galat && (e.kode === "DATA_BELUM_SAH" || e.kode === "DATA_BERUBAH")) return [];
    throw e;
  }
}

// Sidik jari rencana lembur yang ditanyakan ke pekerja (temuan Neon R03-02): suara hanya berlaku untuk rencana ini.
const sidikLembur = (lembur: BarisLembur[]) => sha256(JSON.stringify(lembur.map((l) => [l.tahap, l.tanggal, l.jam])));

export function bacaUndangan(sql: postgres.Sql, id: string, akun: string): Promise<HasilUndangan> {
  return sql.begin(async (tx) => {
    await pemilikWorkspace(tx, id, akun);
    const lembur = await lemburPilihan(tx, id);
    const [u] = await tx<{ setuju: number; tidak: number; kedaluwarsa_pada: Date }[]>`
      select u.kedaluwarsa_pada,
        count(j.*) filter (where j.setuju)::integer as setuju, count(j.*) filter (where not j.setuju)::integer as tidak
      from undangan_lembur u left join jawaban_lembur j on j.undangan_id = u.id
      where u.penawaran_id = ${id} and u.hash_lembur = ${sidikLembur(lembur)} group by u.id`;
    // Undangan untuk rencana lembur lain dianggap tidak ada: kepala produksi membuat tautan baru.
    if (!u || !lembur.length) return { ada: false, setuju: 0, tidak: 0, kedaluwarsaPada: null, lembur };
    return { ada: true, setuju: u.setuju, tidak: u.tidak, kedaluwarsaPada: u.kedaluwarsa_pada.toISOString(), lembur };
  });
}

// Terbit ulang = token baru (tautan lama mati). Jawaban lama tetap dihitung hanya bila rencana lemburnya sama.
export function terbitkanUndangan(sql: postgres.Sql, id: string, akun: string) {
  return sql.begin(async (tx) => {
    const ws = await pemilikWorkspace(tx, id, akun);
    await periksaAktif(tx, id);
    const lembur = await lemburPilihan(tx, id);
    if (!lembur.length) throw new Galat("INPUT_TIDAK_VALID", 409);
    const sidik = sidikLembur(lembur);
    await tx`delete from jawaban_lembur j using undangan_lembur u
      where j.undangan_id = u.id and u.penawaran_id = ${id} and u.hash_lembur is distinct from ${sidik}`;
    const token = randomBytes(32).toString("base64url");
    const [u] = await tx<{ kedaluwarsa_pada: Date }[]>`
      insert into undangan_lembur (workspace_id, penawaran_id, hash_token, kedaluwarsa_pada, hash_lembur)
      values (${ws}, ${id}, ${sha256(token)}, clock_timestamp() + interval '72 hours', ${sidik})
      on conflict (penawaran_id) do update set hash_token = excluded.hash_token,
        kedaluwarsa_pada = excluded.kedaluwarsa_pada, hash_lembur = excluded.hash_lembur
      returning kedaluwarsa_pada`;
    return { token, kedaluwarsaPada: u.kedaluwarsa_pada.toISOString() };
  });
}

// Tautan berlaku selama belum kedaluwarsa, penawaran masih menunggu kunci, dan rencana lembur belum berubah.
async function dariToken(tx: Tx, token: string) {
  if (!tokenPembeli.safeParse(token).success) tautanTidakBerlaku();
  const [u] = await tx<{ id: string; penawaran_id: string; nama: string; hash_lembur: string | null }[]>`
    select u.id, u.penawaran_id, w.nama, u.hash_lembur from undangan_lembur u join workspaces w on w.id = u.workspace_id
    where u.hash_token = ${sha256(token)} and u.kedaluwarsa_pada > clock_timestamp() and w.akun_id is not null`;
  if (!u) tautanTidakBerlaku();
  try {
    await periksaAktif(tx, u.penawaran_id);
  } catch {
    tautanTidakBerlaku();
  }
  const lembur = await lemburPilihan(tx, u.penawaran_id);
  if (!lembur.length || sidikLembur(lembur) !== u.hash_lembur) tautanTidakBerlaku();
  return { ...u, lembur };
}

// Perangkat dikenali dari cookie acak; yang disimpan hanya HMAC-nya per undangan (tidak bisa dihubungkan antar-undangan).
function perangkat(req: NextRequest, undangan: string) {
  const ada = req.cookies.get(COOKIE_PERANGKAT)?.value;
  const id = ada && z.uuid().safeParse(ada).success ? ada.toLowerCase() : randomUUID();
  return { id, baru: id !== ada?.toLowerCase(), hash: tandaLaju("perangkat", undangan + "\0" + id) };
}

// Cookie perangkat dipasang sejak halaman dibuka agar dua tab / kirim ulang dari HP yang sama tidak terhitung ganda.
function denganCookie(isi: unknown, p: { id: string; baru: boolean }) {
  const r = NextResponse.json(isi);
  if (p.baru) r.cookies.set(COOKIE_PERANGKAT, p.id, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 365 * 86400 });
  return r;
}

export async function bacaSetuju(sql: postgres.Sql, token: string, req: NextRequest) {
  const { isi, p } = await sql.begin(async (tx) => {
    const u = await dariToken(tx, token);
    const p = perangkat(req, u.id);
    const [j] = await tx<{ setuju: boolean }[]>`select setuju from jawaban_lembur where undangan_id = ${u.id} and perangkat = ${p.hash}`;
    return { isi: { namaUsaha: u.nama, lembur: u.lembur, jawaban: j ? (j.setuju ? "ya" : "tidak") : null }, p };
  });
  return denganCookie(isi, p);
}

export const jawabSetuju = z.strictObject({ setuju: z.boolean() });

export async function simpanSetuju(sql: postgres.Sql, token: string, req: NextRequest, setuju: boolean) {
  const p = await sql.begin(async (tx) => {
    const u = await dariToken(tx, token);
    const p = perangkat(req, u.id);
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::integer as n from jawaban_lembur
      where undangan_id = ${u.id} and perangkat <> ${p.hash}`;
    if (n >= MAKS_PERANGKAT) throw new Galat("TERLALU_SERING", 429);
    await tx`insert into jawaban_lembur (undangan_id, perangkat, setuju) values (${u.id}, ${p.hash}, ${setuju})
      on conflict (undangan_id, perangkat) do update set setuju = excluded.setuju, diubah_pada = now()`;
    return p;
  });
  return denganCookie({ tersimpan: true }, p);
}
