begin;

insert into public.profil_yurisdiksi (
  kode, zona_waktu_default, mata_uang, hari_istirahat, batas_lembur, sumber_hukum, versi
) values (
  'ID', 'Asia/Jakarta', 'IDR', '{"5":[6,7],"6":[7]}',
  '{"hari":4,"minggu":18,"bulan":null,"kuartal":null,"tahun":null}',
  'PP No. 35 Tahun 2021 Pasal 26 · https://peraturan.go.id/id/pp-no-35-tahun-2021', 1
);

insert into public.template_sektor (kode, versi, konfigurasi) values
  ('konveksi-v1', 1, '{
    "kelipatanBatch":20,
    "aturanSerah":"bertahap",
    "definisiSiap":"Lolos QC",
    "tahap":[
      {"kunci":"potong","nama":"Potong","satuan":"unit","lagHari":0,"unitPerJam":0},
      {"kunci":"jahit","nama":"Jahit","satuan":"unit","lagHari":0,"unitPerJam":20},
      {"kunci":"qc","nama":"QC","satuan":"unit","lagHari":0,"unitPerJam":0}
    ]
  }'),
  ('percetakan-v1', 1, '{
    "kelipatanBatch":10,
    "aturanSerah":"wajib_lengkap",
    "definisiSiap":"Selesai jilid",
    "tahap":[
      {"kunci":"cetak","nama":"Cetak","satuan":"buku","lagHari":0,"unitPerJam":0},
      {"kunci":"jilid","nama":"Jilid","satuan":"buku","lagHari":1,"unitPerJam":10}
    ]
  }');

commit;
