begin;

-- D-28: chat ala marketplace. Satu percakapan per (bengkel, akun pembeli), bisa dimulai sebelum ada pesanan.
-- Pesan berupa teks atau kartu penawaran (menggantikan kirim tautan lewat WhatsApp). Tanda dibaca per sisi.
create table public.percakapan (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  akun_pembeli_id uuid not null references public.akun (id) on delete cascade,
  dibaca_pembeli_pada timestamptz,
  dibaca_pemasok_pada timestamptz,
  pesan_terakhir_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  unique (workspace_id, akun_pembeli_id)
);
alter table public.percakapan enable row level security;
create index percakapan_pembeli_idx on public.percakapan (akun_pembeli_id, pesan_terakhir_pada desc);
create index percakapan_workspace_idx on public.percakapan (workspace_id, pesan_terakhir_pada desc);

create table public.pesan (
  id uuid primary key default gen_random_uuid(),
  percakapan_id uuid not null references public.percakapan (id) on delete cascade,
  pengirim text not null check (pengirim in ('pembeli', 'pemasok')),
  jenis text not null default 'teks' check (jenis in ('teks', 'penawaran')),
  isi text check (char_length(isi) between 1 and 1000),
  penawaran_id uuid references public.penawaran (id) on delete set null,
  dibuat_pada timestamptz not null default clock_timestamp(),
  check ((jenis = 'teks' and isi is not null and penawaran_id is null) or (jenis = 'penawaran' and isi is null))
);
alter table public.pesan enable row level security;
create index pesan_percakapan_idx on public.pesan (percakapan_id, dibuat_pada);
create index pesan_penawaran_idx on public.pesan (penawaran_id) where penawaran_id is not null;

-- "Terakhir online": diperbarui paling sering tiap 30 detik saat akun memakai aplikasi.
alter table public.akun add column terakhir_aktif timestamptz;

revoke all on table public.percakapan, public.pesan from public, anon, authenticated, service_role;

commit;
