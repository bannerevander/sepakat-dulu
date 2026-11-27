begin;

-- [Data simulasi] K-DEMO dan enam profil pencarian. ID workspace tetap untuk instalasi demo.
create temporary table demo_bengkel (
  workspace_id uuid primary key,
  slug text not null,
  nama text not null,
  kota text not null,
  sektor text not null,
  produk text[] not null,
  minimum integer not null,
  deskripsi text not null,
  ditepati integer,
  jatuh_tempo integer,
  template_kode text not null,
  bebas_awal integer not null,
  bebas_tengah integer[] not null,
  bebas_akhir integer not null,
  delta integer not null,
  unit_lembur integer
) on commit drop;

insert into demo_bengkel values
  ('20000000-0000-4000-8000-000000000001', 'konveksi-medan-a', 'Konveksi Medan-A', 'Medan', 'konveksi',
    array['tas','kaos'], 100, 'Tas kanvas dan kaos untuk acara, 12 penjahit.', 11, 12,
    'konveksi-v1', 300, array[120,140,140,120,160,140,140,140,140,140], 300, 40, 20),
  ('20000000-0000-4000-8000-000000000002', 'konveksi-binjai-b', 'Konveksi Binjai-B', 'Binjai', 'konveksi',
    array['tas','seragam'], 200, 'Seragam sekolah dan kantor, tas seminar.', 18, 19,
    'konveksi-v1', 400, array[200], 400, 50, null),
  ('20000000-0000-4000-8000-000000000003', 'sablon-deli-jaya', 'Sablon Deli Jaya', 'Deli Serdang', 'konveksi',
    array['kaos'], 50, 'Kaos sablon untuk komunitas dan acara.', null, null,
    'konveksi-demo-sablon-v1', 500, array[250], 500, 60, 30),
  ('20000000-0000-4000-8000-000000000004', 'seragam-tembung', 'Seragam Tembung', 'Medan', 'konveksi',
    array['seragam','kaos'], 20, 'Usaha kecil, 4 penjahit, rapi untuk pesanan sedikit.', 7, 8,
    'konveksi-demo-tembung-v1', 120, array[80], 120, 20, 10),
  ('20000000-0000-4000-8000-000000000005', 'percetakan-medan-c', 'Percetakan Medan-C', 'Medan', 'percetakan',
    array['buku','kemasan'], 500, 'Buku acara, katalog, dan kotak kemasan.', 23, 24,
    'percetakan-demo-medan-v1', 3000, array[3000], 2000, 500, null),
  ('20000000-0000-4000-8000-000000000006', 'kemasan-amplas', 'Kemasan Amplas', 'Medan', 'percetakan',
    array['kemasan'], 300, 'Kotak kemasan makanan dan oleh-oleh.', null, null,
    'percetakan-demo-amplas-v1', 1200, array[1200], 1000, 300, 150);

insert into public.template_sektor (kode, versi, konfigurasi)
select v.kode, 1, jsonb_set(
  jsonb_set(t.konfigurasi, '{kelipatanBatch}', to_jsonb(v.batch)),
  '{tahap,1,unitPerJam}', to_jsonb(v.laju)
)
from public.template_sektor t
cross join (values ('konveksi-demo-sablon-v1', 50, 30), ('konveksi-demo-tembung-v1', 10, 10)) v(kode, batch, laju)
where t.kode = 'konveksi-v1' and t.versi = 1
on conflict (kode, versi) do nothing;

insert into public.template_sektor (kode, versi, konfigurasi)
select v.kode, 1, jsonb_build_object(
  'kelipatanBatch', 100, 'aturanSerah', 'wajib_lengkap', 'definisiSiap', 'Selesai potong lipat',
  'tahap', jsonb_build_array(
    jsonb_build_object('kunci', 'cetak', 'nama', 'Cetak', 'satuan', 'unit', 'lagHari', 0, 'unitPerJam', v.laju),
    '{"kunci":"kering","nama":"Kering","satuan":"unit","lagHari":1,"unitPerJam":0}'::jsonb,
    '{"kunci":"potong","nama":"Potong lipat","satuan":"unit","lagHari":0,"unitPerJam":0}'::jsonb
  )
)
from (values ('percetakan-demo-medan-v1', 0), ('percetakan-demo-amplas-v1', 150)) v(kode, laju)
on conflict (kode, versi) do nothing;

