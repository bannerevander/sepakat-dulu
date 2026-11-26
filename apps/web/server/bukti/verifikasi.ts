import "server-only";
import type postgres from "postgres";
import { kanonikalisasiJson, sha256Hex } from "@sepakat/engine";
import type { HasilVerifikasiBukti, SlotTenggat } from "../kontrak";
import { Galat, type Tx } from "../konfirmasi/workspace";
import { tandaSah } from "./kripto";

const HASH = /^[0-9a-f]{64}$/;
const hashDari = (kuitansi: unknown) => sha256Hex(kanonikalisasiJson(kuitansi));

type Kuitansi = {
  satuan?: string;
  tenggat?: (SlotTenggat & { jumlah: number })[];
  diterbitkanPada?: string;
  hashSebelumnya?: string | null;
};

// FR-PROOF-03, §8.9: hitung ulang hash, verifikasi tanda tangan pemasok (riwayat kid), periksa rantai.
// Respons sengaja tidak memuat hashSebelumnya, id, label pembeli, atau kontak.
export async function verifikasiBukti(sql: postgres.Sql, hash: string): Promise<HasilVerifikasiBukti> {
  if (!HASH.test(hash)) throw new Galat("BUKTI_TIDAK_DITEMUKAN", 404);
  return sql.begin(async (tx) => {
    const [k] = await tx`select k.workspace_id, k.kuitansi, k.hash_sebelumnya, k.tanda_pemasok, kw.kunci_publik_jwk, w.nama, w.demo
      from kesepakatan k join workspaces w on w.id=k.workspace_id
      left join kunci_workspace kw on kw.workspace_id=k.workspace_id and kw.kid=k.kid_workspace
      where k.hash_kuitansi=${hash} limit 1`;
    if (!k?.kuitansi) throw new Galat("BUKTI_TIDAK_DITEMUKAN", 404);
    const isi = k.kuitansi as Kuitansi;
    const utuh = hashDari(isi) === hash;
    const tandaPemasokSah = !!k.kunci_publik_jwk && (await tandaSah(k.kunci_publik_jwk, String(k.tanda_pemasok), isi));
    const rantaiUtuh = await rantaiCocok(tx, String(k.workspace_id), isi, k.hash_sebelumnya as string | null);
    return {
      status: utuh && tandaPemasokSah ? "utuh" : "berubah",
      tandaPemasokSah,
      rantaiUtuh,
      tandaPembeli: "tidak_ada",
      sidikJari8: hash.slice(0, 8).toUpperCase(),
      ringkasan: {
        namaUsaha: String(k.nama),
        satuan: isi.satuan ?? "",
        tenggat: (isi.tenggat ?? []).map(({ tanggal, batas, jumlah }) => ({ tanggal, batas, jumlah })),
        diterbitkanPada: isi.diterbitkanPada ?? "",
      },
      demo: !!k.demo,
    };
  });
}

// Mata rantai sebelumnya harus ada di workspace yang sama, isinya utuh, dan sama dengan yang tertulis di kuitansi.
async function rantaiCocok(tx: Tx, ws: string, isi: Kuitansi, kolom: string | null) {
  if ((isi.hashSebelumnya ?? null) !== kolom) return false;
  if (kolom === null) return true;
  const [s] = await tx`select kuitansi from kesepakatan where workspace_id=${ws} and hash_kuitansi=${kolom} limit 1`;
  return !!s?.kuitansi && hashDari(s.kuitansi) === kolom;
}

// FR-PROOF-04 (demo saja): ubah isi kuitansi terakhir sesi tanpa memperbarui hash, lalu bisa dipulihkan.
export async function ubahDiamDiam(tx: Tx, ws: string, ubah: boolean) {
  const [k] = await tx`select id, kuitansi, hash_kuitansi from kesepakatan
    where workspace_id=${ws} and hash_kuitansi is not null order by dibuat_pada desc limit 1 for update`;
  if (!k) throw new Galat("BUKTI_TIDAK_DITEMUKAN", 404);
  const utuh = hashDari(k.kuitansi) === k.hash_kuitansi;
  if (ubah === utuh) {
    const selisih = ubah ? 10 : -10;
    await tx`update kesepakatan set kuitansi = jsonb_set(kuitansi, '{tenggat,0,jumlah}',
      to_jsonb((kuitansi->'tenggat'->0->>'jumlah')::int + ${selisih})) where id=${k.id}`;
  }
  return { hash: String(k.hash_kuitansi) };
}
