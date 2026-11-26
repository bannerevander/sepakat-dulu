begin;

create table public.pesanan (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kode text not null,
  label_pembeli text not null,
  keluarga_produk text not null,
  jumlah_total integer not null check (jumlah_total >= 0),
  jumlah_terserah integer not null default 0 check (jumlah_terserah between 0 and jumlah_total),
  stok_jadi integer not null default 0 check (stok_jadi between 0 and jumlah_total - jumlah_terserah),
  status text not null default 'draf',
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, kode)
);
alter table public.pesanan enable row level security;

create table public.penawaran (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  pesanan_id uuid not null,
  versi integer not null check (versi > 0),
  status text not null default 'draf' check (status in (
    'draf', 'menunggu_pengesahan', 'dibagikan', 'diusulkan_pembeli',
    'disepakati', 'ditolak', 'kedaluwarsa'
  )),
  permintaan jsonb not null check (jsonb_typeof(permintaan) = 'object'),
  versi_template integer not null check (versi_template > 0),
  prasyarat_pada timestamptz not null,
  sidik_jari_input text,
  berlaku_sampai timestamptz,
  disahkan_oleh uuid references public.pengguna (id) on delete set null,
  disahkan_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  unique (workspace_id, id),
  unique (pesanan_id, id),
  unique (pesanan_id, versi),
  foreign key (workspace_id, pesanan_id) references public.pesanan (workspace_id, id) on delete cascade,
  check (disahkan_oleh is null or disahkan_pada is not null)
);
alter table public.penawaran enable row level security;

create table public.opsi_penawaran (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  penawaran_id uuid not null,
  urutan integer not null check (urutan > 0),
  tuas jsonb not null default '[]' check (jsonb_typeof(tuas) = 'array'),
  tenggat jsonb not null check (jsonb_typeof(tenggat) = 'array'),
  biaya integer not null default 0 check (biaya >= 0),
  pemilik_tindakan text[] not null default '{}',
  pakai_lembur boolean not null default false,
  pakai_mitra boolean not null default false,
  kartu_bukti jsonb not null check (jsonb_typeof(kartu_bukti) = 'object'),
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  unique (penawaran_id, id),
  unique (penawaran_id, urutan),
  foreign key (workspace_id, penawaran_id) references public.penawaran (workspace_id, id) on delete cascade
);
alter table public.opsi_penawaran enable row level security;

create table public.tautan_pembeli (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  penawaran_id uuid not null unique,
  hash_token text not null unique check (hash_token ~ '^[0-9a-f]{64}$'),
  kedaluwarsa_pada timestamptz not null default (now() + interval '72 hours'),
  dicabut_pada timestamptz,
  kid_pembeli text,
  kunci_publik_pembeli_jwk jsonb check (jsonb_typeof(kunci_publik_pembeli_jwk) = 'object'),
  jawaban_minimum integer check (jawaban_minimum >= 0),
  jawaban_bertahap boolean,
  jawaban_pada timestamptz,
  kontak_pembeli text,
  kontak_dihapus_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, penawaran_id) references public.penawaran (workspace_id, id) on delete cascade,
  check (kontak_dihapus_pada is null or kontak_pembeli is null)
);
alter table public.tautan_pembeli enable row level security;

create table public.respons_pembeli (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  tautan_id uuid not null,
  jenis text not null check (jenis in ('pilih', 'usul', 'tolak')),
  persetujuan jsonb check (jsonb_typeof(persetujuan) = 'object'),
  hash_persetujuan text check (hash_persetujuan ~ '^[0-9a-f]{64}$'),
  tanda_pembeli text,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, tautan_id) references public.tautan_pembeli (workspace_id, id) on delete cascade,
  check (hash_persetujuan is null or persetujuan is not null),
  check (tanda_pembeli is null or hash_persetujuan is not null)
);
alter table public.respons_pembeli enable row level security;
create index respons_pembeli_tautan_idx on public.respons_pembeli (workspace_id, tautan_id);
create unique index respons_pembeli_persetujuan_aktif_idx
  on public.respons_pembeli (tautan_id) where jenis in ('pilih', 'usul');

