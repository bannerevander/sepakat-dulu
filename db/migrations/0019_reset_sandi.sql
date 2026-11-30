begin;

-- D-32: lupa kata sandi lewat email. Token sekali pakai (30 menit); yang disimpan hanya SHA-256-nya.
-- Satu token aktif per akun (unique akun_id): meminta lagi menimpa token lama secara atomik (R09-05).
create table public.reset_sandi (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  akun_id uuid not null unique references public.akun (id) on delete cascade,
  kedaluwarsa timestamptz not null,
  dibuat_pada timestamptz not null default now()
);
alter table public.reset_sandi enable row level security;
revoke all on table public.reset_sandi from public, anon, authenticated, service_role;

commit;
