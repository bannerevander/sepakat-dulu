begin;

-- [Data simulasi] Lima bengkel contoh di Pulau Jawa, tiga di Purwokerto (kota penyelenggara lomba). Dijalankan sekali
-- setelah demo.sql; pola sama dengan bengkel contoh Sumatera Utara (kapasitas sah, Δ sah, riwayat tenggat sintetis).
-- Alamat hanya tingkat kecamatan dan diberi tanda simulasi agar tidak menunjuk usaha sungguhan.
create temporary table jawa_bengkel (
  workspace_id uuid primary key,
  slug text not null,
  nama text not null,
  kota text not null,
  alamat text not null,
  sektor text not null,
  produk text[] not null,
  minimum integer not null,
  deskripsi text not null,
  ditepati integer,
  jatuh_tempo integer,
  template_kode text not null,
  bebas_awal integer not null,
  bebas_tengah integer not null,
  bebas_akhir integer not null,
  delta integer not null,
  unit_lembur integer,
  email text not null
) on commit drop;

insert into jawa_bengkel values
  ('20000000-0000-4000-8000-000000000007', 'konveksi-purwokerto-d', 'Konveksi Purwokerto-D', 'Purwokerto',
    'Kec. Purwokerto Utara, Kab. Banyumas, Jawa Tengah (alamat simulasi)', 'konveksi',
    array['seragam','kaos'], 50, 'Seragam batik kampus dan kaos komunitas, 9 penjahit.', 14, 15,
    'konveksi-v1', 250, 120, 250, 30, 15, 'purwokerto@test.com'),
  ('20000000-0000-4000-8000-000000000008', 'percetakan-banyumas', 'Percetakan Banyumas', 'Purwokerto',
    'Kec. Purwokerto Timur, Kab. Banyumas, Jawa Tengah (alamat simulasi)', 'percetakan',
    array['buku','kemasan'], 300, 'Buku acara kampus, brosur, dan kemasan oleh-oleh.', 19, 20,
    'percetakan-demo-medan-v1', 2500, 2500, 2000, 400, null, 'banyumas@test.com'),
  ('20000000-0000-4000-8000-000000000009', 'tas-kanvas-sokaraja', 'Tas Kanvas Sokaraja', 'Purwokerto',
    'Kec. Sokaraja, Kab. Banyumas, Jawa Tengah (alamat simulasi)', 'konveksi',
    array['tas'], 30, 'Tas kanvas dan goodie bag seminar, 6 penjahit rumahan.', 9, 10,
    'konveksi-demo-tembung-v1', 100, 60, 100, 15, 10, 'sokaraja@test.com'),
  ('20000000-0000-4000-8000-000000000010', 'konveksi-bandung-e', 'Konveksi Bandung-E', 'Bandung',
    'Kec. Coblong, Kota Bandung, Jawa Barat (alamat simulasi)', 'konveksi',
    array['kaos','tas'], 100, 'Kaos dan tas promosi untuk acara, 15 penjahit.', 21, 22,
    'konveksi-v1', 400, 220, 400, 50, 25, 'bandung@test.com'),
  ('20000000-0000-4000-8000-000000000011', 'kemasan-sidoarjo', 'Kemasan Sidoarjo', 'Sidoarjo',
    'Kec. Sidoarjo, Kab. Sidoarjo, Jawa Timur (alamat simulasi)', 'percetakan',
    array['kemasan'], 500, 'Kotak kemasan kue kering dan makanan.', null, null,
    'percetakan-demo-amplas-v1', 1500, 1500, 1200, 300, 150, 'sidoarjo@test.com');

insert into public.workspaces (id, nama, template_id, versi_template, demo, hari_tetap)
select d.workspace_id, d.nama, t.id, t.versi, true, date '2026-11-27'
from jawa_bengkel d join public.template_sektor t on t.kode = d.template_kode and t.versi = 1
on conflict (id) do nothing;

do $$
begin
  if (select count(*) from public.workspaces w join jawa_bengkel d on d.workspace_id = w.id) <> 5 then
    raise exception 'Template bengkel contoh belum ada: jalankan demo.sql lebih dulu';
  end if;
  if exists (select 1 from jawa_bengkel d join public.workspaces w on w.id = d.workspace_id where not w.demo) then
    raise exception 'ID tetap seed bentrok dengan workspace non-demo';
  end if;
