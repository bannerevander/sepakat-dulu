import "server-only";
import type postgres from "postgres";
import { z } from "zod";
import { Galat, pemilikWorkspace } from "@/server/konfirmasi/workspace";

// FR-REAL-01: setelah serah terima, UMKM mencatat jumlah aktual, waktu siap, dan alasan selisih per tenggat.
export const catatRealisasiSkema = z.strictObject({
  urutan: z.union([z.literal(1), z.literal(2)]),
  jumlah: z.number().int().min(0).max(2_147_483_647),
  tanggal: z.iso.date().refine((v) => !v.startsWith("0000")),
  batas: z.enum(["sebelum_produksi", "setelah_produksi"]),
  alasan: z.enum(["bahan", "desain", "gangguan", "mutu", "lainnya"]).nullable(),
});
export type CatatRealisasi = z.infer<typeof catatRealisasiSkema>;
export type Realisasi = { urutan: number; jumlah: number; tanggal: string; batas: "sebelum_produksi" | "setelah_produksi"; alasan: string | null };

export async function catatRealisasi(sql: postgres.Sql, id: string, akun: string, r: CatatRealisasi) {
  return sql.begin(async (tx) => {
    // Mengunci workspace dan memastikan penawaran milik akun ini (H-05).
    await pemilikWorkspace(tx, id, akun);
    const [k] = await tx<{ id: string; ws: string; tenggat: unknown[]; zona: string }[]>`
      select k.id, k.workspace_id as ws, o.tenggat, w.zona_waktu as zona
      from public.kesepakatan k
      join public.opsi_penawaran o on o.id = k.opsi_id
      join public.workspaces w on w.id = k.workspace_id
      where k.penawaran_id = ${id} and k.status in ('aktif', 'selesai')`;
    if (!k) throw new Galat("PENAWARAN_TIDAK_AKTIF", 409);
    if (r.urutan > k.tenggat.length) throw new Galat("INPUT_TIDAK_VALID", 422);
    // Pagi = siap sebelum produksi hari itu; sore = selesai sore hari itu (sama dengan batas tenggat).
    const jam = r.batas === "sebelum_produksi" ? "07:00" : "16:00";
    const waktu = tx`((${r.tanggal}::date + ${jam}::time) at time zone ${k.zona})`;
    await tx`
      insert into public.realisasi_tenggat (
        workspace_id, kesepakatan_id, urutan_tenggat, jumlah_aktual, siap_pada, diambil_pada, tiba_pada, alasan_selisih
      ) values (${k.ws}, ${k.id}, ${r.urutan}, ${r.jumlah}, ${waktu}, ${waktu}, ${waktu}, ${r.alasan})
      on conflict (kesepakatan_id, urutan_tenggat) do update set
        jumlah_aktual = excluded.jumlah_aktual, siap_pada = excluded.siap_pada, diambil_pada = excluded.diambil_pada,
        tiba_pada = excluded.tiba_pada, alasan_selisih = excluded.alasan_selisih, diubah_pada = now()`;
    const [{ n }] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.realisasi_tenggat where kesepakatan_id = ${k.id}`;
    // Semua tenggat sudah diserahkan → kesepakatan selesai (kapasitas sisanya tidak lagi ditahan).
    if (n >= k.tenggat.length) {
      await tx`update public.kesepakatan set status = 'selesai' where id = ${k.id} and status = 'aktif'`;
      await tx`update public.pesanan set status = 'selesai' where id = (select pesanan_id from public.kesepakatan where id = ${k.id})`;
    }
    await tx`insert into public.log_audit (workspace_id, aktor, aksi, data)
      values (${k.ws}, 'umkm', 'catat_realisasi', ${tx.json({ idPenawaran: id, urutan: r.urutan, jumlah: r.jumlah })})`;
    return { tersimpan: true as const };
  });
}

export async function bacaRealisasi(tx: postgres.TransactionSql, id: string): Promise<Realisasi[]> {
  const baris = await tx<Realisasi[]>`
    select r.urutan_tenggat as urutan, r.jumlah_aktual as jumlah,
      (r.siap_pada at time zone w.zona_waktu)::date::text as tanggal,
      case when (r.siap_pada at time zone w.zona_waktu)::time < time '12:00' then 'sebelum_produksi' else 'setelah_produksi' end as batas,
      r.alasan_selisih as alasan
    from public.realisasi_tenggat r
    join public.kesepakatan k on k.id = r.kesepakatan_id
    join public.workspaces w on w.id = r.workspace_id
    where k.penawaran_id = ${id}
    order by r.urutan_tenggat`;
  return [...baris];
}
