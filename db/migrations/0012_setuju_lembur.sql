begin;

-- FR-GATE-03 (P1): tautan persetujuan lembur digital untuk perangkat pekerja. Tanpa akun dan tanpa nama:
-- yang disimpan hanya hash token undangan, hash perangkat, dan jawaban ya/tidak (dihitung agregat, H-08).
create table public.undangan_lembur (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  penawaran_id uuid not null unique references public.penawaran (id) on delete cascade,
  hash_token text not null unique check (hash_token ~ '^[0-9a-f]{64}$'),
  kedaluwarsa_pada timestamptz not null,
  dibuat_pada timestamptz not null default now()
);
alter table public.undangan_lembur enable row level security;

create table public.jawaban_lembur (
  undangan_id uuid not null references public.undangan_lembur (id) on delete cascade,
  perangkat text not null check (perangkat ~ '^[0-9a-f]{64}$'),
  setuju boolean not null,
  diubah_pada timestamptz not null default now(),
  primary key (undangan_id, perangkat)
);
alter table public.jawaban_lembur enable row level security;

revoke all on table public.undangan_lembur, public.jawaban_lembur from public, anon, authenticated, service_role;

commit;
