import "server-only";
import type postgres from "postgres";
import type { ProfilPublik } from "@/lib/cari/bengkel";
import { KOTA, PRODUK, type Produk } from "@/lib/cari/umum";
import { slugPublik } from "@/server/cari/validasi";
import { db } from "@/server/db";
import type { Tx } from "@/server/konfirmasi/workspace";
import { z } from "zod";

export interface BarisProfil extends Omit<ProfilPublik, "ditepati" | "sektor" | "produk"> {
  sektor: string;
  produk: string[];
  tepat: number;
  tempo: number;
}

export const kolomProfil = (sql: postgres.Sql) => sql`
  p.slug, p.nama_tampil as nama, p.kota, p.sektor, p.keluarga_produk as produk,
  p.minimum_pesanan as minimum, p.deskripsi, w.demo as contoh,
  (select f.versi from public.foto_usaha f where f.workspace_id = w.id) as foto, statistik.tepat, statistik.tempo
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
  const { slug, nama, kota, sektor, minimum, deskripsi, contoh, foto, tepat, tempo } = b;
  if (sektor !== "konveksi" && sektor !== "percetakan") return null;
  const produk = b.produk.filter((p): p is Produk => PRODUK.some((d) => d === p));
  if (!produk.length) return null;
  return { slug, nama, kota, sektor, produk, minimum, deskripsi, contoh, foto, ditepati: tempo >= 5 ? [tepat, tempo] : null };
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

// S-23 (FR-CARI-01): profil publik milik workspace akun sendiri. Sektor mengikuti template workspace.
export const ubahProfilSaya = z.strictObject({
  tampil: z.boolean(),
  nama: z.string().trim().min(1).max(60),
  kota: z.enum(KOTA),
  produk: z.array(z.enum(PRODUK)).min(1).max(PRODUK.length).refine((p) => new Set(p).size === p.length),
  minimum: z.number().int().min(0).max(10_000),
  deskripsi: z.string().trim().max(120),
});
export type UbahProfilSaya = z.infer<typeof ubahProfilSaya>;

export async function bacaProfilSaya(tx: Tx, workspace: string) {
  const [p] = await tx<(UbahProfilSaya & { slug: string; foto: number | null })[]>`
    select p.slug, p.tampil, (select f.versi from public.foto_usaha f where f.workspace_id = p.workspace_id) as foto, p.nama_tampil as nama, p.kota, p.keluarga_produk as produk,
      p.minimum_pesanan as minimum, p.deskripsi
    from public.profil_publik p where p.workspace_id = ${workspace}`;
  return p ?? null;
}

const slugDari = (nama: string) =>
  nama.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "bengkel";

export async function simpanProfilSaya(tx: Tx, workspace: string, p: UbahProfilSaya) {
  const [lama] = await tx<{ slug: string }[]>`select slug from public.profil_publik where workspace_id = ${workspace}`;
  // Slug tetap setelah dibuat agar tautan yang sudah dibagikan tidak putus; akhiran acak bila nama sudah dipakai.
  let slug = lama?.slug ?? slugDari(p.nama);
  if (!lama && (await tx`select 1 from public.profil_publik where slug = ${slug}`).length) {
    slug = `${slug}-${workspace.slice(0, 6)}`;
  }
  await tx`
    insert into public.profil_publik (workspace_id, slug, nama_tampil, kota, sektor, keluarga_produk, minimum_pesanan, deskripsi, tampil)
    select w.id, ${slug}, ${p.nama}, ${p.kota},
      case when s.kode like 'percetakan%' then 'percetakan' else 'konveksi' end,
      ${p.produk}::text[], ${p.minimum}, ${p.deskripsi}, ${p.tampil}
    from public.workspaces w join public.template_sektor s on s.id = w.template_id where w.id = ${workspace}
    on conflict (workspace_id) do update set nama_tampil = excluded.nama_tampil, kota = excluded.kota,
      sektor = excluded.sektor, keluarga_produk = excluded.keluarga_produk, minimum_pesanan = excluded.minimum_pesanan,
      deskripsi = excluded.deskripsi, tampil = excluded.tampil`;
  return { tersimpan: true as const, slug };
}
