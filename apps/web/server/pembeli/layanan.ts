import { hasilLama, simpanHasil } from "../konfirmasi/idempoten";
import { createHash, randomBytes } from "node:crypto";
import type postgres from "postgres";
import { kanonikalisasiJson, sha256Hex } from "@sepakat/engine";
import {
  responsPembeli,
  tokenPembeli,
  type HasilRespons,
  type HasilSimpan,
  type MinimumPembeli,
  type ResponsPembeli,
  type RingkasanPembeli,
  type RingkasanPenawaran,
  type OpsiPembeli,
  type TautanTerbit,
} from "../kontrak";
import { bacaInput } from "../konfirmasi/input";
import {
  Galat,
  kunciWorkspace,
  pemilikWorkspace,
  periksaAktif,
  tautanTidakBerlaku,
  type Tx,
} from "../konfirmasi/workspace";
import { daftarOpsi, pilihan, tabel } from "./kelayakan";
import { bacaRealisasi } from "@/server/data/realisasi";
import { ikatPesanan } from "./akun-pembeli";

const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
async function arsipkan(tx: Tx, id: string) {
  await tx`update respons_pembeli set aktif=false where tautan_id=${id} and aktif`;
}

export async function terbitkan(
  sql: postgres.Sql,
  id: string,
  akun: string,
): Promise<TautanTerbit> {
  return sql.begin(async (tx) => {
    const ws = await pemilikWorkspace(tx, id, akun);
    await periksaAktif(tx, id);
    const token = randomBytes(32).toString("base64url");
    const [l] =
      await tx`insert into tautan_pembeli(workspace_id,penawaran_id,hash_token)
      values(${ws},${id},${hashToken(token)}) on conflict(penawaran_id) do update set
      hash_token=excluded.hash_token,kedaluwarsa_pada=clock_timestamp()+interval '72 hours',dicabut_pada=null,
      jawaban_pada=null,jawaban_minimum=null,jawaban_bertahap=null,kid_pembeli=null,kunci_publik_pembeli_jwk=null,
      kontak_pembeli=null,kontak_dihapus_pada=null,hash_token_akun=null returning id,kedaluwarsa_pada`;
    await arsipkan(tx, l.id);
    const k = await bacaInput(tx, id);
    await tx`update penawaran set sidik_jari_input=${k.sidikJari},status='dibagikan',
      disahkan_pada=clock_timestamp(),berlaku_sampai=coalesce(berlaku_sampai,${l.kedaluwarsa_pada})
      where id=${id}`;
    return { token, kedaluwarsaPada: l.kedaluwarsa_pada.toISOString() };
  });
}

export async function cabut(
  sql: postgres.Sql,
  id: string,
  akun: string,
): Promise<HasilSimpan> {
  return sql.begin(async (tx) => {
    await pemilikWorkspace(tx, id, akun);
    await tx`update tautan_pembeli set dicabut_pada=clock_timestamp() where penawaran_id=${id} and dicabut_pada is null`;
    return { tersimpan: true as const };
  });
}

export async function dariToken(tx: Tx, token: string, terminal = false, akun: string | null = null) {
  if (!tokenPembeli.safeParse(token).success) tautanTidakBerlaku();
  const hash = hashToken(token);
  const [awal] =
    await tx`select penawaran_id from tautan_pembeli where hash_token=${hash} or hash_token_akun=${hash}`;
  if (!awal) tautanTidakBerlaku();
  const ws = await kunciWorkspace(tx, awal.penawaran_id);
  // Hanya workspace milik akun (D-18); kunciWorkspace sudah menolak seed contoh dan sisa sesi demo.
  if (ws.length !== 1) tautanTidakBerlaku();
  const [l] =
    await tx`select l.*,p.status,o.akun_pembeli_id as pemilik,w.akun_id as pemilik_ws,coalesce(l.hash_token_akun=${hash},false) as lewat_akun
    from tautan_pembeli l join penawaran p on p.id=l.penawaran_id join pesanan o on o.id=p.pesanan_id join workspaces w on w.id=p.workspace_id
    where (l.hash_token=${hash} or l.hash_token_akun=${hash}) and p.id=${awal.penawaran_id} and l.dicabut_pada is null
    and l.kedaluwarsa_pada>clock_timestamp() and (p.status in ('dibagikan','diusulkan_pembeli') or (${terminal} and p.status in ('disepakati','ditolak')))
    and p.berlaku_sampai>clock_timestamp() and not exists
    (select 1 from penawaran n where n.pesanan_id=p.pesanan_id and n.versi>p.versi)`;
  if (!l) tautanTidakBerlaku();
  // D-26 (R05-02): token khusus akun dari Pesanan saya hanya berlaku bagi pembeli pemilik pesanan.
  if (l.lewat_akun && l.pemilik !== akun) tautanTidakBerlaku();
  return l;
}