insert into public.workspaces (id, nama, template_id, versi_template, demo)
select d.workspace_id, d.nama, t.id, t.versi, true
from demo_bengkel d join public.template_sektor t on t.kode = d.template_kode and t.versi = 1
on conflict (id) do nothing;

do $$
begin
  perform w.id from public.workspaces w join demo_bengkel d on d.workspace_id = w.id
    order by w.id for update of w;
  if exists (
    select 1 from demo_bengkel d join public.workspaces w on w.id = d.workspace_id
    where not w.demo
  ) then
    raise exception 'ID tetap seed bentrok dengan workspace non-demo';
  end if;
end;
$$;

insert into public.profil_publik (
  workspace_id, slug, nama_tampil, kota, sektor, keluarga_produk, minimum_pesanan, deskripsi, tampil
)
select workspace_id, slug, nama, kota, sektor, produk, minimum, deskripsi, true
from demo_bengkel
on conflict (workspace_id) do nothing;

insert into public.tahap (workspace_id, kunci, nama, urutan, satuan, lag_hari)
select d.workspace_id, elemen ->> 'kunci', elemen ->> 'nama', posisi,
  case when d.slug = 'konveksi-medan-a' then 'tas' else elemen ->> 'satuan' end,
  (elemen ->> 'lagHari')::smallint
from demo_bengkel d
join public.workspaces w on w.id = d.workspace_id
join public.template_sektor t on t.id = w.template_id
cross join lateral jsonb_array_elements(t.konfigurasi -> 'tahap') with ordinality as j(elemen, posisi)
on conflict (workspace_id, kunci) do nothing;

insert into public.pengaturan_gangguan (workspace_id, tahap_id, delta, disahkan_pada)
select d.workspace_id, t.id, d.delta, timestamptz '2026-11-27 10:00:00+07'
from demo_bengkel d join public.tahap t on t.workspace_id = d.workspace_id
  and t.kunci = case d.sektor when 'konveksi' then 'jahit' else 'cetak' end
on conflict (workspace_id, tahap_id) do nothing;

insert into public.kebijakan_lembur (
  workspace_id, tahap_id, jam_per_hari, jam_per_minggu, unit_per_jam, tarif_jam_pertama, tarif_jam_berikutnya, aktif,
  disahkan_pada
)
select d.workspace_id, t.id, 2, 10, d.unit_lembur, 75000, 75000, true, timestamptz '2026-11-27 10:00:00+07'
from demo_bengkel d join public.tahap t on t.workspace_id = d.workspace_id
  and t.kunci = case d.sektor when 'konveksi' then 'jahit' else 'cetak' end
where d.unit_lembur is not null
on conflict (workspace_id, tahap_id) do nothing;

-- Dua janji awal tetap aktif saat K-DEMO diuji. SMA Cendana punya permintaan revisi versi 2.
create temporary table demo_janji_awal (kode text primary key, tanggal date, jumlah integer) on commit drop;
insert into demo_janji_awal values ('sma-cendana', '2026-12-02', 120), ('toko-pelita', '2026-12-04', 200);

with hari_kerja as (
  select date '2026-11-30' + hari as tanggal, row_number() over (order by hari) as urutan
  from generate_series(0, 11) hari
  where hari not in (5, 6)
)
insert into public.kapasitas_harian (
  workspace_id, tahap_id, tanggal, jenis_hari, kapasitas_normal, sumber, disahkan_pada
)
select d.workspace_id, t.id, h.tanggal, 'kerja',
  case t.urutan when 1 then d.bebas_awal
    when 2 then coalesce(d.bebas_tengah[h.urutan], d.bebas_tengah[1])
    else d.bebas_akhir
  end + coalesce(a.jumlah, 0),
  'impor', timestamptz '2026-11-27 10:00:00+07'
from demo_bengkel d join public.tahap t on t.workspace_id = d.workspace_id
cross join hari_kerja h
left join demo_janji_awal a on a.tanggal = h.tanggal and d.slug = 'konveksi-medan-a'
on conflict (workspace_id, tahap_id, tanggal) do nothing;

insert into public.lapor_harian (workspace_id, tahap_id, keluarga_produk, tanggal, rencana, aktual_lolos_qc)
select t.workspace_id, t.id, 'tas',
  date '2026-11-02' + 7 * ((h.urutan - 1)::integer / 5) + (h.urutan - 1)::integer % 5,
  140, 140 - h.kurang
