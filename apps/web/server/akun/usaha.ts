import "server-only";
import { z } from "zod";
import { KOTA } from "@/lib/cari/umum";
import { simpanProfilSaya } from "@/server/data/profil-publik";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";

const SEKTOR = { konveksi: "konveksi-v1", percetakan: "percetakan-v1" } as const;
// Template bengkel contoh memakai kode berawalan sektor (mis. "percetakan-demo-medan-v1"), temuan R05-07.
const sektorDari = (kode: string) => (kode.startsWith("percetakan") ? "percetakan" : kode.startsWith("konveksi") ? "konveksi" : "lain");

export const aturUsaha = z.strictObject({
  nama: z.string().trim().min(1).max(80),
  zonaWaktu: z.enum(["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"]),
  sektor: z.enum(["konveksi", "percetakan"]),
  polaHariKerja: z.union([z.literal(5), z.literal(6)]),
  kapasitas: z.array(z.number().int().min(0).max(99_990)).min(1).max(5),
  // Lokasi usaha saat daftar (opsional bagi klien lama): disimpan ke profil publik yang masih tersembunyi.
  kota: z.enum(KOTA).optional(),
  alamat: z.string().trim().min(10).max(300).optional(),
});
export type AturUsaha = z.infer<typeof aturUsaha>;

// Tahap, Δ (0, belum sah), dan kebijakan lembur (mati, belum sah) dari template sektor resmi.
async function pasangTahap(tx: Tx, workspace: string) {
  await tx`insert into public.tahap (workspace_id, kunci, nama, urutan, satuan, lag_hari)
    select w.id, t.isi ->> 'kunci', t.isi ->> 'nama', t.urutan, t.isi ->> 'satuan', (t.isi ->> 'lagHari')::smallint
    from public.workspaces w join public.template_sektor s on (s.id, s.versi) = (w.template_id, w.versi_template)
    cross join lateral jsonb_array_elements(s.konfigurasi -> 'tahap') with ordinality as t(isi, urutan)
    where w.id = ${workspace}`;
  await tx`insert into public.pengaturan_gangguan (workspace_id, tahap_id, delta, gamma, sumber)
    select workspace_id, id, 0, 1, 'manual' from public.tahap where workspace_id = ${workspace}`;
  await tx`insert into public.kebijakan_lembur (workspace_id, tahap_id, jam_per_hari, jam_per_minggu, unit_per_jam,
      tarif_jam_pertama, tarif_jam_berikutnya, aktif)
    select t.workspace_id, t.id, 2, 10, coalesce((x.isi ->> 'unitPerJam')::numeric, 0), 0, 0, false
    from public.tahap t join public.workspaces w on w.id = t.workspace_id
    join public.template_sektor s on (s.id, s.versi) = (w.template_id, w.versi_template)
    cross join lateral jsonb_array_elements(s.konfigurasi -> 'tahap') as x(isi)
    where t.workspace_id = ${workspace} and x.isi ->> 'kunci' = t.kunci`;
}

export async function buatWorkspace(tx: Tx, akun: string) {
  const [w] = await tx<{ id: string }[]>`
    insert into public.workspaces (nama, template_id, versi_template, akun_id)
    select 'Usaha saya', id, versi, ${akun} from public.template_sektor
    where kode = ${SEKTOR.konveksi} order by versi desc limit 1
    returning id`;
  if (!w) throw new Galat("LAYANAN_TIDAK_TERSEDIA", 503);
  await pasangTahap(tx, w.id);
}

export async function bacaUsaha(tx: Tx, workspace: string) {
  const [u] = await tx<{ nama: string; zonaWaktu: string; sektor: string; polaHariKerja: number; hariIni: string; contoh: boolean; kota: string | null; alamat: string | null; batch: number; produkUtama: string | null }[]>`
    select w.nama, w.zona_waktu as "zonaWaktu", s.kode as sektor, w.pola_hari_kerja as "polaHariKerja",
      coalesce(w.hari_tetap, (clock_timestamp() at time zone w.zona_waktu)::date)::text as "hariIni",
      w.hari_tetap is not null as contoh, p.kota, p.alamat,
      (s.konfigurasi ->> 'kelipatanBatch')::int as batch, p.keluarga_produk[1] as "produkUtama"
    from public.workspaces w join public.template_sektor s on s.id = w.template_id
    left join public.profil_publik p on p.workspace_id = w.id
    where w.id = ${workspace}`;
  return { ...u, sektor: sektorDari(u.sektor) };
}

