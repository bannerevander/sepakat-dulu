begin;

-- D-22: percakapan teks pembeli ↔ UMKM per penawaran. Pembeli tanpa akun (tautan bertoken), UMKM lewat akun.
-- Ikut terhapus bila penawaran/workspace dihapus. Tanpa lampiran dan tanpa data pribadi pekerja (H-08).
create table public.pesan_chat (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  penawaran_id uuid not null references public.penawaran (id) on delete cascade,
  pengirim text not null check (pengirim in ('pembeli', 'pemasok')),
  isi text not null check (char_length(isi) between 1 and 1000),
  -- clock_timestamp(): waktu sisip sebenarnya, bukan awal transaksi (R04-05).
  dibuat_pada timestamptz not null default clock_timestamp()
);
alter table public.pesan_chat enable row level security;
create index pesan_chat_penawaran_idx on public.pesan_chat (penawaran_id, dibuat_pada);
create index pesan_chat_workspace_idx on public.pesan_chat (workspace_id);

-- Penanda baca per sisi untuk "pesan baru" (dibaca = semua pesan sampai waktu ini sudah dilihat).
create table public.chat_dibaca (
  penawaran_id uuid primary key references public.penawaran (id) on delete cascade,
  pemasok_pada timestamptz,
  pembeli_pada timestamptz
);
alter table public.chat_dibaca enable row level security;

revoke all on table public.pesan_chat, public.chat_dibaca from public, anon, authenticated, service_role;

commit;
