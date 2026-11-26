import "server-only";
import { HARI_CARI } from "@/lib/cari/umum";
import type { periksaPermintaan } from "@/server/cari/validasi";
import { db } from "@/server/db";
import { WORKSPACE_DEMO } from "./kotak-masuk";

type PermintaanSah = Extract<ReturnType<typeof periksaPermintaan>, { jenis: "sah" }>["nilai"];

export async function simpanPermintaan(slug: string, r: PermintaanSah) {
  const sql = db();
  const [baris] = await sql<{ id: string; demo: boolean }[]>`
    insert into public.permintaan_masuk (
      workspace_id, keluarga_produk, jumlah, tanggal_wajib, label_pembeli, kontak_whatsapp, catatan
    )
    select p.workspace_id, ${r.produk}, ${r.jumlah}, ${HARI_CARI[r.hari]}::date, ${r.label}, ${r.kontak}, ${r.catatan}
    from public.profil_publik p
    where p.slug = ${slug} and p.tampil and ${r.produk} = any(p.keluarga_produk)
      and p.minimum_pesanan <= ${r.jumlah}
    for share of p
    returning id, exists (
      select 1 from public.workspaces w
      where w.id = permintaan_masuk.workspace_id and w.id = ${WORKSPACE_DEMO}::uuid
        and w.demo and w.sesi_demo_id is null
    ) as demo
  `;
  return baris ?? null;
}
