begin;

-- Temuan review Neon R03-02: persetujuan pekerja terikat pada rencana lembur yang ditanyakan (tahap, tanggal, jam).
-- Bila pilihan pembeli berubah sehingga rencana lembur berbeda, tautan lama tidak berlaku dan suara lama tidak dihitung.
-- Undangan lama tanpa sidik jari (null) otomatis dianggap tidak berlaku; kepala produksi membuat tautan baru.
alter table public.undangan_lembur add column hash_lembur text check (hash_lembur ~ '^[0-9a-f]{64}$');

commit;