create table public.kesepakatan (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  pesanan_id uuid not null,
  penawaran_id uuid not null unique,
  opsi_id uuid not null,
  respons_id uuid,
  status text not null default 'aktif' check (status in ('aktif', 'diganti', 'selesai')),
  kuitansi jsonb check (jsonb_typeof(kuitansi) = 'object'),
  hash_kuitansi text check (hash_kuitansi ~ '^[0-9a-f]{64}$'),
  hash_sebelumnya text,
  kid_workspace text,
  tanda_pemasok text,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, hash_kuitansi),
  unique (pesanan_id, id),
  foreign key (workspace_id, pesanan_id) references public.pesanan (workspace_id, id) on delete cascade,
  foreign key (pesanan_id, penawaran_id) references public.penawaran (pesanan_id, id),
  foreign key (penawaran_id, opsi_id) references public.opsi_penawaran (penawaran_id, id),
  foreign key (workspace_id, respons_id) references public.respons_pembeli (workspace_id, id),
  foreign key (workspace_id, kid_workspace) references public.kunci_workspace (workspace_id, kid),
  foreign key (workspace_id, hash_sebelumnya) references public.kesepakatan (workspace_id, hash_kuitansi),
  check (
    (kuitansi is null and hash_kuitansi is null and kid_workspace is null and tanda_pemasok is null
      and hash_sebelumnya is null)
    or (kuitansi is not null and hash_kuitansi is not null and kid_workspace is not null
      and tanda_pemasok is not null and hash_sebelumnya is distinct from hash_kuitansi)
  )
);
alter table public.kesepakatan enable row level security;
create index kesepakatan_pesanan_idx on public.kesepakatan (workspace_id, pesanan_id);
create index kesepakatan_hash_kuitansi_idx on public.kesepakatan (hash_kuitansi) where hash_kuitansi is not null;

create table public.alokasi (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  pesanan_id uuid,
  kesepakatan_id uuid,
  tahap_id uuid not null,
  tanggal date not null,
  jenis text not null check (jenis in (
    'normal', 'cadangan_pemulihan', 'cadangan_dilepas', 'lembur', 'kuota_mitra'
  )),
  jumlah integer not null check (jumlah >= 0),
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  foreign key (pesanan_id, kesepakatan_id) references public.kesepakatan (pesanan_id, id)
    match full on delete cascade,
  foreign key (workspace_id, tahap_id) references public.tahap (workspace_id, id) on delete cascade,
  check (jenis = 'kuota_mitra' or pesanan_id is not null)
);
alter table public.alokasi enable row level security;
create index alokasi_sel_idx on public.alokasi (workspace_id, tahap_id, tanggal);
create index alokasi_kesepakatan_idx on public.alokasi (pesanan_id, kesepakatan_id, tanggal);

-- Hanya reservasi kuota boleh merujuk pesanan workspace lain.
create function public.periksa_workspace_alokasi()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.jenis <> 'kuota_mitra' and not exists (
    select 1 from public.pesanan p
    where p.id = new.pesanan_id and p.workspace_id = new.workspace_id
  ) then
    raise exception 'Workspace alokasi harus sama dengan workspace pesanan'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.periksa_workspace_alokasi() from public, anon, authenticated, service_role;

create trigger alokasi_periksa_workspace
  before insert or update of jenis, workspace_id, pesanan_id on public.alokasi
  for each row execute function public.periksa_workspace_alokasi();

create table public.pengecualian_lembur (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  kesepakatan_id uuid not null,
  tahap_id uuid not null,
  tanggal date not null,
  jam integer not null check (jam between 1 and 4),
  biaya integer not null check (biaya >= 0),
  atestasi_persetujuan_pekerja boolean not null check (atestasi_persetujuan_pekerja),
  atestasi_upah boolean not null check (atestasi_upah),
  atestasi_konsumsi boolean not null default false check (jam < 4 or atestasi_konsumsi),
  jumlah_pekerja_setuju integer not null check (jumlah_pekerja_setuju > 0),
  disetujui_oleh uuid references public.pengguna (id) on delete set null,
  disetujui_pada timestamptz not null,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  unique (kesepakatan_id, tahap_id, tanggal),
  foreign key (workspace_id, kesepakatan_id) references public.kesepakatan (workspace_id, id) on delete cascade,
  foreign key (workspace_id, tahap_id, tanggal)
    references public.kapasitas_harian (workspace_id, tahap_id, tanggal)
);
alter table public.pengecualian_lembur enable row level security;
create index pengecualian_lembur_sel_idx on public.pengecualian_lembur (workspace_id, tahap_id, tanggal);

