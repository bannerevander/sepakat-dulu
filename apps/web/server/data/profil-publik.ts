import "server-only";
import type postgres from "postgres";
import type { ProfilPublik } from "@/lib/cari/bengkel";
import { PRODUK, type Produk } from "@/lib/cari/umum";
import { slugPublik } from "@/server/cari/validasi";
import { db } from "@/server/db";

export interface BarisProfil extends Omit<ProfilPublik, "ditepati" | "sektor" | "produk"> {
  sektor: string;
  produk: string[];
  tepat: number;
  tempo: number;
}

export const kolomProfil = (sql: postgres.Sql) => sql`
  p.slug, p.nama_tampil as nama, p.kota, p.sektor, p.keluarga_produk as produk,
  p.minimum_pesanan as minimum, p.deskripsi, statistik.tepat, statistik.tempo
`;

// Tenggat pagi berakhir saat hari dimulai. Tenggat sore berakhir sebelum hari berikutnya.
export const statistikProfil = (
  sql: postgres.Sql | postgres.TransactionSql,
  rentang?: { dari: string; sampai: string },
) => sql`
  cross join lateral (
    select count(*)::integer as tempo,
      count(*) filter (where r.jumlah_aktual >= target.jumlah
        and r.siap_pada < (target.batas::timestamp at time zone w.zona_waktu))::integer as tepat
    from public.realisasi_tenggat r
    join public.kesepakatan k on k.id = r.kesepakatan_id and k.status in ('aktif', 'selesai')
    join public.opsi_penawaran o on o.id = k.opsi_id
    cross join lateral (select o.tenggat -> (r.urutan_tenggat - 1) as isi) t
    cross join lateral (
      select
        case when pg_input_is_valid(t.isi ->> 'tanggal', 'date')
          and t.isi ->> 'batas' in ('sebelum_produksi', 'setelah_produksi')
          then (t.isi ->> 'tanggal')::date + (t.isi ->> 'batas' = 'setelah_produksi')::integer
        end as batas,
        case when pg_input_is_valid(t.isi ->> 'jumlah', 'integer')
          then (t.isi ->> 'jumlah')::integer
        end as jumlah,
        case when pg_input_is_valid(t.isi ->> 'tanggal', 'date')
          then (t.isi ->> 'tanggal')::date
        end as tanggal
    ) target
    where r.workspace_id = w.id and target.jumlah > 0
      and target.batas <= ${rentang ? sql`${rentang.sampai}::date` : sql`(statement_timestamp() at time zone w.zona_waktu)::date`}
      ${rentang ? sql`and target.tanggal >= ${rentang.dari}::date` : sql``}
  ) statistik
`;

export function proyeksiProfil(b: BarisProfil): ProfilPublik | null {
  const { slug, nama, kota, sektor, minimum, deskripsi, tepat, tempo } = b;
  if (sektor !== "konveksi" && sektor !== "percetakan") return null;
  const produk = b.produk.filter((p): p is Produk => PRODUK.some((d) => d === p));
  if (!produk.length) return null;
  return { slug, nama, kota, sektor, produk, minimum, deskripsi, ditepati: tempo >= 5 ? [tepat, tempo] : null };
}

export async function profil(slug: string): Promise<ProfilPublik | null> {
  if (!slugPublik.safeParse(slug).success) return null;
  const sql = db();
  const [baris] = await sql<BarisProfil[]>`
    select ${kolomProfil(sql)}
    from public.profil_publik p
    join public.workspaces w on w.id = p.workspace_id
    ${statistikProfil(sql)}
    where p.slug = ${slug} and p.tampil and w.sesi_demo_id is null
  `;
  return baris ? proyeksiProfil(baris) : null;
}