export async function jawabMinimum(
  sql: postgres.Sql,
  token: string,
  r: MinimumPembeli,
  akun: string,
): Promise<HasilSimpan> {
  return sql.begin(async (tx) => {
    const l = await dariToken(tx, token, false, akun);
    // Ikat di dalam transaksi setelah token sah (R05-01): ikut batal bila langkah berikutnya gagal.
    await ikatPesanan(tx, l.penawaran_id, akun);
    const [p] =
      await tx`select o.jumlah_total-o.jumlah_terserah as sisa from pesanan o join penawaran p
      on p.pesanan_id=o.id where p.id=${l.penawaran_id}`;
    if (r.minimum > p.sisa) throw new Galat("INPUT_TIDAK_VALID", 422);
    if (r.minimum !== l.jawaban_minimum || r.bertahap !== l.jawaban_bertahap) {
      await arsipkan(tx, l.id);
      await tx`update tautan_pembeli set jawaban_minimum=${r.minimum},jawaban_bertahap=${r.bertahap},
        jawaban_pada=clock_timestamp() where id=${l.id}`;
      await tx`update penawaran set status='dibagikan' where id=${l.penawaran_id}`;
    }
    return { tersimpan: true as const };
  });
}

export async function bacaTabel(sql: postgres.Sql, token: string, akun: string) {
  return sql.begin(async (tx) => {
    const l = await dariToken(tx, token, false, akun);
    await ikatPesanan(tx, l.penawaran_id, akun);
    if (!l.jawaban_pada) throw new Galat("MINIMUM_DIPERLUKAN", 409);
    return tabel(await bacaInput(tx, l.penawaran_id));
  });
}

export async function beriRespons(
  sql: postgres.Sql,
  token: string,
  kunci: string,
  r: ResponsPembeli,
  akun: string,
): Promise<HasilRespons> {
  return sql.begin(async (tx) => {
    const l = await dariToken(tx, token, true, akun);
    await ikatPesanan(tx, l.penawaran_id, akun);
    const digest = sha256Hex(
      kanonikalisasiJson({
        aksi: "respons",
        tautan: l.id,
        hash: l.hash_token,
        r,
      }),
    );
    const ulang = await hasilLama<HasilRespons>(
      tx,
      l.workspace_id,
      kunci,
      digest,
    );
    if (ulang) return ulang;
    if (["ditolak", "disepakati"].includes(l.status))
      throw new Galat("PENAWARAN_TIDAK_AKTIF", 409);
    if (!l.jawaban_pada) throw new Galat("MINIMUM_DIPERLUKAN", 409);
    // Persetujuan dengan kunci P1 hanya dapat diterima oleh jalur verifikasi tanda tangan.
    if (l.kid_pembeli || l.kunci_publik_pembeli_jwk)
      throw new Galat("AKSES_DITOLAK", 403);
    await arsipkan(tx, l.id);
    let objek: unknown = r;
    if (r.jenis !== "tolak") {
      const k = await bacaInput(tx, l.penawaran_id);
      const o = pilihan(k, r);
      objek = { jawaban: r, opsi: o.publik };
      await tx`update penawaran set status='diusulkan_pembeli',sidik_jari_input=${k.sidikJari},
        disahkan_pada=clock_timestamp() where id=${l.penawaran_id}`;
    } else
      await tx`update penawaran set status='ditolak' where id=${l.penawaran_id}`;
    const isi = kanonikalisasiJson(objek);
    const [resp] =
      await tx`insert into respons_pembeli(workspace_id,tautan_id,jenis,persetujuan,hash_persetujuan)
      values(${l.workspace_id},${l.id},${r.jenis},${isi}::text::jsonb,${sha256Hex(isi)}) returning id`;
    const hasil = { idRespons: String(resp.id) };
    await simpanHasil(tx, l.workspace_id, kunci, digest, hasil);
    return hasil;
  });
}

async function responsTerakhir(
  tx: Tx,
  id: string,
  cekUsulan = false,
): Promise<RingkasanPenawaran["respons"]> {
  const [r] =
    await tx`select r.id,r.jenis,r.persetujuan from respons_pembeli r join tautan_pembeli l on l.id=r.tautan_id
    where l.penawaran_id=${id} and r.aktif order by r.dibuat_pada desc,r.id limit 1`;
  if (!r) return null;
  const jawaban = responsPembeli.safeParse(
    r.persetujuan?.jawaban ?? r.persetujuan,
  );
  if (!jawaban.success) return null;
  const o = r.persetujuan?.opsi as OpsiPembeli | undefined;
  const opsi = o && {
    idOpsi: o.idOpsi,
    prasyarat: o.prasyarat,
    biaya: o.biaya,
    pakaiLembur: o.pakaiLembur,
    pemilikTindakan: o.pemilikTindakan,
    tenggat: o.tenggat.map(({ tanggal, batas, jumlah }) => ({
      tanggal,
      batas,
      jumlah,
    })),
  };
  // QA-06: usulan pembeli bisa tidak aman; UMKM tidak boleh ditawari tombol kunci untuk usulan itu.
  let usulanAman: boolean | undefined;
  if (cekUsulan && jawaban.data.jenis === "usul") {
    try {
      usulanAman = pilihan(await bacaInput(tx, id), jawaban.data).uji.status === "aman";
    } catch {
      usulanAman = false;
    }
  }
  return {
    idRespons: r.id,
    jenis: r.jenis,
    usulanAman,
    pilihan: opsi,
    usulan: jawaban.data.jenis === "usul" ? jawaban.data : undefined,
    alasan: jawaban.data.jenis === "tolak" ? jawaban.data.alasan : undefined,
  };
}
const buktiDari = (hash: unknown) =>
  typeof hash === "string" ? { hash, sidikJari8: hash.slice(0, 8).toUpperCase() } : null;

