import "server-only";
import { WORKSPACE_DEMO } from "@/server/demo/sesi";
import type { Tx } from "@/server/konfirmasi/workspace";
import type { KotakMasukDemo } from "./kontrak-kotak-masuk";

export { WORKSPACE_DEMO };

// Hanya pesanan simulasi yang menjadi bagian dari alur demo publik.
const KODE_SEED = ["k-demo", "sma-cendana", "desa-sunggal", "toko-pelita"];

export async function bacaKotakMasukDemo(sql: Tx, workspace: string, idPermintaan: string[]): Promise<KotakMasukDemo> {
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
        'jumlah', p.jumlah_total, 'status', p.status, 'statusPenawaran', n.status, 'idPenawaran', n.id,
        'tanggalWajib', n.permintaan -> 'tenggat' -> -1 ->> 'tanggal'
      ) order by seed.urutan nulls last, p.dibuat_pada desc, p.id) as daftar
      from public.pesanan p
      left join kode_seed seed on seed.kode = p.kode
      left join lateral (
        select n.id, n.status, n.permintaan from public.penawaran n
        where n.workspace_id = p.workspace_id and n.pesanan_id = p.id
        order by n.versi desc limit 1
      ) n on true
      where p.workspace_id = w.id and p.kode not like 'riwayat-demo-%'
    ) pesanan
    cross join lateral (
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'label', r.label_pembeli, 'produk', r.keluarga_produk, 'jumlah', r.jumlah,
        'tanggalWajib', to_char(r.tanggal_wajib, 'YYYY-MM-DD'), 'catatan', r.catatan
      ) order by r.dibuat_pada desc, r.id) as daftar
      from public.permintaan_masuk r
      join public.workspaces asal on asal.id = r.workspace_id and asal.demo and asal.sesi_demo_id is null
      where r.workspace_id = ${WORKSPACE_DEMO} and r.status = 'baru' and r.id in (
        select id::uuid from jsonb_array_elements_text(${sql.json(idPermintaan)}) as daftar(id)
      )
    ) permintaan
    where w.id = ${workspace} and w.demo and w.sesi_demo_id is not null
  `;
  return hasil ?? { pesanan: [], permintaan: [] };
}
