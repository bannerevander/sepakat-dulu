import "server-only";
import type { Tx } from "@/server/konfirmasi/workspace";
import type { HasilDasbor } from "@/server/kontrak-pemasok";
import { statistikProfil } from "./profil-publik";

export async function bacaDasbor(tx: Tx, workspace: string, rentang: number): Promise<HasilDasbor> {
  const [w] = await tx<{ dari: string; sampai: string }[]>`
    select (h.hari - (${rentang}::integer - 1))::text as dari, h.hari::text as sampai
    from (select coalesce(w.hari_tetap, (clock_timestamp() at time zone w.zona_waktu)::date) as hari from public.workspaces w where w.id = ${workspace}) h
  `;

  const [angka] = await tx<{
    tepat: number; tempo: number; ditahan: number; konfirmasi: number;
    lolos: number; pengecualian: number; realisasi: number; batas: number | null; mitra: number;
  }[]>`
    select statistik.tepat, statistik.tempo, audit.ditahan, audit.konfirmasi, audit.lolos,
      coalesce((select sum(e.jam) * 60 from public.pengecualian_lembur e
        join public.kesepakatan k on k.id = e.kesepakatan_id and k.status in ('aktif', 'selesai')
        where e.workspace_id = w.id and e.tanggal between ${w.dari} and ${w.sampai}), 0)::double precision as pengecualian,
      coalesce((select sum(menit_lembur) from public.lapor_harian
        where workspace_id = w.id and tanggal between ${w.dari} and ${w.sampai}), 0)::double precision as realisasi,
      (select sum(jam_per_minggu) * 60 from public.kebijakan_lembur
        where workspace_id = w.id and aktif and disahkan_pada is not null)::integer as batas,
      mitra.jumlah as mitra
    from public.workspaces w
    ${statistikProfil(tx, { dari: w.dari, sampai: w.sampai })}
    cross join lateral (
      select count(distinct data ->> 'idPesanan') filter (where aksi = 'janji_ditahan')::integer as ditahan,
        count(*) filter (where aksi = 'konfirmasi')::integer as konfirmasi,
        count(*) filter (where aksi = 'konfirmasi' and data ? 'idKesepakatan')::integer as lolos
      from public.log_audit a where a.workspace_id = w.id
        and a.dibuat_pada >= statement_timestamp() - make_interval(days => ${rentang})
    ) audit
    cross join lateral (
      select coalesce(sum(case when pg_input_is_valid(tuas ->> 'jumlahUnit', 'integer')
        then greatest(0, (tuas ->> 'jumlahUnit')::integer) end), 0)::double precision as jumlah
      from public.kesepakatan k
      join public.opsi_penawaran o on o.id = k.opsi_id and o.pakai_mitra
      cross join lateral jsonb_array_elements(o.tuas) tuas
      where k.workspace_id = w.id and k.status in ('aktif','selesai') and tuas ->> 'kode' = 'L6'
        and k.dibuat_pada >= statement_timestamp() - make_interval(days => ${rentang})
    ) mitra
    where w.id = ${workspace}
  `;

  const akurasi = await tx<HasilDasbor["akurasi"]>`
    select t.id as "idTahap", t.kunci, t.nama, t.satuan,
      (1 - sum(abs(r.rencana::bigint - r.aktual_lolos_qc))::double precision / nullif(sum(r.rencana), 0)) as nilai
    from public.tahap t
    left join public.lapor_harian r on (r.workspace_id, r.tahap_id) = (t.workspace_id, t.id)
      and r.tanggal between ${w.dari} and ${w.sampai}
    where t.workspace_id = ${workspace}
    group by t.id order by t.urutan
  `;

  return {
    ...w,
    ditepati: angka.tempo >= 5 ? { pembilang: angka.tepat, penyebut: angka.tempo } : null,
    ditahan: angka.ditahan,
    lembur: angka.batas === null ? null : {
      menitPengecualian: angka.pengecualian, menitRealisasi: angka.realisasi, batasMenitMingguan: angka.batas,
    },
    unitMitra: angka.mitra,
    pesananLainAman: angka.konfirmasi ? { pembilang: angka.lolos, penyebut: angka.konfirmasi } : null,
    akurasi: [...akurasi],
  };
}
