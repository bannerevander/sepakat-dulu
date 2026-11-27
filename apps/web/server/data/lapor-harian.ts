import "server-only";
import { sarankanDelta, type CatatanLaporHarian } from "@sepakat/engine";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";
import type { HasilSaran, InfoTahap, SimpanLaporHarian } from "@/server/kontrak-pemasok";
import { periksaPeran } from "./http-pemasok";

export async function tulisLaporHarian(tx: Tx, workspace: string, r: SimpanLaporHarian) {
  periksaPeran(r.peran, "kepala_produksi");
  const { idTahap, tanggal, keluargaProduk, rencana, aktualLolosQc, menitLembur } = r;
  const hasil = await tx`
    insert into public.lapor_harian (workspace_id, tahap_id, keluarga_produk, tanggal, rencana, aktual_lolos_qc, menit_lembur)
    select workspace_id, id, ${keluargaProduk}, ${tanggal}, ${rencana}, ${aktualLolosQc}, ${menitLembur}
    from public.tahap where workspace_id = ${workspace} and id = ${idTahap}
    on conflict (workspace_id, tahap_id, keluarga_produk, tanggal) do update
      set rencana = excluded.rencana, aktual_lolos_qc = excluded.aktual_lolos_qc, menit_lembur = excluded.menit_lembur
    returning tahap_id
  `;
  if (!hasil.length) throw new Galat("AKSES_DITOLAK", 403);
  return { tersimpan: true as const };
}

export async function bacaSaran(tx: Tx, workspace: string, keluargaProduk: string): Promise<HasilSaran> {
  const baris = await tx<(InfoTahap & { deltaSaatIni: number; laporan: CatatanLaporHarian[] })[]>`
    select t.id as "idTahap", t.kunci, t.nama, t.satuan, coalesce(g.delta, 0) as "deltaSaatIni", data.laporan
    from public.tahap t
    join public.workspaces w on w.id = t.workspace_id
    left join public.pengaturan_gangguan g on (g.workspace_id, g.tahap_id) = (t.workspace_id, t.id)
    cross join lateral (
      select coalesce(jsonb_agg(jsonb_build_object(
        'tanggal', r.tanggal, 'rencana', r.rencana, 'aktual', r.aktual_lolos_qc,
        'jenisHari', coalesce(c.jenis_hari, case when extract(isodow from r.tanggal) <= w.pola_hari_kerja
          then 'kerja' else 'istirahat' end)
      ) order by r.tanggal), '[]'::jsonb) as laporan
      from public.lapor_harian r
      left join public.kapasitas_harian c on (c.workspace_id, c.tahap_id, c.tanggal) = (r.workspace_id, r.tahap_id, r.tanggal)
      where r.workspace_id = w.id and r.tahap_id = t.id and r.keluarga_produk = ${keluargaProduk} and r.tanggal <= coalesce(w.hari_tetap, (clock_timestamp() at time zone w.zona_waktu)::date)
    ) data
    where w.id = ${workspace} order by t.urutan
  `;
  return {
    keluargaProduk,
    tahap: baris.map(({ deltaSaatIni, laporan, ...tahap }) => {
      const hasil = sarankanDelta({ kunciTahap: tahap.kunci, keluargaProduk, deltaSaatIni, laporan });
      return { ...tahap, deltaSaatIni, n: hasil.n, dari: hasil.rentangTanggal?.mulai ?? null,
        sampai: hasil.rentangTanggal?.akhir ?? null, saran: hasil.deltaSaran };
    }),
  };
}
