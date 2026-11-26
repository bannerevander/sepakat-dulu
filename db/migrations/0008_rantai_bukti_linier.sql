begin;

-- Review R-01 (Gemini): rantai Bukti Sepakat harus linier per workspace — satu akar dan satu anak per induk —
-- ditegakkan DB, bukan hanya oleh kunci baris workspace di transaksi konfirmasi.
create unique index kesepakatan_rantai_akar_idx
  on public.kesepakatan (workspace_id)
  where hash_kuitansi is not null and hash_sebelumnya is null;
create unique index kesepakatan_rantai_anak_idx
  on public.kesepakatan (workspace_id, hash_sebelumnya)
  where hash_sebelumnya is not null;

-- 0007 menunda FK kunci untuk semua transaksi; cukup ditunda saat menghapus workspace (SET CONSTRAINTS ... DEFERRED).
alter table public.kesepakatan alter constraint kesepakatan_workspace_id_kid_workspace_fkey
  deferrable initially immediate;

commit;
