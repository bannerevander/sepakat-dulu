begin;

-- D-20: satu foto usaha per workspace untuk kartu Cari bengkel (WebP/JPEG, diperkecil di browser, ≤ 300 KB).
create table public.foto_usaha (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  mime text not null check (mime in ('image/webp', 'image/jpeg')),
  data bytea not null check (octet_length(data) between 1 and 300000),
  versi integer not null default 1 check (versi > 0),
  diubah_pada timestamptz not null default now()
);
alter table public.foto_usaha enable row level security;
revoke all on table public.foto_usaha from public, anon, authenticated, service_role;

-- D-20: papan permintaan terbuka. Pembeli tanpa akun memasang kebutuhan; UMKM yang login melihat tanpa nomor WA.
-- Kontak hanya disalin ke permintaan_masuk milik UMKM yang menanggapi.
create table public.permintaan_terbuka (
  id uuid primary key default gen_random_uuid(),
  keluarga_produk text not null,
  jumlah integer not null check (jumlah between 1 and 20000),
  kota text not null default '',
  tanggal_wajib date not null,
  label_pembeli text not null check (char_length(label_pembeli) between 1 and 60),
  kontak_whatsapp text not null check (kontak_whatsapp ~ '^628[0-9]{7,12}$'),
  catatan text not null default '' check (char_length(catatan) <= 280),
  dibuat_pada timestamptz not null default now()
);
alter table public.permintaan_terbuka enable row level security;
create index permintaan_terbuka_tanggal_idx on public.permintaan_terbuka (tanggal_wajib, dibuat_pada desc);

create table public.tanggapan_terbuka (
  permintaan_id uuid not null references public.permintaan_terbuka (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  permintaan_masuk_id uuid not null references public.permintaan_masuk (id) on delete cascade,
  dibuat_pada timestamptz not null default now(),
  primary key (permintaan_id, workspace_id)
);
alter table public.tanggapan_terbuka enable row level security;
create index tanggapan_terbuka_workspace_idx on public.tanggapan_terbuka (workspace_id);

revoke all on table public.permintaan_terbuka, public.tanggapan_terbuka from public, anon, authenticated, service_role;

commit;