from public.tahap t
join demo_bengkel d on d.workspace_id = t.workspace_id and d.slug = 'konveksi-medan-a'
cross join unnest(array[0,0,0,0,20,20,40,40,40,40,60,0]) with ordinality h(kurang, urutan)
where t.kunci = 'jahit'
on conflict (workspace_id, tahap_id, keluarga_produk, tanggal) do nothing;

create temporary table demo_pesanan (
  workspace_id uuid not null,
  kode text not null,
  label_pembeli text not null,
  produk text not null,
  jumlah integer not null,
  status text not null,
  tanggal_tenggat date not null,
  disepakati boolean not null,
  terlambat boolean
) on commit drop;

insert into demo_pesanan
select d.workspace_id, v.kode, v.label, v.produk, v.jumlah, v.status, v.tanggal, v.disepakati, null
from demo_bengkel d cross join (values
  ('k-demo', 'Panitia Pameran UMKM', 'tas', 500, 'draf', date '2026-12-03', false),
  ('sma-cendana', 'SMA Cendana', 'kaos', 120, 'aktif', date '2026-12-02', true),
  ('desa-sunggal', 'Kantor Desa Sunggal', 'seragam', 80, 'draf', date '2026-12-07', false),
  ('toko-pelita', 'Toko Buku Pelita', 'buku', 200, 'aktif', date '2026-12-04', true)
) v(kode, label, produk, jumlah, status, tanggal, disepakati)
where d.slug = 'konveksi-medan-a';

-- Statistik publik berasal dari realisasi tenggat sintetis sesuai angka di profil demo.
insert into demo_pesanan
select d.workspace_id, 'riwayat-demo-' || n, 'Pembeli simulasi ' || n, d.produk[1], d.minimum,
  'selesai', date '2026-11-20' - 7 * ((n - 1) / 5) - (n - 1) % 5, true, n > d.ditepati
from demo_bengkel d cross join lateral generate_series(1, d.jatuh_tempo) n;

insert into public.pesanan (workspace_id, kode, label_pembeli, keluarga_produk, jumlah_total, jumlah_terserah, status)
select workspace_id, kode, label_pembeli, produk, jumlah,
  case when status = 'selesai' then jumlah else 0 end, status
from demo_pesanan
on conflict (workspace_id, kode) do nothing;

insert into public.penawaran (
  workspace_id, pesanan_id, versi, status, permintaan, versi_template, prasyarat_pada
)
select d.workspace_id, p.id, v.versi,
  case when v.versi = 2 then 'menunggu_pengesahan' when d.disepakati then 'disepakati'
    when d.kode = 'desa-sunggal' then 'dibagikan' else 'draf'
  end,
  jsonb_build_object(
    'dataSimulasi', true, 'templateId', w.template_id,
    'kelipatanBatch', t.konfigurasi -> 'kelipatanBatch',
    'aturanSerah', t.konfigurasi -> 'aturanSerah',
    'minimumWajib', case when d.kode = 'k-demo' then 340 else d.jumlah end,
    'prasyaratBisaDimajukan', d.kode = 'k-demo',
    'tenggat', case when d.kode = 'k-demo'
      then '[{"tanggal":"2026-12-03","batas":"setelah_produksi","jumlah":400,"bolehDigeser":false},
             {"tanggal":"2026-12-04","batas":"setelah_produksi","jumlah":100,"bolehDigeser":false}]'::jsonb
      else jsonb_build_array(jsonb_build_object(
        'tanggal', d.tanggal_tenggat, 'batas', 'setelah_produksi', 'jumlah', d.jumlah, 'bolehDigeser', false
      ))
    end
  ),
  w.versi_template,
  (case when d.kode = 'k-demo' then date '2026-12-01' else d.tanggal_tenggat end + time '07:00')
    at time zone w.zona_waktu
from demo_pesanan d
join public.pesanan p on p.workspace_id = d.workspace_id and p.kode = d.kode
join public.workspaces w on w.id = p.workspace_id
join public.template_sektor t on t.id = w.template_id
cross join lateral generate_series(1, case when d.kode = 'sma-cendana' then 2 else 1 end) v(versi)
on conflict (pesanan_id, versi) do nothing;