create table public.realisasi_tenggat (
  workspace_id uuid not null,
  kesepakatan_id uuid not null,
  urutan_tenggat integer not null check (urutan_tenggat between 1 and 2),
  jumlah_aktual integer not null check (jumlah_aktual >= 0),
  siap_pada timestamptz,
  diambil_pada timestamptz,
  tiba_pada timestamptz,
  alasan_selisih text,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  primary key (kesepakatan_id, urutan_tenggat),
  foreign key (workspace_id, kesepakatan_id) references public.kesepakatan (workspace_id, id) on delete cascade
);
alter table public.realisasi_tenggat enable row level security;
create index realisasi_tenggat_workspace_idx on public.realisasi_tenggat (workspace_id);

create table public.lapor_harian (
  workspace_id uuid not null,
  tahap_id uuid not null,
  keluarga_produk text not null,
  tanggal date not null,
  rencana integer not null check (rencana >= 0),
  aktual_lolos_qc integer not null check (aktual_lolos_qc >= 0),
  menit_lembur integer not null default 0 check (menit_lembur >= 0),
  dilaporkan_oleh uuid references public.pengguna (id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  primary key (workspace_id, tahap_id, keluarga_produk, tanggal),
  foreign key (workspace_id, tahap_id) references public.tahap (workspace_id, id) on delete cascade
);
alter table public.lapor_harian enable row level security;

create table public.kemitraan (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  mitra_workspace_id uuid not null references public.workspaces (id) on delete cascade,
  status text not null,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  primary key (workspace_id, mitra_workspace_id),
  check (workspace_id <> mitra_workspace_id)
);
alter table public.kemitraan enable row level security;
create index kemitraan_mitra_idx on public.kemitraan (mitra_workspace_id);

create table public.kuota_limpahan (
  id uuid primary key default gen_random_uuid(),
  mitra_workspace_id uuid not null references public.workspaces (id) on delete cascade,
  workspace_id uuid generated always as (mitra_workspace_id) stored,
  keluarga_produk text not null,
  tanggal date not null,
  slot_siap text not null check (slot_siap in ('sebelum_produksi', 'setelah_produksi')),
  jumlah integer not null check (jumlah >= 0),
  harga_per_unit integer not null check (harga_per_unit >= 0),
  berlaku_sampai timestamptz not null,
  terpakai integer not null default 0 check (terpakai between 0 and jumlah),
  ditarik_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now()
);
alter table public.kuota_limpahan enable row level security;
create index kuota_limpahan_mitra_tanggal_idx on public.kuota_limpahan (mitra_workspace_id, tanggal);

create table public.profil_publik (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  slug text not null unique,
  nama_tampil text not null,
  kota text not null,
  sektor text not null,
  keluarga_produk text[] not null check (cardinality(keluarga_produk) > 0),
  minimum_pesanan integer not null check (minimum_pesanan >= 0),
  deskripsi text not null,
  tampil boolean not null default false,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now()
);
alter table public.profil_publik enable row level security;
create index profil_publik_produk_tampil_idx on public.profil_publik using gin (keluarga_produk) where tampil;
create index profil_publik_kota_tampil_idx on public.profil_publik (kota) where tampil;

create table public.permintaan_masuk (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  keluarga_produk text not null,
  jumlah integer not null check (jumlah > 0),
  tanggal_wajib date not null,
  label_pembeli text not null,
  kontak_whatsapp text,
  catatan text check (char_length(catatan) <= 280),
  status text not null default 'baru' check (status in ('baru', 'dicatat', 'ditolak')),
  pesanan_id uuid,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  kontak_dihapus_pada timestamptz,
  foreign key (workspace_id, pesanan_id) references public.pesanan (workspace_id, id)
    on delete set null (pesanan_id),
  check (
    (kontak_dihapus_pada is null and nullif(btrim(kontak_whatsapp), '') is not null)
    or (kontak_dihapus_pada is not null and kontak_whatsapp is null and status <> 'baru')
  )
);
alter table public.permintaan_masuk enable row level security;
create index permintaan_masuk_kotak_masuk_idx on public.permintaan_masuk (workspace_id, status, dibuat_pada desc);

create table public.kunci_idempoten (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kunci text not null,
  digest_isi text not null,
  hasil jsonb not null,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  primary key (workspace_id, kunci)
);
alter table public.kunci_idempoten enable row level security;
create index kunci_idempoten_dibuat_pada_idx on public.kunci_idempoten (dibuat_pada);

create table public.log_audit (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  aktor text,
  aksi text not null,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object'),
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now()
);
alter table public.log_audit enable row level security;
create index log_audit_workspace_dibuat_pada_idx on public.log_audit (workspace_id, dibuat_pada desc);

revoke all on table public.pesanan, public.penawaran, public.opsi_penawaran, public.tautan_pembeli,
  public.respons_pembeli, public.kesepakatan, public.alokasi, public.pengecualian_lembur,
  public.realisasi_tenggat, public.lapor_harian, public.kemitraan, public.kuota_limpahan,
  public.profil_publik, public.permintaan_masuk, public.kunci_idempoten, public.log_audit
  from public, anon, authenticated;
revoke all on table public.log_audit from service_role;
grant select, insert on table public.log_audit to service_role;
grant select, insert, update, delete on table public.pesanan, public.penawaran,
  public.opsi_penawaran, public.tautan_pembeli, public.respons_pembeli, public.kesepakatan,
  public.alokasi, public.pengecualian_lembur, public.realisasi_tenggat, public.lapor_harian,
  public.kemitraan, public.kuota_limpahan, public.profil_publik, public.permintaan_masuk,
  public.kunci_idempoten to service_role;

create trigger pesanan_diubah_pada before update on public.pesanan
  for each row execute function public.tandai_diubah_pada();
create trigger penawaran_diubah_pada before update on public.penawaran
  for each row execute function public.tandai_diubah_pada();
create trigger opsi_penawaran_diubah_pada before update on public.opsi_penawaran
  for each row execute function public.tandai_diubah_pada();
create trigger tautan_pembeli_diubah_pada before update on public.tautan_pembeli
  for each row execute function public.tandai_diubah_pada();
create trigger respons_pembeli_diubah_pada before update on public.respons_pembeli
  for each row execute function public.tandai_diubah_pada();
create trigger kesepakatan_diubah_pada before update on public.kesepakatan
  for each row execute function public.tandai_diubah_pada();
create trigger alokasi_diubah_pada before update on public.alokasi
  for each row execute function public.tandai_diubah_pada();
create trigger pengecualian_lembur_diubah_pada before update on public.pengecualian_lembur
  for each row execute function public.tandai_diubah_pada();
create trigger realisasi_tenggat_diubah_pada before update on public.realisasi_tenggat
  for each row execute function public.tandai_diubah_pada();
create trigger lapor_harian_diubah_pada before update on public.lapor_harian
  for each row execute function public.tandai_diubah_pada();
create trigger kemitraan_diubah_pada before update on public.kemitraan
  for each row execute function public.tandai_diubah_pada();
create trigger kuota_limpahan_diubah_pada before update on public.kuota_limpahan
  for each row execute function public.tandai_diubah_pada();
create trigger profil_publik_diubah_pada before update on public.profil_publik
  for each row execute function public.tandai_diubah_pada();
create trigger permintaan_masuk_diubah_pada before update on public.permintaan_masuk
  for each row execute function public.tandai_diubah_pada();
create trigger kunci_idempoten_diubah_pada before update on public.kunci_idempoten
  for each row execute function public.tandai_diubah_pada();

commit;
