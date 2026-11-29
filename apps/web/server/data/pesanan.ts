import "server-only";
import { randomUUID } from "node:crypto";
import { cariJalanAman } from "@sepakat/engine";
import { z } from "zod";
import { bacaInput } from "@/server/konfirmasi/input";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";
import type { catatPesanan, HasilCatatPesanan, HasilUjiPenawaran } from "@/server/kontrak-pemasok";

const batchTemplate = z.number().int().positive();

export async function simpanPesanan(tx: Tx, workspace: string, r: z.output<typeof catatPesanan>): Promise<HasilCatatPesanan> {
  const { labelPembeli, keluargaProduk, jumlahTotal, jumlahTerserah, stokJadi, prasyarat,
    aturanSerah, minimumWajib, prasyaratBisaDimajukan, tenggat, idPermintaan } = r;
  if (stokJadi > jumlahTotal - jumlahTerserah) {
    throw new Galat("INPUT_TIDAK_VALID", 422, undefined, ["STOK_MELEBIHI_SISA_SERAH"]);
  }
  const [w] = await tx`
    select w.template_id, w.versi_template, w.zona_waktu, t.konfigurasi -> 'kelipatanBatch' as batch
    from public.workspaces w join public.template_sektor t on (t.id, t.versi) = (w.template_id, w.versi_template)
    where w.id = ${workspace}
  `;
  const kelipatanBatch = batchTemplate.parse(w.batch);
  const [p] = await tx<{ id: string }[]>`
    insert into public.pesanan (workspace_id, kode, label_pembeli, keluarga_produk, jumlah_total, jumlah_terserah, stok_jadi)
    values (${workspace}, ${randomUUID()}, ${labelPembeli}, ${keluargaProduk}, ${jumlahTotal}, ${jumlahTerserah}, ${stokJadi})
    returning id
  `;
  if (idPermintaan) {
    // Hanya permintaan milik workspace ini yang masih baru; pembelinya ikut ke pesanan (D-26).
    const [minta] = await tx<{ akun_pembeli_id: string | null }[]>`
      update public.permintaan_masuk set status = 'dicatat', pesanan_id = ${p.id}, diubah_pada = now()
      where id = ${idPermintaan} and workspace_id = ${workspace} and status = 'baru'
      returning akun_pembeli_id`;
    if (minta?.akun_pembeli_id) await tx`update public.pesanan set akun_pembeli_id = ${minta.akun_pembeli_id} where id = ${p.id}`;
  }
  const permintaan = {
    dataSimulasi: true, templateId: String(w.template_id), kelipatanBatch,
    aturanSerah, minimumWajib, prasyaratBisaDimajukan, tenggat,
  };
  const [n] = await tx<{ id: string }[]>`
    insert into public.penawaran (workspace_id, pesanan_id, versi, permintaan, versi_template, prasyarat_pada)
    values (${workspace}, ${p.id}, 1, ${tx.json(permintaan)}, ${w.versi_template},
      (${prasyarat}::date + time '07:00') at time zone ${w.zona_waktu})
    returning id
  `;
  // Jika input mesin tidak valid, kedua INSERT dibatalkan oleh transaksi rute.
  const keadaan = await bacaInput(tx, n.id, true);
  const hasil = cariJalanAman(keadaan.input);
  if (keadaan.inputSah && (hasil.statusAsli === "rapuh" || hasil.status === "ditahan")) {
    await tx`insert into public.log_audit (workspace_id, aktor, aksi, data)
      values (${workspace}, 'umkm', 'janji_ditahan', ${tx.json({ idPenawaran: n.id, idPesanan: p.id })})`;
  }
  return { idPesanan: p.id, idPenawaran: n.id };
}

/**
 * FR-CONF-03 · Revisi janji yang sudah dikunci: membuat versi penawaran baru untuk pesanan yang sama. Janji lama
 * tetap berlaku sampai versi baru dikunci; transaksi konfirmasi lalu menggantinya mulai hari ini (§10.3).
 */