insert into public.opsi_penawaran (workspace_id, penawaran_id, urutan, tenggat, kartu_bukti)
select d.workspace_id, n.id, 1, n.permintaan -> 'tenggat', '{"dataSimulasi":true}'
from demo_pesanan d
join public.pesanan p on p.workspace_id = d.workspace_id and p.kode = d.kode
join public.penawaran n on n.pesanan_id = p.id and n.versi = 1
where d.disepakati
on conflict (penawaran_id, urutan) do nothing;

insert into public.kesepakatan (workspace_id, pesanan_id, penawaran_id, opsi_id, status)
select d.workspace_id, p.id, n.id, o.id, d.status
from demo_pesanan d
join public.pesanan p on p.workspace_id = d.workspace_id and p.kode = d.kode
join public.penawaran n on n.pesanan_id = p.id and n.versi = 1
join public.opsi_penawaran o on o.penawaran_id = n.id and o.urutan = 1
where d.disepakati
on conflict (penawaran_id) do nothing;

insert into public.alokasi (id, workspace_id, pesanan_id, kesepakatan_id, tahap_id, tanggal, jenis, jumlah)
select md5('seed-demo/alokasi/' || d.kode || '/' || t.kunci)::uuid,
  d.workspace_id, p.id, k.id, t.id, a.tanggal, 'normal', a.jumlah
from demo_janji_awal a join demo_pesanan d on d.kode = a.kode
join public.pesanan p on p.workspace_id = d.workspace_id and p.kode = d.kode
join public.kesepakatan k on k.pesanan_id = p.id and k.status = 'aktif'
join public.tahap t on t.workspace_id = d.workspace_id
on conflict (id) do nothing;

insert into public.realisasi_tenggat (
  workspace_id, kesepakatan_id, urutan_tenggat, jumlah_aktual, siap_pada, diambil_pada, tiba_pada
)
select d.workspace_id, k.id, 1, d.jumlah, waktu.aktual, waktu.aktual, waktu.aktual
from demo_pesanan d
join public.pesanan p on p.workspace_id = d.workspace_id and p.kode = d.kode
join public.kesepakatan k on k.pesanan_id = p.id and k.status = 'selesai'
join public.workspaces w on w.id = d.workspace_id
cross join lateral (
  select (d.tanggal_tenggat + case when d.terlambat then 1 else 0 end + time '15:00') at time zone w.zona_waktu as aktual
) waktu
where d.terlambat is not null
on conflict (kesepakatan_id, urutan_tenggat) do nothing;

-- D-18 (sama dengan migrasi 0010, untuk DB uji yang di-seed setelah migrasi).
update public.workspaces set hari_tetap = '2026-11-27' where demo and sesi_demo_id is null;

-- Bengkel contoh tetap bisa dicari selama penilaian: pola Senin–Jumat minggu 30 Nov diulang
-- sampai 29 Jan 2027 [Data simulasi]. Hanya workspace contoh (seed), tidak menimpa data yang ada.
insert into public.kapasitas_harian (
  workspace_id, tahap_id, tanggal, jenis_hari, kapasitas_normal, cadangan, sumber, disahkan_pada
)
select c.workspace_id, c.tahap_id, d.tanggal, c.jenis_hari, c.kapasitas_normal, c.cadangan, c.sumber, c.disahkan_pada
from generate_series('2026-12-14'::date, '2027-01-29'::date, interval '1 day') as d(tanggal)
join public.kapasitas_harian c on c.tanggal = '2026-11-30'::date + (extract(isodow from d.tanggal)::integer - 1)
join public.workspaces w on w.id = c.workspace_id and w.demo and w.sesi_demo_id is null
where extract(isodow from d.tanggal) <= 5
on conflict do nothing;

-- D-26 (sama dengan migrasi 0015): bengkel contoh dikelola akun sendiri; mendaftar dengan email ini mengambil alih.
insert into public.akun_bengkel (email, workspace_id) values
  ('binjai@test.com', '20000000-0000-4000-8000-000000000002'),
  ('deli@test.com', '20000000-0000-4000-8000-000000000003'),
  ('tembung@test.com', '20000000-0000-4000-8000-000000000004'),
  ('percetakan@test.com', '20000000-0000-4000-8000-000000000005'),
  ('kemasan@test.com', '20000000-0000-4000-8000-000000000006')
on conflict do nothing;

commit;