end;
$$;

insert into public.profil_publik (
  workspace_id, slug, nama_tampil, kota, alamat, sektor, keluarga_produk, minimum_pesanan, deskripsi, tampil
)
select workspace_id, slug, nama, kota, alamat, sektor, produk, minimum, deskripsi, true
from jawa_bengkel
on conflict (workspace_id) do nothing;

insert into public.tahap (workspace_id, kunci, nama, urutan, satuan, lag_hari)
select d.workspace_id, elemen ->> 'kunci', elemen ->> 'nama', posisi, elemen ->> 'satuan', (elemen ->> 'lagHari')::smallint
from jawa_bengkel d
join public.workspaces w on w.id = d.workspace_id
join public.template_sektor t on t.id = w.template_id
cross join lateral jsonb_array_elements(t.konfigurasi -> 'tahap') with ordinality as j(elemen, posisi)
on conflict (workspace_id, kunci) do nothing;

insert into public.pengaturan_gangguan (workspace_id, tahap_id, delta, disahkan_pada)
select d.workspace_id, t.id, d.delta, timestamptz '2026-11-27 10:00:00+07'
from jawa_bengkel d join public.tahap t on t.workspace_id = d.workspace_id
  and t.kunci = case d.sektor when 'konveksi' then 'jahit' else 'cetak' end
on conflict (workspace_id, tahap_id) do nothing;

insert into public.kebijakan_lembur (
  workspace_id, tahap_id, jam_per_hari, jam_per_minggu, unit_per_jam, tarif_jam_pertama, tarif_jam_berikutnya, aktif,
  disahkan_pada
)
select d.workspace_id, t.id, 2, 10, d.unit_lembur, 75000, 75000, true, timestamptz '2026-11-27 10:00:00+07'
from jawa_bengkel d join public.tahap t on t.workspace_id = d.workspace_id
  and t.kunci = case d.sektor when 'konveksi' then 'jahit' else 'cetak' end
where d.unit_lembur is not null
on conflict (workspace_id, tahap_id) do nothing;

-- Kapasitas sah Senin–Jumat sampai akhir Januari 2027 (sama dengan rentang bengkel contoh lain).
insert into public.kapasitas_harian (
  workspace_id, tahap_id, tanggal, jenis_hari, kapasitas_normal, sumber, disahkan_pada
)
select d.workspace_id, t.id, h.tanggal::date, 'kerja',
  case t.urutan when 1 then d.bebas_awal when 2 then d.bebas_tengah else d.bebas_akhir end,
  'impor', timestamptz '2026-11-27 10:00:00+07'
from jawa_bengkel d join public.tahap t on t.workspace_id = d.workspace_id
cross join generate_series(date '2026-11-30', date '2027-01-29', interval '1 day') h(tanggal)
where extract(isodow from h.tanggal) <= 5
on conflict (workspace_id, tahap_id, tanggal) do nothing;

-- Statistik publik "x dari y tenggat ditepati" dari realisasi tenggat sintetis.
create temporary table jawa_pesanan (
  workspace_id uuid not null,
  kode text not null,
  label_pembeli text not null,
  produk text not null,
  jumlah integer not null,
  tanggal_tenggat date not null,
  terlambat boolean not null
) on commit drop;

insert into jawa_pesanan
select d.workspace_id, 'riwayat-demo-' || n, 'Pembeli simulasi ' || n, d.produk[1], d.minimum,
  date '2026-11-20' - 7 * ((n - 1) / 5) - (n - 1) % 5, n > d.ditepati
from jawa_bengkel d cross join lateral generate_series(1, coalesce(d.jatuh_tempo, 0)) n;

insert into public.pesanan (workspace_id, kode, label_pembeli, keluarga_produk, jumlah_total, jumlah_terserah, status)
select workspace_id, kode, label_pembeli, produk, jumlah, jumlah, 'selesai'
from jawa_pesanan
on conflict (workspace_id, kode) do nothing;

