import "server-only";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";
import { HARI_DEMO, WORKSPACE_DEMO } from "@/server/demo/konstanta";

// Akun percobaan juri (D-18): workspace nyata milik akun berisi salinan data contoh K-DEMO [Data simulasi],
// dengan "hari ini" dibekukan 27 Nov 2026 agar pesanan contoh tetap bisa diuji selama penilaian.
export async function salinContoh(tx: Tx, akun: string) {
  const [w] = await tx<{ id: string }[]>`
    insert into public.workspaces (
      nama, zona_waktu, mata_uang, profil_yurisdiksi_kode, pola_hari_kerja, template_id,
      versi_template, akun_id, hari_tetap
    )
    select nama, zona_waktu, mata_uang, profil_yurisdiksi_kode, pola_hari_kerja, template_id,
      versi_template, ${akun}, ${HARI_DEMO}
    from public.workspaces where id = ${WORKSPACE_DEMO} and demo and sesi_demo_id is null
    returning id
  `;
  if (!w) throw new Galat("LAYANAN_TIDAK_TERSEDIA", 503);
  const { id } = w;

  await tx`insert into public.tahap (workspace_id, kunci, nama, urutan, satuan, lag_hari)
    select ${id}, kunci, nama, urutan, satuan, lag_hari from public.tahap where workspace_id = ${WORKSPACE_DEMO}`;
  const tahap = tx`join public.tahap asal on asal.id = d.tahap_id
    join public.tahap t on t.workspace_id = ${id} and t.kunci = asal.kunci`;
  await tx`insert into public.kapasitas_harian (
      workspace_id, tahap_id, tanggal, jenis_hari, kapasitas_normal, cadangan, sumber, disahkan_pada
    )
    select ${id}, t.id, d.tanggal, d.jenis_hari, d.kapasitas_normal, d.cadangan, d.sumber, d.disahkan_pada
    from public.kapasitas_harian d ${tahap} where d.workspace_id = ${WORKSPACE_DEMO}`;
  await tx`insert into public.pengaturan_gangguan (
      workspace_id, tahap_id, delta, gamma, sumber, n_data, disahkan_pada
    )
    select ${id}, t.id, d.delta, d.gamma, d.sumber, d.n_data, d.disahkan_pada
    from public.pengaturan_gangguan d ${tahap} where d.workspace_id = ${WORKSPACE_DEMO}`;
  await tx`insert into public.kebijakan_lembur (
      workspace_id, tahap_id, jam_per_hari, jam_per_minggu, unit_per_jam, tarif_jam_pertama,
      tarif_jam_berikutnya, aktif, disahkan_pada
    )
    select ${id}, t.id, d.jam_per_hari, d.jam_per_minggu, d.unit_per_jam, d.tarif_jam_pertama,
      d.tarif_jam_berikutnya, d.aktif, d.disahkan_pada
    from public.kebijakan_lembur d ${tahap} where d.workspace_id = ${WORKSPACE_DEMO}`;
  await tx`insert into public.lapor_harian (
      workspace_id, tahap_id, keluarga_produk, tanggal, rencana, aktual_lolos_qc, menit_lembur
    )
    select ${id}, t.id, d.keluarga_produk, d.tanggal, d.rencana, d.aktual_lolos_qc, d.menit_lembur
    from public.lapor_harian d ${tahap} where d.workspace_id = ${WORKSPACE_DEMO}`;

  await tx`insert into public.pesanan (
      workspace_id, kode, label_pembeli, keluarga_produk, jumlah_total, jumlah_terserah, stok_jadi, status
    )
    select ${id}, kode, label_pembeli, keluarga_produk, jumlah_total, jumlah_terserah, stok_jadi, status
    from public.pesanan where workspace_id = ${WORKSPACE_DEMO}`;
  const pesanan = tx`join public.pesanan asal_p on asal_p.id = d.pesanan_id
    join public.pesanan p on p.workspace_id = ${id} and p.kode = asal_p.kode`;
  await tx`insert into public.penawaran (
      workspace_id, pesanan_id, versi, status, permintaan, versi_template, prasyarat_pada
    )
    select ${id}, p.id, d.versi, d.status, d.permintaan, d.versi_template, d.prasyarat_pada
    from public.penawaran d ${pesanan} where d.workspace_id = ${WORKSPACE_DEMO}`;
  const penawaran = tx`join public.penawaran asal_n on asal_n.id = d.penawaran_id
    join public.pesanan asal_p on asal_p.id = asal_n.pesanan_id
    join public.pesanan p on p.workspace_id = ${id} and p.kode = asal_p.kode
    join public.penawaran n on n.pesanan_id = p.id and n.versi = asal_n.versi`;
  await tx`insert into public.opsi_penawaran (
      workspace_id, penawaran_id, urutan, tuas, tenggat, biaya, pemilik_tindakan, pakai_lembur, pakai_mitra, kartu_bukti
    )
    select ${id}, n.id, d.urutan, d.tuas, d.tenggat, d.biaya, d.pemilik_tindakan, d.pakai_lembur, d.pakai_mitra, d.kartu_bukti
    from public.opsi_penawaran d ${penawaran} where d.workspace_id = ${WORKSPACE_DEMO}`;
  // Salinan janji historis hanya membawa data simulasi yang dipakai kalender dan dasbor.
  await tx`insert into public.kesepakatan (workspace_id, pesanan_id, penawaran_id, opsi_id, status)
    select ${id}, p.id, n.id, o.id, d.status from public.kesepakatan d ${penawaran}
    join public.opsi_penawaran asal_o on asal_o.id = d.opsi_id
    join public.opsi_penawaran o on o.penawaran_id = n.id and o.urutan = asal_o.urutan
    where d.workspace_id = ${WORKSPACE_DEMO}`;
  const kesepakatan = tx`join public.kesepakatan asal_k on asal_k.id = d.kesepakatan_id
    join public.penawaran asal_n on asal_n.id = asal_k.penawaran_id
    join public.pesanan asal_p on asal_p.id = asal_n.pesanan_id
    join public.pesanan p on p.workspace_id = ${id} and p.kode = asal_p.kode
    join public.penawaran n on n.pesanan_id = p.id and n.versi = asal_n.versi
    join public.kesepakatan k on k.penawaran_id = n.id`;
  await tx`insert into public.alokasi (workspace_id, tahap_id, tanggal, jenis, jumlah, pesanan_id, kesepakatan_id)
    select ${id}, t.id, d.tanggal, d.jenis, d.jumlah, p.id, k.id
    from public.alokasi d ${tahap} ${kesepakatan} where d.workspace_id = ${WORKSPACE_DEMO}`;
  await tx`insert into public.realisasi_tenggat (
      workspace_id, kesepakatan_id, urutan_tenggat, jumlah_aktual, siap_pada, diambil_pada, tiba_pada, alasan_selisih
    )
    select ${id}, k.id, d.urutan_tenggat, d.jumlah_aktual, d.siap_pada, d.diambil_pada, d.tiba_pada, d.alasan_selisih
    from public.realisasi_tenggat d ${kesepakatan} where d.workspace_id = ${WORKSPACE_DEMO}`;
  return id;
}