export async function ringkasanPembeli(
  sql: postgres.Sql,
  token: string,
  akun: string | null = null,
): Promise<RingkasanPembeli> {
  return sql.begin(async (tx) => {
    const l = await dariToken(tx, token, true, akun);
    // D-26 (R05-02): pesanan milik pembeli lain ditolak; tanpa akun hanya melihat ringkasan umum tanpa jawaban pembeli.
    const berhak = !l.pemilik || akun === l.pemilik || akun === l.pemilik_ws;
    if (!berhak && akun) throw new Galat("TAUTAN_MILIK_AKUN_LAIN", 403);
    const [p] =
      await tx`select w.nama,o.keluarga_produk,o.jumlah_total-o.jumlah_terserah as jumlah,
      (select satuan from tahap t where t.workspace_id=w.id order by urutan desc limit 1) as satuan,
      p.permintaan,least(p.berlaku_sampai,${l.kedaluwarsa_pada}::timestamptz) as berlaku,
      (select k.hash_kuitansi from kesepakatan k where k.penawaran_id=p.id and k.status in ('aktif','selesai')) as hash_kuitansi
      from penawaran p join pesanan o on o.id=p.pesanan_id join workspaces w on w.id=p.workspace_id where p.id=${l.penawaran_id}`;
    return {
      namaUsaha: p.nama,
      produk: p.keluarga_produk,
      satuan: p.satuan,
      jumlah: p.jumlah,
      tenggatDiminta: p.permintaan.tenggat.map(
        ({ tanggal, batas, jumlah }: OpsiPembeli["tenggat"][number]) => ({
          tanggal,
          batas,
          jumlah,
        }),
      ),
      bolehBertahap: p.permintaan.aturanSerah === "bertahap",
      berlakuSampai: p.berlaku.toISOString(),
      minimumTercatat: berhak ? l.jawaban_minimum : null,
      status:
        l.status === "disepakati"
          ? "terkunci"
          : l.status === "ditolak"
            ? "ditolak"
            : l.status === "diusulkan_pembeli"
              ? "pilihan_diterima"
              : "menunggu_jawaban",
      pilihan: berhak && l.jawaban_pada
        ? (await responsTerakhir(tx, l.penawaran_id))?.pilihan
        : undefined,
      bukti: l.status === "disepakati" ? buktiDari(p.hash_kuitansi) : null,
    };
  });
}
export async function ringkasanPenawaran(
  sql: postgres.Sql,
  id: string,
  akun: string,
): Promise<RingkasanPenawaran> {
  return sql.begin(async (tx) => {
    await pemilikWorkspace(tx, id, akun);
    const [p] =
      await tx`select p.status,l.jawaban_minimum,k.id,k.hash_kuitansi,k.status as status_janji,
        (select o.tenggat from opsi_penawaran o where o.id=k.opsi_id) as tenggat_janji, p.berlaku_sampai<=clock_timestamp() as lewat
      from penawaran p left join tautan_pembeli l on l.penawaran_id=p.id left join kesepakatan k on k.penawaran_id=p.id and k.status in ('aktif','selesai') where p.id=${id}`;
    const respons = await responsTerakhir(tx, id, p.status === "diusulkan_pembeli");
    const status =
      p.lewat && !["disepakati", "ditolak"].includes(p.status)
        ? "kedaluwarsa"
        : p.status;
    let opsi: OpsiPembeli[] = [];
    if (status === "disepakati" && respons?.pilihan) opsi = [respons.pilihan];
    else if (!["disepakati", "kedaluwarsa", "ditolak"].includes(status)) {
      try {
        opsi = daftarOpsi(await bacaInput(tx, id)).map((x) => x.publik);
      } catch (e) {
        if (!(e instanceof Galat) || e.kode !== "DATA_BELUM_SAH") throw e;
      }
    }
    return {
      idPenawaran: id,
      status,
      opsi,
      minimumTercatat: p.jawaban_minimum,
      respons,
      perluAtestasi: !p.id && !!respons?.pilihan?.pakaiLembur,
      kesepakatan: p.id ? { idPenawaran: id, idKesepakatan: p.id, bukti: buktiDari(p.hash_kuitansi), status: p.status_janji, tenggat: p.tenggat_janji } : null,
      realisasi: p.id ? await bacaRealisasi(tx, id) : [],
    };
  });
}
