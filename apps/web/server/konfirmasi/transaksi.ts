import { hasilLama, simpanHasil } from "./idempoten";
import type postgres from "postgres";
import { kanonikalisasiJson, sha256Hex } from "@sepakat/engine";
import {
  responsPembeli,
  type HasilKonfirmasi,
  type KonfirmasiPenawaran,
} from "../kontrak";
import { daftarOpsi, pilihan } from "../pembeli/kelayakan";
import { bacaInput, type Keadaan } from "./input";
import { terbitkanBukti } from "../bukti/terbit";
import { Galat, pemilikWorkspace, periksaAktif, type Tx } from "./workspace";

async function alokasiLain(tx: Tx, k: Keadaan) {
  const [row] =
    await tx`select encode(sha256(convert_to(coalesce(string_agg(to_jsonb(a)::text,'|' order by a.id),''),'UTF8')),'hex') as digest
    from alokasi a where a.workspace_id=${k.ws} and a.pesanan_id is distinct from ${k.pesanan}::uuid`;
  return String(row.digest);
}

async function periksaSaldo(tx: Tx, k: Keadaan) {
  const [cacat] = await tx`with jumlah as (
    select a.tahap_id,a.tanggal,sum(a.jumlah) as total,
      sum(a.jumlah) filter(where a.jenis='cadangan_dilepas') as dilepas
    from alokasi a left join kesepakatan j on j.id=a.kesepakatan_id
    where (j.status='aktif' or a.kesepakatan_id is null) and a.workspace_id=${k.ws}
      and a.tanggal>=${k.input.hariIni} group by 1,2
  ), jam as (
    select e.tahap_id,e.tanggal,sum(e.jam) as jam
    from pengecualian_lembur e where e.workspace_id=${k.ws}
    and e.tanggal>=date_trunc('week',${k.input.hariIni}::date)::date group by 1,2
  ), minggu as (
    select j.*,sum(j.jam) over(partition by tahap_id,date_trunc('week',tanggal)) as mingguan from jam j
  )
  select 1 from jumlah a left join kapasitas_harian c on c.workspace_id=${k.ws}
    and c.tahap_id=a.tahap_id and c.tanggal=a.tanggal
    left join jam j on j.tahap_id=a.tahap_id and j.tanggal=a.tanggal
    left join kebijakan_lembur b on b.tahap_id=a.tahap_id
    where c.disahkan_pada is null or coalesce(a.dilepas,0)>c.cadangan or
      a.total>c.kapasitas_normal-c.cadangan+coalesce(a.dilepas,0)+floor(coalesce(j.jam*b.unit_per_jam,0))
  union all select 1 from minggu m left join kebijakan_lembur b on b.tahap_id=m.tahap_id
    left join kapasitas_harian c on c.workspace_id=${k.ws} and c.tahap_id=m.tahap_id and c.tanggal=m.tanggal
    where m.tanggal>=${k.input.hariIni} and (c.jenis_hari is distinct from 'kerja'
      or b.aktif is distinct from true or m.jam>least(b.jam_per_hari,4) or m.mingguan>least(b.jam_per_minggu,18))
  limit 1`;
  if (cacat) throw new Galat("DATA_BERUBAH", 409, []);
}