export async function simpanRevisi(tx: Tx, workspace: string, idLama: string, r: z.output<typeof catatPesanan>): Promise<HasilCatatPesanan> {
  const [lama] = await tx<{ pesanan: string; versi: number; jumlah: number }[]>`
    select n.pesanan_id as pesanan, n.versi, o.jumlah_total as jumlah
    from public.penawaran n join public.pesanan o on o.id = n.pesanan_id
    where n.id = ${idLama} and n.workspace_id = ${workspace}
      and exists (select 1 from public.kesepakatan k where k.penawaran_id = n.id and k.status = 'aktif'
        and not exists (select 1 from public.realisasi_tenggat r where r.kesepakatan_id = k.id))
      and not exists (select 1 from public.penawaran x where x.pesanan_id = n.pesanan_id and x.versi > n.versi)`;
  if (!lama) throw new Galat("PENAWARAN_TIDAK_AKTIF", 409);
  // Jumlah pesanan tidak berubah lewat revisi; yang direvisi jadwalnya.
  if (r.jumlahTotal !== lama.jumlah) throw new Galat("INPUT_TIDAK_VALID", 422);
  const [w] = await tx`
    select w.template_id, w.versi_template, w.zona_waktu, t.konfigurasi -> 'kelipatanBatch' as batch
    from public.workspaces w join public.template_sektor t on (t.id, t.versi) = (w.template_id, w.versi_template)
    where w.id = ${workspace}`;
  const permintaan = {
    dataSimulasi: true, templateId: String(w.template_id), kelipatanBatch: batchTemplate.parse(w.batch),
    aturanSerah: r.aturanSerah, minimumWajib: r.minimumWajib, prasyaratBisaDimajukan: r.prasyaratBisaDimajukan, tenggat: r.tenggat,
  };
  const [n] = await tx<{ id: string }[]>`
    insert into public.penawaran (workspace_id, pesanan_id, versi, permintaan, versi_template, prasyarat_pada)
    values (${workspace}, ${lama.pesanan}, ${lama.versi + 1}, ${tx.json(permintaan)}, ${w.versi_template},
      (${r.prasyarat}::date + time '07:00') at time zone ${w.zona_waktu})
    returning id`;
  await bacaInput(tx, n.id, true);
  await tx`insert into public.log_audit (workspace_id, aktor, aksi, data)
    values (${workspace}, 'umkm', 'revisi_janji', ${tx.json({ idPenawaranLama: idLama, idPenawaran: n.id })})`;
  return { idPesanan: lama.pesanan, idPenawaran: n.id };
}

export async function ujiPenawaran(tx: Tx, id: string): Promise<HasilUjiPenawaran> {
  const { input, inputSah, sidikJari } = await bacaInput(tx, id, true);
  const hasil = cariJalanAman(input);
  const bukti = hasil.hasilAsli.kartuBukti;
  return {
    statusAsli: hasil.statusAsli,
    status: hasil.status,
    perluPerubahan: hasil.perluPerubahan,
    hariTanpaData: hasil.hariTanpaData,
    inputSah,
    tenggatDiminta: hasil.hasilAsli.tenggat.map(({ tanggal, batas, jumlah }) => ({ tanggal, batas, jumlah })),
    tenggat: (bukti?.baris ?? []).map((b) => ({
      tanggal: b.tanggal,
      batas: b.batas,
      dibutuhkan: b.kebutuhanKumulatif,
      siapNominal: b.siapNominal,
      siapTerburuk: b.siapTerburuk,
      kekurangan: b.kekurangan,
      skenarioTerburuk: b.skenarioTerburuk && {
        tanggal: b.skenarioTerburuk.tanggal,
        namaTahap: b.skenarioTerburuk.namaTahap,
        delta: b.skenarioTerburuk.delta,
      },
      tahapPembatas: b.tahapPembatas,
    })),
    delta: input.delta,
    cadanganPemulihanMaksTahap: bukti?.cadanganPemulihanMaksTahap ?? null,
    tanggalSemuaSiapTerburuk: hasil.hasilAsli.tanggalSemuaSiapTerburuk,
    sidikJari,
    opsi: hasil.opsi.map(({ urutan, tuas, tenggat, biaya, pemilikTindakan, pakaiLembur, tanggalMulaiProduksi }) =>
      ({ urutan, tuas, tenggat, biaya, pemilikTindakan, pakaiLembur, tanggalMulaiProduksi })),
  };
}
