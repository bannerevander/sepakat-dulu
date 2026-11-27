import "server-only";
import { hariCari } from "@/lib/cari/umum";
import type { periksaPermintaan } from "@/server/cari/validasi";
import { db } from "@/server/db";

type PermintaanSah = Extract<ReturnType<typeof periksaPermintaan>, { jenis: "sah" }>["nilai"];

export async function simpanPermintaan(slug: string, r: PermintaanSah, akunPembeli: string | null = null) {
  const sql = db();
  // Bengkel contoh (tanpa akun) tidak menerima permintaan (D-18).
  const [baris] = await sql<{ id: string }[]>`
    insert into public.permintaan_masuk (
      workspace_id, keluarga_produk, jumlah, tanggal_wajib, label_pembeli, kontak_whatsapp, catatan, akun_pembeli_id
    )
    select p.workspace_id, ${r.produk}, ${r.jumlah}, ${hariCari()[r.hari]}::date, ${r.label}, ${r.kontak}, ${r.catatan}, ${akunPembeli}
    from public.profil_publik p
    join public.workspaces w on w.id = p.workspace_id and w.akun_id is not null
    where p.slug = ${slug} and p.tampil and ${r.produk} = any(p.keluarga_produk)
      and p.minimum_pesanan <= ${r.jumlah}
    for share of p
    returning id
  `;
  return baris ?? null;
}
