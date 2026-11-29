import "server-only";
import { randomUUID } from "node:crypto";
import { kanonikalisasiJson, sha256Hex } from "@sepakat/engine";
import type { Keadaan } from "../konfirmasi/input";
import { Galat, type Tx } from "../konfirmasi/workspace";
import type { pilihan } from "../pembeli/kelayakan";
import { buatKunci, tandaTangani } from "./kripto";

// Pemanggil sudah memegang FOR UPDATE pada workspace.
async function kunciAktif(tx: Tx, ws: string) {
  const [w] = await tx`select w.kid_aktif, k.kunci_privat_terenkripsi, k.dicabut_pada
    from workspaces w left join kunci_workspace k on k.workspace_id=w.id and k.kid=w.kid_aktif
    where w.id=${ws}`;
  if (w.kid_aktif) {
    if (w.dicabut_pada) throw new Galat("DATA_BELUM_SAH", 409);
    return { kid: String(w.kid_aktif), terenkripsi: String(w.kunci_privat_terenkripsi) };
  }
  const kid = randomUUID();
  const baru = await buatKunci(ws, kid);
  await tx`insert into kunci_workspace(workspace_id,kid,kunci_publik_jwk,kunci_privat_terenkripsi)
    values(${ws},${kid},${JSON.stringify(baru.publik)}::text::jsonb,${baru.terenkripsi})`;
  await tx`update workspaces set kid_aktif=${kid} where id=${ws}`;
  return { kid, terenkripsi: baru.terenkripsi };
}

export async function kepalaRantai(tx: Tx, ws: string) {
  const rows = await tx<{ hash_kuitansi: string }[]>`select k.hash_kuitansi from kesepakatan k
    where k.workspace_id=${ws} and k.hash_kuitansi is not null and not exists (
      select 1 from kesepakatan anak where anak.workspace_id=k.workspace_id and anak.hash_sebelumnya=k.hash_kuitansi
    ) limit 2`;
  if (rows.length > 1) throw new Galat("DATA_BELUM_SAH", 409);
  return rows[0]?.hash_kuitansi ?? null;
}

export async function terbitkanBukti(tx: Tx, k: Keadaan, o: ReturnType<typeof pilihan>, id: string, hashPersetujuan: string) {
  const { kid, terenkripsi } = await kunciAktif(tx, k.ws);
  const [p] = await tx`select p.versi_template, ps.keluarga_produk, t.satuan,
    ((${o.publik.prasyarat}::date + (p.prasyarat_pada at time zone w.zona_waktu)::time) at time zone w.zona_waktu) as prasyarat
    from penawaran p join pesanan ps on ps.id=p.pesanan_id join workspaces w on w.id=p.workspace_id
    join tahap t on t.workspace_id=w.id where p.id=${k.id} order by t.urutan desc limit 1`;
  if (!o.uji.kartuBukti) throw new Galat("DATA_BELUM_SAH", 409);
  const mitra = o.tuas.flatMap((l) => (l.kode === "L6" ? [l] : []));
  const hashSebelumnya = await kepalaRantai(tx, k.ws);
  const kuitansi = {
    versiSkema: "sepakat-dulu/bukti/1",
    idKesepakatan: id,
    idWorkspace: sha256Hex("sepakat-dulu/workspace/" + k.ws),
    versiTemplate: p.versi_template,
    keluargaProduk: p.keluarga_produk,
    satuan: p.satuan,
    tenggat: o.publik.tenggat,
    aturanSerah: k.input.aturanSerah,
    syarat: [{ jenis: "prasyarat", batasWaktu: p.prasyarat.toISOString() }],
    biaya: [
      ...(o.lembur.length && o.publik.biaya ? [{ jenis: "lembur", jumlahRupiah: o.lembur.reduce((n, l) => n + l.biaya, 0), penanggung: "pemasok" }] : []),
      ...mitra.map((m) => ({ jenis: "mitra", jumlahRupiah: m.biaya, penanggung: "pemasok" })),
    ],
    lembur: o.lembur.map(({ kunciTahap: tahap, tanggal, jam, biaya }) => ({ tahap, tanggal, jam, biaya })),
    // FR-NET-00: porsi yang dikerjakan bengkel mitra (nama samaran yang dicatat pemilik).
    mitra: mitra.map(({ namaMitra: nama, jumlahUnit: jumlah, tanggalSiap, batasSiap }) => ({ nama, jumlah, tanggalSiap, batasSiap })),
    ujiHariApes: { delta: k.input.delta, gamma: k.input.gamma, sidikJariInput: o.uji.kartuBukti.sidikJariInput },
    hashPersetujuan, tandaPembeli: null, kidPembeli: null,
    diterbitkanPada: new Date().toISOString(), hashSebelumnya, kidWorkspace: kid,
  };
  const isi = kanonikalisasiJson(kuitansi);
  const tanda = await tandaTangani(k.ws, kid, terenkripsi, kuitansi);
  await tx`update kesepakatan set kuitansi=${isi}::text::jsonb, hash_kuitansi=${sha256Hex(isi)},
    hash_sebelumnya=${hashSebelumnya}, kid_workspace=${kid}, tanda_pemasok=${tanda} where id=${id}`;
}
