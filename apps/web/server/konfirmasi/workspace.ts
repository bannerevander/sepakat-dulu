import type postgres from "postgres";
import type { KodeGalatMesin } from "@sepakat/engine";
import { WORKSPACE_DEMO } from "../demo/konstanta";
import type { KodeGalatPenawaran, OpsiPembeli } from "../kontrak";

export type Tx = postgres.TransactionSql;
export class Galat extends Error {
  constructor(
    readonly kode: KodeGalatPenawaran,
    readonly status: number,
    readonly opsi?: OpsiPembeli[],
    readonly mesin?: KodeGalatMesin[],
  ) {
    super(kode);
  }
}

export function tautanTidakBerlaku(): never {
  throw new Galat("TAUTAN_TIDAK_BERLAKU", 404);
}

// Semua penulis mengunci workspace sebelum membaca ulang objek yang dapat berubah.
// P0 tidak menghasilkan opsi mitra. Tolak revisi mitra sampai konsumsi kuota P2 tersedia.
async function bacaWorkspaceTerkunci(tx: Tx, id: string) {
  return tx`
    select w.id,w.demo,w.sesi_demo_id,w.akun_id,
      w.dibuat_pada > clock_timestamp() - interval '24 hours' as sesi_aktif
    from workspaces w where w.id in (
      select workspace_id from penawaran where id=${id}
      union select a.workspace_id from alokasi a join penawaran p on p.pesanan_id=a.pesanan_id
        where p.id=${id}
    ) order by w.id for update`;
}

export async function kunciWorkspace(tx: Tx, id: string) {
  const rows = await bacaWorkspaceTerkunci(tx, id);
  // Tautan pembeli dari seed dan dari sesi yang kedaluwarsa berhenti sebelum mutasi.
  return rows.some((w) => w.id === WORKSPACE_DEMO || (w.sesi_demo_id && !w.sesi_aktif)) ? [] : rows;
}

export async function pemasokDemo(tx: Tx, id: string, sesi: string | null) {
  const rows = await bacaWorkspaceTerkunci(tx, id);
  // `sesi` = id sesi demo (workspace demo) atau id akun (workspace nyata, D-16).
  const [w] = rows;
  // Demo tanpa sesi (null) tetap boleh untuk workspace demo bersama selain seed; workspace akun wajib id akun.
  const milik = w && (w.demo ? w.sesi_demo_id === sesi : !!sesi && w.akun_id === sesi);
  if (rows.length !== 1 || w.id === WORKSPACE_DEMO || !milik) throw new Galat("AKSES_DITOLAK", 403);
  if (w.demo && sesi && !w.sesi_aktif) throw new Galat("SESI_DEMO_DIPERLUKAN", 403);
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
