import "server-only";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";
import type { HasilKapasitas, SahkanKapasitas, UbahKapasitas } from "@/server/kontrak-pemasok";

export async function bacaKapasitas(tx: Tx, workspace: string, dari: string, hari: number): Promise<HasilKapasitas> {
  const tahap = await tx<HasilKapasitas["tahap"]>`
    select t.id as "idTahap", t.kunci, t.nama, t.satuan, data.sel
    from public.tahap t
    cross join lateral (
      select jsonb_agg(jsonb_build_object(
        'tanggal', tanggal.nilai, 'jenisHari', coalesce(c.jenis_hari, 'tidak_diketahui'),
        'kapasitasNormal', c.kapasitas_normal, 'cadangan', c.cadangan, 'disahkanPada', c.disahkan_pada,
        'status', case when c.tahap_id is null then 'tidak_diketahui'
          when c.disahkan_pada is null then 'perkiraan' else 'sah' end,
        'terpakai', coalesce(a.jumlah, 0)
      ) order by tanggal.nilai) as sel
      from (select ${dari}::date + i as nilai from generate_series(0, ${hari}::integer - 1) i) tanggal
      left join public.kapasitas_harian c on c.workspace_id = t.workspace_id and c.tahap_id = t.id
        and c.tanggal = tanggal.nilai
      cross join lateral (
        select sum(a.jumlah) as jumlah from public.alokasi a
        left join public.kesepakatan k on k.id = a.kesepakatan_id
        where a.workspace_id = t.workspace_id and a.tahap_id = t.id and a.tanggal = tanggal.nilai
          and (k.status = 'aktif' or a.kesepakatan_id is null) and a.jenis not in ('lembur', 'cadangan_dilepas')
      ) a
    ) data
    where t.workspace_id = ${workspace} order by t.urutan
  `;
  return { tahap: [...tahap] };
}

export async function tulisKapasitas(tx: Tx, workspace: string, { sel }: UbahKapasitas) {
  const data = tx`jsonb_to_recordset(${tx.json(sel)}) s(
    "idTahap" uuid, tanggal date, "jenisHari" text, "kapasitasNormal" integer, cadangan integer
  )`;
  const [hariTidakValid] = await tx`
    select 1 from ${data} join public.workspaces w on w.id = ${workspace}
    where (s."jenisHari" = 'kerja' and extract(isodow from s.tanggal) > w.pola_hari_kerja)
      or (s."jenisHari" <> 'kerja' and exists (
        select 1 from public.pengecualian_lembur e
        where e.workspace_id = w.id and e.tahap_id = s."idTahap" and e.tanggal = s.tanggal
      ))
    limit 1
  `;
  if (hariTidakValid) throw new Galat("INPUT_TIDAK_VALID", 422);
  // FR-ORD-03: angka baru (dikurangi cadangan) tidak boleh lebih kecil dari unit yang sudah dijanjikan pada sel itu.
  const [bentrok] = await tx`
    select 1 from ${data}
    cross join lateral (
      select coalesce(sum(a.jumlah), 0) as terpakai from public.alokasi a
      left join public.kesepakatan k on k.id = a.kesepakatan_id
      where a.workspace_id = ${workspace} and a.tahap_id = s."idTahap" and a.tanggal = s.tanggal
        and a.jenis not in ('lembur', 'cadangan_dilepas') and (k.status = 'aktif' or a.kesepakatan_id is null)
    ) a
    where a.terpakai > 0 and (s."jenisHari" <> 'kerja' or s."kapasitasNormal" - s.cadangan < a.terpakai)
    limit 1
  `;
  if (bentrok) throw new Galat("KAPASITAS_DI_BAWAH_JANJI", 409);
  const berubah = tx`(c.jenis_hari, c.kapasitas_normal, c.cadangan)
    is distinct from (excluded.jenis_hari, excluded.kapasitas_normal, excluded.cadangan)`;
  const hasil = await tx`
    insert into public.kapasitas_harian as c (
      workspace_id, tahap_id, tanggal, jenis_hari, kapasitas_normal, cadangan
    )
    select ${workspace}, t.id, s.tanggal, s."jenisHari", s."kapasitasNormal", s.cadangan
    from ${data}
    join public.tahap t on t.workspace_id = ${workspace} and t.id = s."idTahap"
    on conflict (workspace_id, tahap_id, tanggal) do update set
      jenis_hari = excluded.jenis_hari, kapasitas_normal = excluded.kapasitas_normal, cadangan = excluded.cadangan,
      sumber = case when ${berubah} then 'manual' else c.sumber end,
      disahkan_oleh = case when ${berubah} then null else c.disahkan_oleh end,
      disahkan_pada = case when ${berubah} then null else c.disahkan_pada end
    returning c.tahap_id
  `;
  if (hasil.length !== sel.length) throw new Galat("AKSES_DITOLAK", 403);
  return { tersimpan: true as const };
}

export async function sahkanSel(tx: Tx, workspace: string, { sel }: SahkanKapasitas) {
  const hasil = await tx`
    update public.kapasitas_harian c
    set disahkan_pada = coalesce(c.disahkan_pada, statement_timestamp())
    from jsonb_to_recordset(${tx.json(sel)}) s("idTahap" uuid, tanggal date)
    where c.workspace_id = ${workspace} and c.tahap_id = s."idTahap" and c.tanggal = s.tanggal
    returning c.tahap_id
  `;
  if (hasil.length !== sel.length) throw new Galat("INPUT_TIDAK_VALID", 422);
  await tx`insert into public.log_audit(workspace_id, aktor, aksi, data)
    values (${workspace}, 'umkm', 'sahkan_kapasitas', ${tx.json({ sel })})`;
  return { tersimpan: true as const };
}
