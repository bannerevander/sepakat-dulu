begin;

create function public.tandai_diubah_pada()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.diubah_pada := pg_catalog.statement_timestamp();
  return new;
end;
$$;

revoke all on function public.tandai_diubah_pada() from public, anon, authenticated, service_role;

create table public.profil_yurisdiksi (
  kode text primary key,
  zona_waktu_default text not null,
  mata_uang text not null,
  hari_istirahat jsonb not null check (jsonb_typeof(hari_istirahat) = 'object'),
  batas_lembur jsonb not null,
  sumber_hukum text not null,
  versi integer not null check (versi > 0),
  -- Penambahan yurisdiksi memerlukan migrasi pagar lembur dan pembaruan mesin.
  constraint profil_yurisdiksi_batas_id check ((
    kode = 'ID'
    and batas_lembur = '{"hari":4,"minggu":18,"bulan":null,"kuartal":null,"tahun":null}'::jsonb
  ) is true)
);
alter table public.profil_yurisdiksi enable row level security;

create table public.template_sektor (
  id uuid primary key default gen_random_uuid(),
  kode text not null,
  versi integer not null check (versi > 0),
  konfigurasi jsonb not null check (jsonb_typeof(konfigurasi) = 'object'),
  unique (kode, versi),
  unique (id, versi)
);
alter table public.template_sektor enable row level security;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  zona_waktu text not null default 'Asia/Jakarta',
  mata_uang text not null default 'IDR',
  profil_yurisdiksi_kode text not null default 'ID' references public.profil_yurisdiksi (kode),
  pola_hari_kerja smallint not null default 5 check (pola_hari_kerja in (5, 6)),
  template_id uuid not null,
  versi_template integer not null,
  demo boolean not null default false,
  sesi_demo_id uuid check (sesi_demo_id is null or demo),
  kid_aktif text,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  foreign key (template_id, versi_template) references public.template_sektor (id, versi)
);
alter table public.workspaces enable row level security;

create table public.kunci_workspace (
  kid text not null,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kunci_publik_jwk jsonb not null check (jsonb_typeof(kunci_publik_jwk) = 'object'),
  kunci_privat_terenkripsi text not null,
  aktif_sejak timestamptz not null default now(),
  dicabut_pada timestamptz check (dicabut_pada >= aktif_sejak),
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  primary key (workspace_id, kid)
);
alter table public.kunci_workspace enable row level security;

alter table public.workspaces add constraint workspaces_kid_aktif_fkey
  foreign key (id, kid_aktif) references public.kunci_workspace (workspace_id, kid)
  on delete set null (kid_aktif);

create table public.pengguna (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  nama text not null,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now()
);
alter table public.pengguna enable row level security;

create table public.keanggotaan (
  pengguna_id uuid not null references public.pengguna (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  peran text[] not null check (
    cardinality(peran) > 0
    and peran <@ array['pemilik', 'admin', 'kepala_produksi']
  ),
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  primary key (workspace_id, pengguna_id)
);
alter table public.keanggotaan enable row level security;
create index keanggotaan_pengguna_idx on public.keanggotaan (pengguna_id);

create table public.tahap (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kunci text not null,
  nama text not null,
  urutan smallint not null check (urutan between 1 and 5),
  satuan text not null,
  lag_hari smallint not null default 0 check (lag_hari in (0, 1)),
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, kunci),
  unique (workspace_id, urutan),
  check (urutan > 1 or lag_hari = 0)
);
alter table public.tahap enable row level security;

