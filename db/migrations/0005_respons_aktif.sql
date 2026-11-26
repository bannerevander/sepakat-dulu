begin;

-- Simpan jawaban lama saat pembeli memilih ulang lewat tautan yang sama.
alter table public.respons_pembeli add column aktif boolean not null default true;
drop index public.respons_pembeli_persetujuan_aktif_idx;
create unique index respons_pembeli_persetujuan_aktif_idx on public.respons_pembeli (tautan_id)
  where aktif and jenis in ('pilih','usul');

commit;
