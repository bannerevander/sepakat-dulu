import "server-only";
import type { JenisHari, KebijakanLembur, Tahap } from "@sepakat/engine";
import { z } from "zod";
import type { Bengkel } from "@/lib/cari/bengkel";
import { hariCari } from "@/lib/cari/umum";
import type { Kebutuhan } from "@/server/cari/validasi";
import { db } from "@/server/db";
import { kolomProfil, proyeksiProfil, statistikProfil, type BarisProfil } from "./profil-publik";

interface Sel {
  jenis: JenisHari | null;
  bebas: number | null;
  jamHari: number;
  jamMinggu: number;
}

interface TahapDb extends Tahap {
  sel: Sel[];
  delta: number;
  gangguanBelumSah: boolean;
  lembur: Omit<KebijakanLembur, "sisaJamHari" | "sisaJamMinggu" | "jamTerpakaiHari"> | null;
}

const template = z.object({
  kelipatanBatch: z.number().int().positive(),
  aturanSerah: z.enum(["bertahap", "wajib_lengkap"]),
});

export async function bacaBengkel(k: Kebutuhan): Promise<Bengkel[]> {
  const sql = db();
  const hari = hariCari();
  const baris = await sql<(BarisProfil & { konfigurasi: unknown; tahap: TahapDb[] })[]>`
    with hari as (
      select tanggal::date as tanggal, urutan from jsonb_array_elements_text(${sql.json(hari)})
        with ordinality as daftar(tanggal, urutan)
    )
    select ${kolomProfil(sql)}, tpl.konfigurasi, coalesce(data.tahap, '[]'::jsonb) as tahap
    from public.profil_publik p
    join public.workspaces w on w.id = p.workspace_id
    join public.template_sektor tpl on (tpl.id, tpl.versi) = (w.template_id, w.versi_template)
    ${statistikProfil(sql)}
    cross join lateral (
      select jsonb_agg(jsonb_build_object(
        'kunci', t.kunci, 'nama', t.nama, 'lagHari', t.lag_hari, 'sel', kapasitas.sel,
        'delta', coalesce(g.delta, 0),
        'gangguanBelumSah', (g.tahap_id is not null and g.disahkan_pada is null)
          or (l.tahap_id is not null and l.disahkan_pada is null),
        'lembur', case when l.aktif then jsonb_build_object(
          'kunciTahap', t.kunci, 'unitPerJam', l.unit_per_jam,
          'jamPerHari', l.jam_per_hari, 'jamPerMinggu', l.jam_per_minggu,
          'tarifJamPertama', l.tarif_jam_pertama, 'tarifJamBerikutnya', l.tarif_jam_berikutnya
        ) end
      ) order by t.urutan) as tahap
      from public.tahap t
      left join public.pengaturan_gangguan g on g.workspace_id = t.workspace_id and g.tahap_id = t.id
      left join public.kebijakan_lembur l on l.workspace_id = t.workspace_id and l.tahap_id = t.id
      cross join lateral (
        select jsonb_agg(jsonb_build_object(
          'jenis', c.jenis_hari,
          'bebas', c.kapasitas_normal - c.cadangan - coalesce(a.jumlah, 0),
          'jamHari', coalesce(lembur.hari, 0), 'jamMinggu', coalesce(lembur.minggu, 0)
        ) order by h.urutan) as sel
        from hari h
        left join public.kapasitas_harian c on c.workspace_id = t.workspace_id
          and c.tahap_id = t.id and c.tanggal = h.tanggal
          and (c.disahkan_pada is not null or (c.jenis_hari <> 'kerja' and c.kapasitas_normal = 0))
        left join lateral (
          select sum(a.jumlah) as jumlah
          from public.alokasi a
          left join public.kesepakatan j on j.id = a.kesepakatan_id
          where a.workspace_id = c.workspace_id and a.tahap_id = c.tahap_id and a.tanggal = c.tanggal
            and a.jenis in ('normal', 'cadangan_pemulihan', 'kuota_mitra')
            and (j.status = 'aktif' or a.kesepakatan_id is null)
        ) a on true
        left join lateral (
          select sum(e.jam) filter (where e.tanggal = h.tanggal) as hari, sum(e.jam) as minggu
          from public.pengecualian_lembur e
          join public.kesepakatan j on j.id = e.kesepakatan_id and j.status in ('aktif', 'selesai')
          where l.aktif and e.workspace_id = t.workspace_id and e.tahap_id = t.id
            and e.tanggal >= date_trunc('week', h.tanggal::timestamp)::date
            and e.tanggal < date_trunc('week', h.tanggal::timestamp)::date + 7
        ) lembur on true
      ) kapasitas
      where t.workspace_id = w.id
    ) data
    where p.tampil and w.sesi_demo_id is null and p.keluarga_produk @> array[${k.produk}]::text[]
      and (${k.kota} = '' or p.kota = ${k.kota}) and p.minimum_pesanan <= ${k.jumlah}
  `;

  return baris.flatMap((b) => {
    const publik = proyeksiProfil(b);
    const konfigurasi = template.safeParse(b.konfigurasi);
    if (!publik || !konfigurasi.success || b.tahap.some((t) => t.gangguanBelumSah)) return [];
    const jenisHari = hari.map((_, d): JenisHari => {
      const jenis = b.tahap[0]?.sel[d].jenis;
      return jenis && b.tahap.every((t) => t.sel[d].jenis === jenis) ? jenis : "tidak_diketahui";
    });
    return [{
      ...publik,
      tahap: b.tahap.map(({ kunci, nama, lagHari }) => ({ kunci, nama, lagHari })),
      bebas: b.tahap.map((t) => t.sel.map((s) => s.bebas)),
      jenisHari,
      delta: Object.fromEntries(b.tahap.map((t) => [t.kunci, t.delta])),
      batch: konfigurasi.data.kelipatanBatch,
      aturan: konfigurasi.data.aturanSerah,
      lembur: b.tahap.flatMap(({ lembur, sel }) => lembur ? [{
        ...lembur,
        sisaJamHari: sel.map((s, d) => jenisHari[d] === "kerja" ? Math.max(0, lembur.jamPerHari - s.jamHari) : 0),
        sisaJamMinggu: sel.map((s) => Math.max(0, lembur.jamPerMinggu - s.jamMinggu)),
        jamTerpakaiHari: sel.map((s) => s.jamHari),
      }] : []),
    }];
  });
}
