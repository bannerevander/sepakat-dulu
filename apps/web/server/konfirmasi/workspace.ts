import type postgres from "postgres";
import type { KodeGalatPenawaran, OpsiPembeli } from "../kontrak";

export type Tx = postgres.TransactionSql;
export class Galat extends Error {
  constructor(
    readonly kode: KodeGalatPenawaran,
    readonly status: number,
    readonly opsi?: OpsiPembeli[],
  ) {
    super(kode);
  }
}

export function tautanTidakBerlaku(): never {
  throw new Galat("TAUTAN_TIDAK_BERLAKU", 404);
}

// Semua penulis mengunci workspace sebelum membaca ulang objek yang dapat berubah.
// P0 tidak menghasilkan opsi mitra. Tolak revisi mitra sampai konsumsi kuota P2 tersedia.
export async function kunciWorkspace(tx: Tx, id: string) {
  const rows = await tx`
    select w.id,w.demo,w.sesi_demo_id from workspaces w where w.id in (
      select workspace_id from penawaran where id=${id}
      union select a.workspace_id from alokasi a join penawaran p on p.pesanan_id=a.pesanan_id
        where p.id=${id}
    ) order by w.id for update`;
  if (!rows.length) throw new Galat("AKSES_DITOLAK", 403);
  return rows;
}

export async function pemasokDemo(tx: Tx, id: string, sesi: string | null) {
  const rows = await kunciWorkspace(tx, id);
  // shortcut: akses pemasok hanya demo bersama atau sesi demo pemilik, sampai login D-16 tersedia.
  if (rows.length !== 1 || !rows[0].demo || rows[0].sesi_demo_id !== sesi)
    throw new Galat("AKSES_DITOLAK", 403);
  return String(rows[0].id);
}

export async function periksaAktif(tx: Tx, id: string) {
  const [p] = await tx`select p.id from penawaran p where p.id=${id}
    and p.status in ('draf','menunggu_pengesahan','dibagikan','diusulkan_pembeli')
    and (p.berlaku_sampai is null or p.berlaku_sampai > clock_timestamp())
    and not exists (select 1 from penawaran n where n.pesanan_id=p.pesanan_id and n.versi>p.versi)
    and not exists (select 1 from kesepakatan k where k.penawaran_id=p.id)`;
  if (!p) throw new Galat("PENAWARAN_TIDAK_AKTIF", 409);
}
