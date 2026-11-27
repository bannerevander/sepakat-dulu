import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type postgres from "postgres";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { tandaLaju } from "@/server/cari/batas-laju";
import { bacaInput } from "@/server/konfirmasi/input";
import { Galat, pemilikWorkspace, tautanTidakBerlaku, type Tx } from "@/server/konfirmasi/workspace";
import { responsPembeli, tokenPembeli } from "@/server/kontrak";
import { pilihan } from "./kelayakan";

// FR-GATE-03 (P1): persetujuan lembur digital pekerja. Tanpa akun dan tanpa nama; hanya jumlah ya/tidak (H-08).
export const COOKIE_PERANGKAT = "__Host-sepakat-perangkat";
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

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

async function hitung(tx: Tx, id: string): Promise<Omit<HasilUndangan, "lembur">> {
  const [u] = await tx<{ setuju: number; tidak: number; kedaluwarsa_pada: Date }[]>`
    select u.kedaluwarsa_pada,
      count(j.*) filter (where j.setuju)::integer as setuju, count(j.*) filter (where not j.setuju)::integer as tidak
    from undangan_lembur u left join jawaban_lembur j on j.undangan_id = u.id
    where u.penawaran_id = ${id} group by u.id`;
  return u ? { ada: true, setuju: u.setuju, tidak: u.tidak, kedaluwarsaPada: u.kedaluwarsa_pada.toISOString() } : { ada: false, setuju: 0, tidak: 0, kedaluwarsaPada: null };
}

export function bacaUndangan(sql: postgres.Sql, id: string, akun: string): Promise<HasilUndangan> {
  return sql.begin(async (tx) => {
    await pemilikWorkspace(tx, id, akun);
    return { ...(await hitung(tx, id)), lembur: await lemburPilihan(tx, id) };
  });
}

// Terbit ulang = token baru (tautan lama mati), jawaban yang sudah masuk tetap dihitung.
export function terbitkanUndangan(sql: postgres.Sql, id: string, akun: string) {
  return sql.begin(async (tx) => {
    const ws = await pemilikWorkspace(tx, id, akun);
    if (!(await lemburPilihan(tx, id)).length) throw new Galat("INPUT_TIDAK_VALID", 409);
    const token = randomBytes(32).toString("base64url");
    const [u] = await tx<{ kedaluwarsa_pada: Date }[]>`
      insert into undangan_lembur (workspace_id, penawaran_id, hash_token, kedaluwarsa_pada)
      values (${ws}, ${id}, ${hashToken(token)}, clock_timestamp() + interval '72 hours')
      on conflict (penawaran_id) do update set hash_token = excluded.hash_token, kedaluwarsa_pada = excluded.kedaluwarsa_pada
      returning kedaluwarsa_pada`;
    return { token, kedaluwarsaPada: u.kedaluwarsa_pada.toISOString() };
  });
}

async function dariToken(tx: Tx, token: string) {
  if (!tokenPembeli.safeParse(token).success) tautanTidakBerlaku();
  const [u] = await tx<{ id: string; penawaran_id: string; nama: string }[]>`
    select u.id, u.penawaran_id, w.nama from undangan_lembur u join workspaces w on w.id = u.workspace_id
    where u.hash_token = ${hashToken(token)} and u.kedaluwarsa_pada > clock_timestamp() and w.akun_id is not null`;
  if (!u) tautanTidakBerlaku();
  return u;
}

// Perangkat dikenali dari cookie acak; yang disimpan hanya HMAC-nya per undangan (tidak bisa dihubungkan antar-undangan).
function perangkat(req: NextRequest, undangan: string) {
  const ada = req.cookies.get(COOKIE_PERANGKAT)?.value;
  const id = ada && z.uuid().safeParse(ada).success ? ada : null;
  return { baru: id ? null : randomUUID(), hash: (x: string) => tandaLaju("perangkat", undangan + "\0" + x), id };
}

export function bacaSetuju(sql: postgres.Sql, token: string, req: NextRequest) {
  return sql.begin(async (tx) => {
    const u = await dariToken(tx, token);
    const p = perangkat(req, u.id);
    const [j] = p.id ? await tx<{ setuju: boolean }[]>`select setuju from jawaban_lembur where undangan_id = ${u.id} and perangkat = ${p.hash(p.id)}` : [];
    return { namaUsaha: u.nama, lembur: await lemburPilihan(tx, u.penawaran_id), jawaban: j ? (j.setuju ? "ya" : "tidak") : null };
  });
}

export const jawabSetuju = z.strictObject({ setuju: z.boolean() });

export async function simpanSetuju(sql: postgres.Sql, token: string, req: NextRequest, setuju: boolean) {
  const hasil = await sql.begin(async (tx) => {
    const u = await dariToken(tx, token);
    const p = perangkat(req, u.id);
    const idPerangkat = p.id ?? p.baru!;
    await tx`insert into jawaban_lembur (undangan_id, perangkat, setuju) values (${u.id}, ${p.hash(idPerangkat)}, ${setuju})
      on conflict (undangan_id, perangkat) do update set setuju = excluded.setuju, diubah_pada = now()`;
    return { baru: p.baru };
  });
  const r = NextResponse.json({ tersimpan: true });
  if (hasil.baru) r.cookies.set(COOKIE_PERANGKAT, hasil.baru, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 365 * 86400 });
  return r;
}
