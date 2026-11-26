begin;

-- Bukti Sepakat (FR-PROOF): kesepakatan merujuk kunci workspace penandatangannya. Saat workspace dihapus
-- (reset/pembersihan sesi demo), kaskade menghapus kunci lebih dulu daripada kesepakatan; pemeriksaan
-- ditunda sampai commit agar keduanya terhapus bersama. Kesepakatan tetap tidak bisa merujuk kunci yang tidak ada.
alter table public.kesepakatan drop constraint kesepakatan_workspace_id_kid_workspace_fkey;
alter table public.kesepakatan add constraint kesepakatan_workspace_id_kid_workspace_fkey
  foreign key (workspace_id, kid_workspace) references public.kunci_workspace (workspace_id, kid)
  deferrable initially deferred;

commit;
