begin;

create table public.batas_laju (
  kunci text primary key check (kunci ~ '^[0-9a-f]{64}$'),
  slot jsonb not null default '[]' check (jsonb_typeof(slot) = 'array'),
  kedaluwarsa_pada timestamptz not null default '-infinity'
);
alter table public.batas_laju enable row level security;
create index batas_laju_kedaluwarsa_idx on public.batas_laju (kedaluwarsa_pada);

revoke all on table public.batas_laju from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.batas_laju to service_role;

commit;
