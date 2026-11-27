begin;

-- D-26: dua jenis akun. UMKM memiliki satu workspace; pembeli tidak punya workspace.
alter table public.akun
  add column jenis text not null default 'umkm' check (jenis in ('umkm', 'pembeli'));

-- Permintaan dan pesanan terikat ke akun pembeli agar tersimpan di "Pesanan saya" dan chat tidak hilang.
alter table public.permintaan_masuk add column akun_pembeli_id uuid references public.akun (id) on delete set null;
alter table public.permintaan_terbuka add column akun_pembeli_id uuid references public.akun (id) on delete set null;
alter table public.pesanan add column akun_pembeli_id uuid references public.akun (id) on delete set null;
create index permintaan_masuk_pembeli_idx on public.permintaan_masuk (akun_pembeli_id) where akun_pembeli_id is not null;
create index permintaan_terbuka_pembeli_idx on public.permintaan_terbuka (akun_pembeli_id) where akun_pembeli_id is not null;
create index pesanan_pembeli_idx on public.pesanan (akun_pembeli_id) where akun_pembeli_id is not null;

-- Token kedua per tautan khusus pembeli pemilik pesanan ("Buka" dari Pesanan saya). Token UMKM tetap berlaku.
alter table public.tautan_pembeli
  add column hash_token_akun text unique check (hash_token_akun ~ '^[0-9a-f]{64}$');

-- Bengkel contoh dikelola akun sendiri: mendaftar dengan email ini mengambil alih workspace-nya.
create table public.akun_bengkel (
  email text primary key check (email = lower(email) and length(email) <= 254),
  workspace_id uuid not null unique references public.workspaces (id) on delete cascade
);
alter table public.akun_bengkel enable row level security;
revoke all on table public.akun_bengkel from public, anon, authenticated, service_role;

insert into public.akun_bengkel (email, workspace_id)
select v.email, v.ws::uuid
from (values
  ('binjai@test.com', '20000000-0000-4000-8000-000000000002'),
  ('deli@test.com', '20000000-0000-4000-8000-000000000003'),
  ('tembung@test.com', '20000000-0000-4000-8000-000000000004'),
  ('percetakan@test.com', '20000000-0000-4000-8000-000000000005'),
  ('kemasan@test.com', '20000000-0000-4000-8000-000000000006')
) as v (email, ws)
where exists (select 1 from public.workspaces w where w.id = v.ws::uuid);

-- Konveksi Medan-A (sumber data contoh) tidak diambil alih; profil publiknya pindah ke workspace pemilik@test.com
-- bila akun itu sudah terdaftar, sehingga permintaan dan chat pembeli masuk ke Kotak Masuk akun tersebut.
update public.profil_publik p set workspace_id = w.id, diubah_pada = now()
from public.akun a join public.workspaces w on w.akun_id = a.id
where a.email = 'pemilik@test.com' and p.workspace_id = '20000000-0000-4000-8000-000000000001'
  and not exists (select 1 from public.profil_publik q where q.workspace_id = w.id);

commit;
