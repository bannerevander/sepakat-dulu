import "server-only";
import type { Tx } from "@/server/konfirmasi/workspace";
import type { CatatMitra, HasilMitra, TawaranMitra } from "@/server/kontrak-pemasok";
import { periksaPeran } from "./http-pemasok";

const kolom = (tx: Tx) => tx`id, nama_samaran as "namaSamaran", jumlah, tanggal_siap::text as "tanggalSiap",
  slot_siap as "slotSiap", harga_per_unit as "hargaPerUnit", berlaku_sampai::text as "berlakuSampai", terpakai`;

export async function bacaMitra(tx: Tx, workspace: string): Promise<HasilMitra> {
  const tawaran = await tx<TawaranMitra[]>`
    select ${kolom(tx)} from public.tawaran_mitra where workspace_id = ${workspace}
    order by tanggal_siap, dibuat_pada desc, id
  `;
  return { tawaran: [...tawaran] };
}

export async function simpanMitra(tx: Tx, workspace: string, r: CatatMitra): Promise<TawaranMitra> {
  periksaPeran(r.peran, "pemilik");
  const [tawaran] = await tx<TawaranMitra[]>`
    insert into public.tawaran_mitra (
      workspace_id, nama_samaran, jumlah, tanggal_siap, slot_siap, harga_per_unit, berlaku_sampai
    )
    values (${workspace}, ${r.namaSamaran}, ${r.jumlah}, ${r.tanggalSiap}, ${r.slotSiap}, ${r.hargaPerUnit}, ${r.berlakuSampai})
    returning ${kolom(tx)}
  `;
  return tawaran;
}
