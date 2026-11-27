begin;

-- D-18: website tanpa mode demo. "Hari ini" workspace = hari_tetap bila diisi (workspace contoh dan akun
-- percobaan juri, dibekukan 27 Nov 2026), selain itu tanggal sungguhan di zona waktu workspace.
alter table public.workspaces add column hari_tetap date;
update public.workspaces set hari_tetap = '2026-11-27' where demo and sesi_demo_id is null;

-- Email akun percobaan juri: saat mendaftar, workspace-nya diisi salinan data contoh K-DEMO.
create table public.akun_contoh (
  email text primary key check (email = lower(email) and length(email) <= 254),
  dibuat_pada timestamptz not null default now()
);
alter table public.akun_contoh enable row level security;
revoke all on table public.akun_contoh from public, anon, authenticated, service_role;

-- Bengkel contoh tetap bisa dicari selama penilaian: pola Senin–Jumat minggu 30 Nov diulang
-- sampai 29 Jan 2027 [Data simulasi]. Hanya workspace contoh (seed), tidak menimpa data yang ada.
insert into public.kapasitas_harian (
  workspace_id, tahap_id, tanggal, jenis_hari, kapasitas_normal, cadangan, sumber, disahkan_pada
)
select c.workspace_id, c.tahap_id, d.tanggal, c.jenis_hari, c.kapasitas_normal, c.cadangan, c.sumber, c.disahkan_pada
from generate_series('2026-12-14'::date, '2027-01-29'::date, interval '1 day') as d(tanggal)
join public.kapasitas_harian c on c.tanggal = '2026-11-30'::date + (extract(isodow from d.tanggal)::integer - 1)
join public.workspaces w on w.id = c.workspace_id and w.demo and w.sesi_demo_id is null
where extract(isodow from d.tanggal) <= 5
on conflict do nothing;

commit;