insert into public.penawaran (workspace_id, pesanan_id, versi, status, permintaan, versi_template, prasyarat_pada)
select d.workspace_id, p.id, 1, 'disepakati',
  jsonb_build_object(
    'dataSimulasi', true, 'templateId', w.template_id,
    'kelipatanBatch', t.konfigurasi -> 'kelipatanBatch',
    'aturanSerah', t.konfigurasi -> 'aturanSerah',
    'minimumWajib', d.jumlah,
    'prasyaratBisaDimajukan', false,
    'tenggat', jsonb_build_array(jsonb_build_object(
      'tanggal', d.tanggal_tenggat, 'batas', 'setelah_produksi', 'jumlah', d.jumlah, 'bolehDigeser', false
    ))
  ),
  w.versi_template,
  (d.tanggal_tenggat + time '07:00') at time zone w.zona_waktu
from jawa_pesanan d
join public.pesanan p on p.workspace_id = d.workspace_id and p.kode = d.kode
join public.workspaces w on w.id = p.workspace_id
join public.template_sektor t on t.id = w.template_id
on conflict (pesanan_id, versi) do nothing;

insert into public.opsi_penawaran (workspace_id, penawaran_id, urutan, tenggat, kartu_bukti)
select d.workspace_id, n.id, 1, n.permintaan -> 'tenggat', '{"dataSimulasi":true}'
from jawa_pesanan d
join public.pesanan p on p.workspace_id = d.workspace_id and p.kode = d.kode
join public.penawaran n on n.pesanan_id = p.id and n.versi = 1
on conflict (penawaran_id, urutan) do nothing;

insert into public.kesepakatan (workspace_id, pesanan_id, penawaran_id, opsi_id, status)
select d.workspace_id, p.id, n.id, o.id, 'selesai'
from jawa_pesanan d
join public.pesanan p on p.workspace_id = d.workspace_id and p.kode = d.kode
join public.penawaran n on n.pesanan_id = p.id and n.versi = 1
join public.opsi_penawaran o on o.penawaran_id = n.id and o.urutan = 1
on conflict (penawaran_id) do nothing;

insert into public.realisasi_tenggat (
  workspace_id, kesepakatan_id, urutan_tenggat, jumlah_aktual, siap_pada, diambil_pada, tiba_pada
)
select d.workspace_id, k.id, 1, d.jumlah, waktu.aktual, waktu.aktual, waktu.aktual
from jawa_pesanan d
join public.pesanan p on p.workspace_id = d.workspace_id and p.kode = d.kode
join public.kesepakatan k on k.pesanan_id = p.id
join public.workspaces w on w.id = d.workspace_id
cross join lateral (
  select (d.tanggal_tenggat + case when d.terlambat then 1 else 0 end + time '15:00') at time zone w.zona_waktu as aktual
) waktu
on conflict (kesepakatan_id, urutan_tenggat) do nothing;

-- D-26: mendaftar dengan email ini mengambil alih bengkel contoh (kata sandi dibuat pemilik sendiri).
insert into public.akun_bengkel (email, workspace_id)
select email, workspace_id from jawa_bengkel
on conflict do nothing;

-- Alamat simulasi tingkat kecamatan untuk enam bengkel contoh Sumatera Utara yang belum punya alamat.
update public.profil_publik p set alamat = v.alamat
from (values
  ('konveksi-medan-a', 'Kec. Medan Kota, Kota Medan, Sumatera Utara (alamat simulasi)'),
  ('konveksi-binjai-b', 'Kec. Binjai Kota, Kota Binjai, Sumatera Utara (alamat simulasi)'),
  ('sablon-deli-jaya', 'Kec. Percut Sei Tuan, Kab. Deli Serdang, Sumatera Utara (alamat simulasi)'),
  ('seragam-tembung', 'Kec. Medan Tembung, Kota Medan, Sumatera Utara (alamat simulasi)'),
  ('percetakan-medan-c', 'Kec. Medan Petisah, Kota Medan, Sumatera Utara (alamat simulasi)'),
  ('kemasan-amplas', 'Kec. Medan Amplas, Kota Medan, Sumatera Utara (alamat simulasi)')
) v(slug, alamat)
where p.slug = v.slug and p.alamat is null;

commit;
