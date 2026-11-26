-- Jalankan setelah demo.sql pada database uji. Perubahan pengujian dibatalkan.
begin;

do $$
declare
  medan constant uuid := '20000000-0000-4000-8000-000000000001';
  binjai constant uuid := '20000000-0000-4000-8000-000000000002';
  jahit uuid;
  bengkel text;
begin
  if (select count(*) from pg_tables where schemaname = 'public') <> 26 or exists (
    select 1 from pg_tables
    where schemaname = 'public' and (
      not rowsecurity or has_table_privilege('anon', 'public.' || tablename, 'SELECT, INSERT, UPDATE, DELETE')
      or has_table_privilege('authenticated', 'public.' || tablename, 'SELECT, INSERT, UPDATE, DELETE')
    )
  ) or exists (select 1 from pg_policies where schemaname = 'public')
    or has_table_privilege('service_role', 'public.profil_yurisdiksi', 'UPDATE')
    or has_table_privilege('service_role', 'public.template_sektor', 'DELETE')
    or has_table_privilege('service_role', 'public.log_audit', 'UPDATE, DELETE') then
    raise exception 'Hak akses tabel public tidak sesuai';
  end if;
  raise notice '26 tabel RLS aktif, tanpa policy dan akses tabel peran browser';

  if (select count(*) from public.workspaces where demo) <> 6
    or (select count(*) from public.profil_publik where tampil) <> 6 then
    raise exception 'Jumlah profil demo tidak sesuai';
  end if;

  with harapan(slug, potong, tengah, akhir, delta, laju, batch, aturan, tepat, tempo) as (values
    ('konveksi-medan-a', 300, array[120,140,140,120,160,140,140,140,140,140], 300, 40, 20, 20, 'bertahap', 11, 12),
    ('konveksi-binjai-b', 400, array_fill(200, array[10]), 400, 50, null, 20, 'bertahap', 18, 19),
    ('sablon-deli-jaya', 500, array_fill(250, array[10]), 500, 60, 30, 50, 'bertahap', 0, 0),
    ('seragam-tembung', 120, array_fill(80, array[10]), 120, 20, 10, 10, 'bertahap', 7, 8),
    ('percetakan-medan-c', 3000, array_fill(3000, array[10]), 2000, 500, null, 100, 'wajib_lengkap', 23, 24),
    ('kemasan-amplas', 1200, array_fill(1200, array[10]), 1000, 300, 150, 100, 'wajib_lengkap', 0, 0)
  ), per_tahap as (
    select c.workspace_id, t.urutan,
      array_agg(c.tanggal order by c.tanggal) hari,
      array_agg((c.kapasitas_normal - c.cadangan - coalesce(a.jumlah, 0))::integer order by c.tanggal) bebas
    from public.kapasitas_harian c join public.tahap t on t.id = c.tahap_id
    left join lateral (
      select sum(jumlah) jumlah from public.alokasi a
      where a.workspace_id = c.workspace_id and a.tahap_id = c.tahap_id and a.tanggal = c.tanggal
    ) a on true
    where c.jenis_hari = 'kerja' and c.disahkan_pada is not null
    group by c.workspace_id, t.urutan
  ), statistik as (
    select r.workspace_id, count(*) tempo,
      count(*) filter (where (r.siap_pada at time zone w.zona_waktu)::date <=
        (o.tenggat -> (r.urutan_tenggat - 1) ->> 'tanggal')::date) tepat
    from public.realisasi_tenggat r
    join public.kesepakatan k on k.id = r.kesepakatan_id
    join public.opsi_penawaran o on o.id = k.opsi_id
    join public.workspaces w on w.id = r.workspace_id
    group by r.workspace_id
  ), kalender as (
    select array_agg(h::date order by h) hari
    from generate_series(date '2026-11-30', date '2026-12-11', interval '1 day') h
    where extract(isodow from h) <= 5
  )
  select e.slug into bengkel from harapan e
  cross join kalender
  left join public.profil_publik p on p.slug = e.slug and p.tampil
  left join public.workspaces w on w.id = p.workspace_id and w.demo
  left join public.template_sektor t on t.id = w.template_id
  left join per_tahap a on a.workspace_id = p.workspace_id and a.urutan = 1
  left join per_tahap b on b.workspace_id = p.workspace_id and b.urutan = 2
  left join per_tahap c on c.workspace_id = p.workspace_id and c.urutan = 3
  left join public.pengaturan_gangguan g on g.workspace_id = p.workspace_id and g.disahkan_pada is not null
  left join public.kebijakan_lembur l on l.workspace_id = p.workspace_id and l.aktif
  left join statistik s on s.workspace_id = p.workspace_id
  where a.hari is distinct from kalender.hari or b.hari is distinct from kalender.hari
    or c.hari is distinct from kalender.hari or a.bebas is distinct from array_fill(e.potong, array[10])
    or b.bebas is distinct from e.tengah or c.bebas is distinct from array_fill(e.akhir, array[10])
    or g.delta is distinct from e.delta or g.gamma is distinct from 1
    or l.unit_per_jam is distinct from e.laju
    or (l.aktif and (l.jam_per_hari, l.jam_per_minggu, l.tarif_jam_pertama, l.tarif_jam_berikutnya) <> (2,10,75000,75000))
    or (t.konfigurasi ->> 'kelipatanBatch')::integer is distinct from e.batch
    or t.konfigurasi ->> 'aturanSerah' is distinct from e.aturan
    or (coalesce(s.tepat, 0), coalesce(s.tempo, 0)) <> (e.tepat, e.tempo)
  limit 1;
  if bengkel is not null then raise exception 'Angka demo tidak sesuai untuk %', bengkel; end if;

  select id into strict jahit from public.tahap where workspace_id = medan and kunci = 'jahit';
  if not exists (
    select 1 from public.pesanan p join public.penawaran n on n.pesanan_id = p.id
    where p.workspace_id = medan and p.kode = 'k-demo' and p.jumlah_total = 500
      and n.prasyarat_pada = timestamptz '2026-12-01 07:00:00+07'
      and n.permintaan @> '{"minimumWajib":340,"prasyaratBisaDimajukan":true,"tenggat":[
        {"tanggal":"2026-12-03","batas":"setelah_produksi","jumlah":400,"bolehDigeser":false},
        {"tanggal":"2026-12-04","batas":"setelah_produksi","jumlah":100,"bolehDigeser":false}
      ]}'
  ) or (select count(distinct pesanan_id) from public.alokasi where workspace_id = medan) <> 2
    or (select array_agg(rencana - aktual_lolos_qc order by tanggal) from public.lapor_harian
        where workspace_id = medan and tahap_id = jahit) is distinct from array[0,0,0,0,20,20,40,40,40,40,60,0] then
    raise exception 'K-DEMO, alokasi lama, atau Lapor Harian tidak sesuai';
  end if;
  raise notice '6 profil, 180 sel kapasitas sah, 63 realisasi statistik dan data K-DEMO cocok';

  update public.kebijakan_lembur set jam_per_hari = 4, jam_per_minggu = 18
    where workspace_id = medan and tahap_id = jahit;
  begin
    update public.kebijakan_lembur set jam_per_hari = 5, aktif = false where workspace_id = medan and tahap_id = jahit;
    raise exception '5 jam/hari lolos';
  exception when check_violation then null;
  end;
  begin
    update public.kebijakan_lembur set jam_per_minggu = 19 where workspace_id = medan and tahap_id = jahit;
    raise exception '19 jam/minggu lolos';
  exception when check_violation then null;
  end;
  begin
    update public.profil_yurisdiksi set batas_lembur = '{"hari":5,"minggu":19}' where kode = 'ID';
    raise exception 'Peningkatan batas ID lolos';
  exception when check_violation then null;
  end;
  begin
    update public.pesanan set jumlah_terserah = jumlah_total + 1 where workspace_id = medan and kode = 'k-demo';
    raise exception 'Penyerahan melebihi total lolos';
  exception when check_violation then null;
  end;
  begin
    insert into public.kuota_limpahan (mitra_workspace_id, keluarga_produk, tanggal, slot_siap,
      jumlah, harga_per_unit, berlaku_sampai, terpakai)
    values (binjai, 'tas', '2026-12-01', 'setelah_produksi', 40, 8000, '2026-12-01 00:00+00', 41);
    raise exception 'Pemakaian melebihi kuota lolos';
  exception when check_violation then null;
  end;
  begin
    insert into public.permintaan_masuk (workspace_id, keluarga_produk, jumlah, tanggal_wajib,
      label_pembeli, kontak_whatsapp, catatan)
    values (medan, 'tas', 50, '2026-12-01', 'Pembeli uji', '00000', repeat('a', 281));
    raise exception 'Catatan 281 karakter lolos';
  exception when check_violation then null;
  end;
  begin
    update public.alokasi set workspace_id = binjai,
      tahap_id = (select id from public.tahap where workspace_id = binjai and kunci = 'jahit')
    where workspace_id = medan and tahap_id = jahit and jenis = 'normal';
    raise exception 'Alokasi normal lintas workspace lolos';
  exception when check_violation then null;
  end;
  begin
    insert into public.pengguna (id, email, nama) values (gen_random_uuid(), 'uji@example.invalid', 'Akun uji');
    raise exception 'Pengguna tanpa akun Supabase Auth lolos';
  exception when foreign_key_violation then null;
  end;
  raise notice 'Pagar 4/18, kuota, jumlah, panjang catatan, workspace alokasi, dan FK Supabase Auth lulus';

  delete from public.workspaces where id = medan;
  if exists (select 1 from public.alokasi where workspace_id = medan)
    or exists (select 1 from public.pesanan where workspace_id = medan) then
    raise exception 'Penghapusan workspace menyisakan data terkait';
  end if;
  raise notice 'Penghapusan workspace membersihkan data terkait';
end;
$$;

rollback;
