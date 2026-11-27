import "server-only";
import type { Tx } from "@/server/konfirmasi/workspace";
import type { DataKotakMasuk } from "./kontrak-kotak-masuk";

// Urutan pesanan data contoh pada akun percobaan juri (D-18); pesanan lain menyusul dari yang terbaru.
const KODE_SEED = ["k-demo", "sma-cendana", "desa-sunggal", "toko-pelita"];

export async function bacaKotakMasuk(sql: Tx, workspace: string): Promise<DataKotakMasuk> {
  const [hasil] = await sql<DataKotakMasuk[]>`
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
        -- D-22: pesan pembeli yang belum dibaca bengkel (penanda di Kotak Masuk).
        'pesanBaru', (select count(*) from public.pesan_chat c left join public.chat_dibaca d on d.penawaran_id = c.penawaran_id
          where c.penawaran_id = n.id and c.pengirim = 'pembeli' and c.dibuat_pada > coalesce(d.pemasok_pada, '-infinity'))::integer,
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
        'tanggalWajib', to_char(r.tanggal_wajib, 'YYYY-MM-DD'), 'catatan', r.catatan, 'kontak', r.kontak_whatsapp
      ) order by r.dibuat_pada desc, r.id) as daftar
      from public.permintaan_masuk r
      where r.workspace_id = w.id and r.status = 'baru'
    ) permintaan
    where w.id = ${workspace}
  `;
  return hasil ?? { pesanan: [], permintaan: [] };
}
