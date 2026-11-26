import "server-only";
import { db } from "@/server/db";
import type { KotakMasukDemo } from "./kontrak-kotak-masuk";

export const WORKSPACE_DEMO = "20000000-0000-4000-8000-000000000001";

// Hanya pesanan simulasi yang menjadi bagian dari alur demo publik.
const KODE_SEED = ["k-demo", "sma-cendana", "desa-sunggal", "toko-pelita"];

export async function bacaKotakMasukDemo(workspace: string | null, idPermintaan: string[]): Promise<KotakMasukDemo | null> {
  if (workspace !== "demo") return null;
  const sql = db();
  const [hasil] = await sql<KotakMasukDemo[]>`
    with kode_seed as (
      select kode, urutan from jsonb_array_elements_text(${sql.json(KODE_SEED)})
        with ordinality as daftar(kode, urutan)
    )
    select coalesce(pesanan.daftar, '[]'::jsonb) as pesanan,
      coalesce(permintaan.daftar, '[]'::jsonb) as permintaan
    from public.workspaces w
    cross join lateral (
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'kode', p.kode, 'label', p.label_pembeli, 'produk', p.keluarga_produk,
        'jumlah', p.jumlah_total, 'status', p.status, 'statusPenawaran', n.status,
        'tanggalWajib', n.permintaan -> 'tenggat' -> -1 ->> 'tanggal'
      ) order by seed.urutan) as daftar
      from public.pesanan p
      join kode_seed seed on seed.kode = p.kode
      left join lateral (
        select n.status, n.permintaan from public.penawaran n
        where n.workspace_id = p.workspace_id and n.pesanan_id = p.id
        order by n.versi desc limit 1
      ) n on true
      where p.workspace_id = w.id
    ) pesanan
    cross join lateral (
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'label', r.label_pembeli, 'produk', r.keluarga_produk, 'jumlah', r.jumlah,
        'tanggalWajib', to_char(r.tanggal_wajib, 'YYYY-MM-DD'), 'catatan', r.catatan
      ) order by r.dibuat_pada desc, r.id) as daftar
      from public.permintaan_masuk r
      where r.workspace_id = w.id and r.status = 'baru' and r.id in (
        select id::uuid from jsonb_array_elements_text(${sql.json(idPermintaan)}) as daftar(id)
      )
    ) permintaan
    where w.id = ${WORKSPACE_DEMO}::uuid and w.demo and w.sesi_demo_id is null
  `;
  return hasil ?? null;
}
