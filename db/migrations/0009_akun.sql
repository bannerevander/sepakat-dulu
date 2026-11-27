begin;

-- Login email + kata sandi (D-16). Kata sandi hanya tersimpan sebagai hash scrypt bergaram.
create table public.akun (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and length(email) <= 254),
  sandi_hash text not null,
  dibuat_pada timestamptz not null default now()
);
create unique index akun_email_idx on public.akun (email);
alter table public.akun enable row level security;
revoke all on table public.akun from public, anon, authenticated, service_role;

-- Satu akun = satu workspace nyata (bukan demo). Hapus akun menghapus workspace.
alter table public.workspaces
  add column akun_id uuid unique references public.akun (id) on delete cascade,
  add constraint workspaces_akun_bukan_demo check (akun_id is null or not demo);

commit;