create table public.kapasitas_harian (
  workspace_id uuid not null,
  tahap_id uuid not null,
  tanggal date not null,
  jenis_hari text not null check (jenis_hari in ('kerja', 'libur', 'istirahat')),
  kapasitas_normal integer not null check (kapasitas_normal >= 0),
  cadangan integer not null default 0 check (cadangan between 0 and kapasitas_normal),
  sumber text not null default 'manual' check (sumber in ('manual', 'kalibrasi', 'impor')),
  diisi_oleh uuid references public.pengguna (id) on delete set null,
  disahkan_oleh uuid references public.pengguna (id) on delete set null,
  disahkan_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  primary key (workspace_id, tahap_id, tanggal),
  foreign key (workspace_id, tahap_id) references public.tahap (workspace_id, id) on delete cascade,
  check (jenis_hari = 'kerja' or kapasitas_normal = 0),
  check (disahkan_oleh is null or disahkan_pada is not null)
);
alter table public.kapasitas_harian enable row level security;

create table public.kebijakan_lembur (
  workspace_id uuid not null,
  tahap_id uuid not null,
  jam_per_hari integer not null default 2,
  jam_per_minggu integer not null default 10,
  unit_per_jam numeric not null check (unit_per_jam >= 0 and unit_per_jam < 'Infinity'::numeric),
  tarif_jam_pertama integer not null check (tarif_jam_pertama >= 0),
  tarif_jam_berikutnya integer not null check (tarif_jam_berikutnya >= 0),
  aktif boolean not null default false,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  primary key (workspace_id, tahap_id),
  foreign key (workspace_id, tahap_id) references public.tahap (workspace_id, id) on delete cascade,
  constraint kebijakan_lembur_batas_id check (
    jam_per_hari between 0 and 4 and jam_per_minggu between 0 and 18
  )
);
alter table public.kebijakan_lembur enable row level security;

create table public.pengaturan_gangguan (
  workspace_id uuid not null,
  tahap_id uuid not null,
  delta integer not null default 0 check (delta >= 0),
  gamma integer not null default 1 check (gamma = 1),
  sumber text not null default 'manual' check (sumber in ('manual', 'kalibrasi')),
  n_data integer check (n_data >= 0),
  disahkan_oleh uuid references public.pengguna (id) on delete set null,
  disahkan_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  primary key (workspace_id, tahap_id),
  foreign key (workspace_id, tahap_id) references public.tahap (workspace_id, id) on delete cascade,
  check (disahkan_oleh is null or disahkan_pada is not null)
);
alter table public.pengaturan_gangguan enable row level security;

revoke all on table public.profil_yurisdiksi, public.template_sektor, public.workspaces,
  public.kunci_workspace, public.pengguna, public.keanggotaan, public.tahap,
  public.kapasitas_harian, public.kebijakan_lembur, public.pengaturan_gangguan
  from public, anon, authenticated;
revoke all on table public.profil_yurisdiksi, public.template_sektor from service_role;
grant select on table public.profil_yurisdiksi, public.template_sektor to service_role;
grant select, insert, update, delete on table public.workspaces, public.kunci_workspace,
  public.pengguna, public.keanggotaan, public.tahap, public.kapasitas_harian,
  public.kebijakan_lembur, public.pengaturan_gangguan to service_role;

create trigger workspaces_diubah_pada before update on public.workspaces
  for each row execute function public.tandai_diubah_pada();
create trigger kunci_workspace_diubah_pada before update on public.kunci_workspace
  for each row execute function public.tandai_diubah_pada();
create trigger pengguna_diubah_pada before update on public.pengguna
  for each row execute function public.tandai_diubah_pada();
create trigger keanggotaan_diubah_pada before update on public.keanggotaan
  for each row execute function public.tandai_diubah_pada();
create trigger tahap_diubah_pada before update on public.tahap
  for each row execute function public.tandai_diubah_pada();
create trigger kapasitas_harian_diubah_pada before update on public.kapasitas_harian
  for each row execute function public.tandai_diubah_pada();
create trigger kebijakan_lembur_diubah_pada before update on public.kebijakan_lembur
  for each row execute function public.tandai_diubah_pada();
create trigger pengaturan_gangguan_diubah_pada before update on public.pengaturan_gangguan
  for each row execute function public.tandai_diubah_pada();

commit;
