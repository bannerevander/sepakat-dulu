import "server-only";
import type postgres from "postgres";
import { kanonikalisasiJson, sha256Hex } from "@sepakat/engine";
import type { HasilVerifikasiBukti, SlotTenggat } from "../kontrak";
import { WORKSPACE_DEMO } from "../demo/konstanta";
import { Galat, type Tx } from "../konfirmasi/workspace";
import { tandaSah } from "./kripto";

const HASH = /^[0-9a-f]{64}$/;
const VERSI = "sepakat-dulu/bukti/1";
const hashDari = (kuitansi: unknown) => sha256Hex(kanonikalisasiJson(kuitansi));
export const idWorkspacePseudonim = (ws: string) => sha256Hex("sepakat-dulu/workspace/" + ws);

type Tenggat = SlotTenggat & { jumlah: number };
type Kuitansi = {
  versiSkema?: unknown;
  idWorkspace?: unknown;
  kidWorkspace?: unknown;
  satuan?: unknown;
  tenggat?: unknown;
  diterbitkanPada?: unknown;
  hashSebelumnya?: unknown;
};

// Isi tersimpan bisa dirusak sembarangan: ambil hanya bentuk yang sah agar respons tetap 200 "berubah", bukan 503.
const tenggatAman = (x: unknown): Tenggat[] =>
  Array.isArray(x)
    ? x
        .filter((t): t is Tenggat => !!t && typeof t === "object" && typeof t.tanggal === "string" && (t.batas === "sebelum_produksi" || t.batas === "setelah_produksi") && typeof t.jumlah === "number")
        .map(({ tanggal, batas, jumlah }) => ({ tanggal, batas, jumlah }))
    : [];

// FR-PROOF-03, §8.9: hitung ulang hash, ikat konteks (skema, workspace pseudonim, kid), verifikasi tanda tangan
// pemasok (riwayat kid), dan telusuri rantai sampai akar. Respons tanpa hashSebelumnya, id, pembeli, atau kontak.
export async function verifikasiBukti(sql: postgres.Sql, hash: string): Promise<HasilVerifikasiBukti> {
  if (!HASH.test(hash)) throw new Galat("BUKTI_TIDAK_DITEMUKAN", 404);
  return sql.begin("isolation level repeatable read read only", async (tx) => {
    const [k] = await tx`select k.workspace_id, k.kid_workspace, k.kuitansi, k.hash_sebelumnya, k.tanda_pemasok, kw.kunci_publik_jwk, w.nama, w.demo
      from kesepakatan k join workspaces w on w.id=k.workspace_id
      left join kunci_workspace kw on kw.workspace_id=k.workspace_id and kw.kid=k.kid_workspace
      where k.hash_kuitansi=${hash} limit 1`;
    if (!k?.kuitansi) throw new Galat("BUKTI_TIDAK_DITEMUKAN", 404);
    const isi = k.kuitansi as Kuitansi;
    const ws = String(k.workspace_id);
    const hashCocok =
      hashDari(isi) === hash &&
      isi.versiSkema === VERSI &&
      isi.kidWorkspace === k.kid_workspace &&
      isi.idWorkspace === idWorkspacePseudonim(ws);
    const tandaPemasokSah = !!k.kunci_publik_jwk && (await tandaSah(k.kunci_publik_jwk, String(k.tanda_pemasok), isi));
    const rantaiUtuh = await rantaiCocok(tx, ws, hash, isi, (k.hash_sebelumnya as string | null) ?? null);
    return {
      status: hashCocok && tandaPemasokSah && rantaiUtuh ? "utuh" : "berubah",
      hashCocok,
      tandaPemasokSah,
      rantaiUtuh,
      tandaPembeli: "tidak_ada",
      sidikJari8: hash.slice(0, 8).toUpperCase(),
      ringkasan: {
        namaUsaha: String(k.nama),
        satuan: typeof isi.satuan === "string" ? isi.satuan : "",
        tenggat: tenggatAman(isi.tenggat),
        diterbitkanPada: typeof isi.diterbitkanPada === "string" ? isi.diterbitkanPada : "",
      },
      demo: !!k.demo,
    };
  });
}

// Setiap mata rantai sampai akar (hash_sebelumnya null) harus utuh dan menunjuk induk yang tertulis di isinya.
async function rantaiCocok(tx: Tx, ws: string, hash: string, isi: Kuitansi, kolom: string | null) {
  if ((isi.hashSebelumnya ?? null) !== kolom) return false;
  if (kolom === null) return true;
  const rows = await tx<{ hash_kuitansi: string; hash_sebelumnya: string | null; kuitansi: Kuitansi; siklus: boolean }[]>`
    with recursive rantai as (
      select k.hash_kuitansi, k.hash_sebelumnya, k.kuitansi, array[${hash}::text, k.hash_kuitansi] as jalur, false as siklus, 1 as kedalaman
      from kesepakatan k where k.workspace_id=${ws} and k.hash_kuitansi=${kolom}
      union all
      select p.hash_kuitansi, p.hash_sebelumnya, p.kuitansi, r.jalur || p.hash_kuitansi, p.hash_kuitansi = any(r.jalur), r.kedalaman + 1
      from rantai r join kesepakatan p on p.workspace_id=${ws} and p.hash_kuitansi=r.hash_sebelumnya
      where not r.siklus and r.kedalaman < 1000
    )
    select hash_kuitansi, hash_sebelumnya, kuitansi, siklus from rantai order by kedalaman`;
  if (!rows.length || rows.some((r) => r.siklus) || rows.at(-1)!.hash_sebelumnya !== null) return false;
  return rows.every((r) => !!r.kuitansi && hashDari(r.kuitansi) === r.hash_kuitansi && (r.kuitansi.hashSebelumnya ?? null) === r.hash_sebelumnya);
}

// FR-PROOF-04 (demo saja): ubah isi kuitansi bukti yang sedang dibuka tanpa memperbarui hash, lalu bisa dipulihkan.
// Guard demo diulang di SQL agar fungsi ini tidak bisa menyentuh seed atau workspace sungguhan dari jalur mana pun.
export async function ubahDiamDiam(tx: Tx, ws: string, ubah: boolean, hash: string) {
  if (!HASH.test(hash)) throw new Galat("BUKTI_TIDAK_DITEMUKAN", 404);
  const [k] = await tx`select k.id, k.kuitansi, k.hash_kuitansi from kesepakatan k join workspaces w on w.id=k.workspace_id
    where k.workspace_id=${ws} and k.hash_kuitansi=${hash} and w.demo and w.sesi_demo_id is not null and w.id<>${WORKSPACE_DEMO}
    for update of k`;
  if (!k) throw new Galat("BUKTI_TIDAK_DITEMUKAN", 404);
  const utuh = hashDari(k.kuitansi) === k.hash_kuitansi;
  if (ubah === utuh) {
    const isi = structuredClone(k.kuitansi) as { tenggat?: { jumlah?: unknown }[] };
    const pertama = isi.tenggat?.[0];
    if (!pertama || typeof pertama.jumlah !== "number") throw new Galat("DATA_BELUM_SAH", 409);
    pertama.jumlah += ubah ? 10 : -10;
    // Pulihkan hanya bila benar-benar mengembalikan isi asli; jangan terus mengurangi kuitansi yang rusak karena sebab lain.
    if (!ubah && hashDari(isi) !== k.hash_kuitansi) throw new Galat("DATA_BELUM_SAH", 409);
    await tx`update kesepakatan set kuitansi=${JSON.stringify(isi)}::text::jsonb where id=${k.id}`;
  }
  return { hash: String(k.hash_kuitansi) };
}