export async function konfirmasi(
  sql: postgres.Sql,
  id: string,
  akun: string,
  kunci: string,
  r: KonfirmasiPenawaran,
): Promise<HasilKonfirmasi> {
  const digest = sha256Hex(kanonikalisasiJson({ id, r }));
  return sql.begin("isolation level read committed", async (tx) => {
    const ws = await pemilikWorkspace(tx, id, akun);
    const ulang = await hasilLama<HasilKonfirmasi>(tx, ws, kunci, digest);
    if (ulang) return ulang;
    await periksaAktif(tx, id);
    const [resp] =
      await tx`select r.persetujuan,r.hash_persetujuan from respons_pembeli r
      join tautan_pembeli l on l.id=r.tautan_id join penawaran p on p.id=l.penawaran_id
      where l.penawaran_id=${id} and r.id=${r.idRespons} and r.aktif
      and p.status='diusulkan_pembeli' and p.disahkan_pada is not null and l.jawaban_pada is not null
      and l.dicabut_pada is null and l.kedaluwarsa_pada>clock_timestamp()
      and l.kid_pembeli is null and l.kunci_publik_pembeli_jwk is null and r.tanda_pembeli is null
      and r.jenis in ('pilih','usul')`;
    if (
      !resp ||
      sha256Hex(kanonikalisasiJson(resp.persetujuan)) !== resp.hash_persetujuan
    )
      throw new Galat("AKSES_DITOLAK", 403);
    const jawaban = responsPembeli.safeParse(resp.persetujuan.jawaban);
    if (!jawaban.success || jawaban.data.jenis === "tolak")
      throw new Galat("AKSES_DITOLAK", 403);
    let k: Keadaan;
    try {
      k = await bacaInput(tx, id);
    } catch (e) {
      if (e instanceof Galat && e.kode === "DATA_BELUM_SAH")
        throw new Galat("DATA_BERUBAH", 409, []);
      throw e;
    }
    if (k.sidikJari !== k.disahkan)
      throw new Galat(
        "DATA_BERUBAH",
        409,
        daftarOpsi(k).map((x) => x.publik),
      );
    const o = pilihan(k, jawaban.data);
    const reservasi = o.uji.reservasi;
    if (
      !reservasi ||
      o.uji.status !== "aman" ||
      kanonikalisasiJson(o.publik) !== kanonikalisasiJson(resp.persetujuan.opsi)
    )
      throw new Galat(
        "DATA_BERUBAH",
        409,
        daftarOpsi(k).map((x) => x.publik),
      );
    const at = r.atestasi;
    if (
      o.lembur.length &&
      (!at || o.lembur.some((l) => l.perluPengingatKonsumsi && !at.konsumsi))
    )
      throw new Galat("ATESTASI_DIPERLUKAN", 422);
    const sebelum = await alokasiLain(tx, k);
    const opt = o.publik;
    await tx`insert into opsi_penawaran(id,workspace_id,penawaran_id,urutan,tuas,tenggat,biaya,pemilik_tindakan,pakai_lembur,pakai_mitra,kartu_bukti)
      select ${opt.idOpsi},${ws},${id},coalesce(max(urutan),0)+1,${JSON.stringify(o.tuas)}::text::jsonb,
      ${JSON.stringify(opt.tenggat)}::text::jsonb,${opt.biaya},${tx.array(opt.pemilikTindakan)}::text[],${opt.pakaiLembur},${o.tuas.some((l) => l.kode === "L6")},
      ${JSON.stringify(o.uji.kartuBukti)}::text::jsonb from opsi_penawaran where penawaran_id=${id}`;
    const [janji] =
      await tx`insert into kesepakatan(workspace_id,pesanan_id,penawaran_id,opsi_id,respons_id)
      values(${ws},${k.pesanan},${id},${opt.idOpsi},${r.idRespons}) returning id`;
    if (k.lama) {
      const [mitra] =
        await tx`select 1 from alokasi where kesepakatan_id=${k.lama} and jenis='kuota_mitra' limit 1`;
      if (mitra) throw new Galat("DATA_BELUM_SAH", 409);
      await tx`delete from alokasi where workspace_id=${ws} and pesanan_id=${k.pesanan}
        and kesepakatan_id=${k.lama} and tanggal>=${k.input.hariIni}`;
      await tx`delete from pengecualian_lembur where workspace_id=${ws} and kesepakatan_id=${k.lama}
        and tanggal>=${k.input.hariIni}`;
      await tx`update kesepakatan set status='diganti' where id=${k.lama}`;
      // Kuota Mitra-lite yang dipakai janji lama dikembalikan.
      await tx`update tawaran_mitra m set terpakai = greatest(0, m.terpakai - x.unit)
        from (select t ->> 'idMitra' as id, sum((t ->> 'jumlahUnit')::int) as unit
          from kesepakatan k join opsi_penawaran o on o.id = k.opsi_id
          cross join lateral jsonb_array_elements(o.tuas) t
          where k.id = ${k.lama} and t ->> 'kode' = 'L6' group by 1) x
        where m.workspace_id = ${ws} and m.id::text = x.id and m.tanggal_siap >= ${k.input.hariIni}::date`;
    }
    const rows = [];
    for (const [s, row] of reservasi.reservasi.entries())
      for (const [d, total] of row.entries()) {
        const nominal = reservasi.produksiNominal[s][d];
        const ekstra = Math.max(0, total - (k.input.bebas[s][d] ?? 0));
        const normal = Math.min(nominal, total - ekstra);
        for (const [jenis, jumlah] of [
          ["normal", normal],
          ["cadangan_pemulihan", total - ekstra - normal],
          ["lembur", ekstra],
        ] as const) {
          if (jumlah)
            rows.push({
              workspace_id: ws,
              pesanan_id: k.pesanan,
              kesepakatan_id: janji.id,
              tahap_id: k.tahapIds[s],
              tanggal: k.input.hari[d],
              jenis,
              jumlah,
            });
        }
      }
    if (rows.length) await tx`insert into alokasi ${tx(rows)}`;
    // FR-NET-00: unit yang dikerjakan mitra mengurangi sisa tawaran; gagal bila kuota sudah habis dipakai.
    for (const l of o.tuas)
      if (l.kode === "L6") {
        const [ok] = await tx`update tawaran_mitra set terpakai = terpakai + ${l.jumlahUnit}, diubah_pada = now()
          where workspace_id = ${ws} and id::text = ${l.idMitra} and terpakai + ${l.jumlahUnit} <= jumlah returning id`;
        if (!ok) throw new Galat("DATA_BERUBAH", 409, []);
      }
    if (at && o.lembur.length) {
      for (const l of o.lembur)
        await tx`insert into pengecualian_lembur(workspace_id,kesepakatan_id,tahap_id,tanggal,jam,biaya,
        atestasi_persetujuan_pekerja,atestasi_upah,atestasi_konsumsi,jumlah_pekerja_setuju,disetujui_pada)
        values(${ws},${janji.id},${k.tahapIds[l.indeksTahap]},${l.tanggal},${l.jam},${l.biaya},
          ${at.persetujuanPekerja},${at.upah},${at.konsumsi},${at.jumlahPekerja},clock_timestamp())`;
    }
    if ((await alokasiLain(tx, k)) !== sebelum)
      throw new Galat("DATA_BERUBAH", 409, []);
    await periksaSaldo(tx, k);
    // FR-PROOF-01 (§10.3 langkah 9): Bukti Sepakat terbit di transaksi yang sama setelah semua pemeriksaan,
    // kepala rantai dibaca saat workspace terkunci.
    await terbitkanBukti(tx, k, o, String(janji.id), String(resp.hash_persetujuan));
    await tx`update penawaran set status='disepakati' where id=${id}`;
    await tx`update pesanan set status='aktif' where id=${k.pesanan}`;
    const hasil = { idKesepakatan: String(janji.id), idPenawaran: id };
    await tx`insert into log_audit(workspace_id,aktor,aksi,data) values(${ws},
      'umkm','konfirmasi',${JSON.stringify(hasil)}::text::jsonb)`;
    await simpanHasil(tx, ws, kunci, digest, hasil);
    return hasil;
  });
}