// Wizard "Siapkan usaha" (S-20, FR-WS-01..03): kapasitas disimpan sebagai perkiraan 28 hari; kepala produksi mengesahkan di Kapasitas.
export async function simpanUsaha(tx: Tx, workspace: string, u: AturUsaha) {
  const [w] = await tx<{ kode: string; pesanan: boolean }[]>`
    select s.kode, exists (select 1 from public.pesanan p where p.workspace_id = w.id) as pesanan
    from public.workspaces w join public.template_sektor s on s.id = w.template_id where w.id = ${workspace}`;
  if (sektorDari(w.kode) !== u.sektor) {
    // Ganti sektor = ganti tahap; hanya aman sebelum ada pesanan.
    if (w.pesanan) throw new Galat("SEKTOR_TERKUNCI", 409);
    await tx`delete from public.tahap where workspace_id = ${workspace}`;
    await tx`update public.workspaces w set template_id = s.id, versi_template = s.versi
      from (select id, versi from public.template_sektor where kode = ${SEKTOR[u.sektor]} order by versi desc limit 1) s
      where w.id = ${workspace}`;
    await pasangTahap(tx, workspace);
    // Produk profil mungkin tidak cocok lagi dengan sektor baru: sembunyikan sampai pemilik meninjau (R03-07).
    await tx`update public.profil_publik set sektor = ${u.sektor}, tampil = false where workspace_id = ${workspace}`;
  }
  // Sabtu tidak boleh dijadikan hari istirahat bila sudah sah sebagai hari kerja atau sudah ada lembur (H-03, INV-6;
  // temuan Neon R03-07). Pemilik mengubah sel itu dulu di halaman Kapasitas.
  if (u.polaHariKerja === 5) {
    const [sabtu] = await tx`
      select 1 from public.kapasitas_harian c
      where c.workspace_id = ${workspace} and extract(isodow from c.tanggal) = 6 and c.jenis_hari = 'kerja'
        and c.disahkan_pada is not null
      union all
      select 1 from public.pengecualian_lembur e where e.workspace_id = ${workspace} and extract(isodow from e.tanggal) = 6
      limit 1`;
    if (sabtu) throw new Galat("HARI_KERJA_TERKUNCI", 409);
  }
  await tx`update public.workspaces set nama = ${u.nama}, zona_waktu = ${u.zonaWaktu}, pola_hari_kerja = ${u.polaHariKerja}
    where id = ${workspace}`;
  const tahap = await tx<{ id: string }[]>`select id from public.tahap where workspace_id = ${workspace} order by urutan`;
  if (tahap.length !== u.kapasitas.length) throw new Galat("INPUT_TIDAK_VALID", 422);
  await tx`
    insert into public.kapasitas_harian (workspace_id, tahap_id, tanggal, jenis_hari, kapasitas_normal, cadangan)
    select ${workspace}, k.tahap_id, d.tanggal,
      case when extract(isodow from d.tanggal) <= ${u.polaHariKerja} then 'kerja' else 'istirahat' end,
      case when extract(isodow from d.tanggal) <= ${u.polaHariKerja} then k.kapasitas else 0 end, 0
    from unnest(${tahap.map((t) => t.id)}::uuid[], ${u.kapasitas}::integer[]) as k(tahap_id, kapasitas)
    cross join public.workspaces w
    cross join lateral generate_series(
      coalesce(w.hari_tetap, (clock_timestamp() at time zone w.zona_waktu)::date),
      coalesce(w.hari_tetap, (clock_timestamp() at time zone w.zona_waktu)::date) + 27, interval '1 day'
    ) as d(tanggal)
    where w.id = ${workspace}
    on conflict (workspace_id, tahap_id, tanggal) do update set
      jenis_hari = excluded.jenis_hari, kapasitas_normal = excluded.kapasitas_normal, cadangan = 0
      where public.kapasitas_harian.disahkan_pada is null`;
  if (u.kota) {
    const [ada] = await tx`select 1 from public.profil_publik where workspace_id = ${workspace}`;
    if (ada) {
      await tx`update public.profil_publik set kota = ${u.kota}, alamat = ${u.alamat ?? null} where workspace_id = ${workspace}`;
    } else {
      // Profil awal tersembunyi; pemilik melengkapi produk & deskripsi lalu menampilkannya di Profil publik.
      await simpanProfilSaya(tx, workspace, {
        tampil: false, nama: u.nama, kota: u.kota, alamat: u.alamat,
        produk: [u.sektor === "percetakan" ? "buku" : "kaos"], minimum: 0, deskripsi: "",
      });
    }
  }
  return { tersimpan: true as const };
}
