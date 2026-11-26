begin;

create unique index workspaces_sesi_demo_idx on public.workspaces (sesi_demo_id)
  where sesi_demo_id is not null;
create index workspaces_umur_demo_idx on public.workspaces (dibuat_pada)
  where demo and sesi_demo_id is not null;

alter table public.kebijakan_lembur add column disahkan_pada timestamptz;
-- Kebijakan yang sudah aktif saat migrasi tetap berlaku.
update public.kebijakan_lembur set disahkan_pada = dibuat_pada;

-- Seed lama juga digunakan oleh pengujian instalasi baru. Penulis API selalu mengisi kolom ini eksplisit.
alter table public.kebijakan_lembur alter column disahkan_pada set default now();

create table public.tawaran_mitra (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  nama_samaran text not null check (char_length(nama_samaran) between 1 and 100),
  jumlah integer not null check (jumlah > 0),
  tanggal_siap date not null,
  slot_siap text not null check (slot_siap in ('sebelum_produksi', 'setelah_produksi')),
  harga_per_unit integer not null check (harga_per_unit >= 0),
  berlaku_sampai date not null,
  terpakai integer not null default 0 check (terpakai between 0 and jumlah),
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now()
);
alter table public.tawaran_mitra enable row level security;
revoke all on table public.tawaran_mitra from public, anon, authenticated;
grant select, insert, update, delete on table public.tawaran_mitra to service_role;
create index tawaran_mitra_workspace_tanggal_idx on public.tawaran_mitra (workspace_id, tanggal_siap);
create trigger tawaran_mitra_diubah_pada before update on public.tawaran_mitra
  for each row execute function public.tandai_diubah_pada();

commit;
