begin;

-- UX-14: nama tampilan opsional untuk akun pembeli (sapaan di beranda dan nama di chat UMKM), bukan potongan email.
alter table public.akun
  add column nama text check (nama is null or char_length(nama) between 1 and 60);

commit;
