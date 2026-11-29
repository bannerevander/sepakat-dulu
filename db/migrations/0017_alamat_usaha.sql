begin;

-- Alamat lengkap usaha, diisi saat daftar (Siapkan usaha) atau di Profil publik; tampil di halaman profil bengkel.
-- Kota tetap di profil_publik.kota (dipakai pencarian).
alter table public.profil_publik
  add column alamat text check (alamat is null or char_length(alamat) between 1 and 300);

commit;
