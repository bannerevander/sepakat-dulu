import "server-only";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";
import type { HasilPengaturanProduksi, UbahPengaturanProduksi } from "@/server/kontrak-pemasok";

export async function bacaPengaturanProduksi(tx: Tx, workspace: string): Promise<HasilPengaturanProduksi> {
  const tahap = await tx<HasilPengaturanProduksi["tahap"]>`
    select t.id as "idTahap", t.kunci, t.nama, t.satuan,
      coalesce(g.delta, 0) as delta, g.disahkan_pada::text as "deltaDisahkanPada",
      jsonb_build_object(
        'jamPerHari', coalesce(l.jam_per_hari, 2), 'jamPerMinggu', coalesce(l.jam_per_minggu, 10),
        'unitPerJam', coalesce(l.unit_per_jam, 0), 'tarifJamPertama', coalesce(l.tarif_jam_pertama, 0),
        'tarifJamBerikutnya', coalesce(l.tarif_jam_berikutnya, 0), 'aktif', coalesce(l.aktif, false),
        'disahkanPada', l.disahkan_pada
      ) as lembur
    from public.tahap t
    left join public.pengaturan_gangguan g on (g.workspace_id, g.tahap_id) = (t.workspace_id, t.id)
    left join public.kebijakan_lembur l on (l.workspace_id, l.tahap_id) = (t.workspace_id, t.id)
    where t.workspace_id = ${workspace} order by t.urutan
  `;
  return { tahap: [...tahap] };
}

export async function tulisPengaturanProduksi(tx: Tx, workspace: string, { peran, tahap }: UbahPengaturanProduksi) {
  // shortcut: pemilik mengusulkan dan kepala mengesahkan lewat peran demo, ganti dengan keanggotaan akun saat login tersedia.
  const sah = peran === "kepala_produksi";
  const tanggalSah = sah ? tx`statement_timestamp()` : tx`null`;
  for (const { idTahap, delta, lembur } of tahap) {
    const hasil = await tx`
      insert into public.pengaturan_gangguan (workspace_id, tahap_id, delta, disahkan_pada)
      select workspace_id, id, ${delta}, ${tanggalSah}::timestamptz
      from public.tahap where workspace_id = ${workspace} and id = ${idTahap}
      on conflict (workspace_id, tahap_id) do update set delta = excluded.delta,
        sumber = 'manual', n_data = null, disahkan_oleh = null, disahkan_pada = excluded.disahkan_pada
      returning tahap_id
    `;
    if (!hasil.length) throw new Galat("AKSES_DITOLAK", 403);
    await tx`
      insert into public.kebijakan_lembur (
        workspace_id, tahap_id, jam_per_hari, jam_per_minggu, unit_per_jam, tarif_jam_pertama,
        tarif_jam_berikutnya, aktif, disahkan_pada
      )
      values (${workspace}, ${idTahap}, ${lembur.jamPerHari}, ${lembur.jamPerMinggu}, ${lembur.unitPerJam},
        ${lembur.tarifJamPertama}, ${lembur.tarifJamBerikutnya}, ${lembur.aktif}, ${tanggalSah})
      on conflict (workspace_id, tahap_id) do update set
        jam_per_hari = excluded.jam_per_hari, jam_per_minggu = excluded.jam_per_minggu,
        unit_per_jam = excluded.unit_per_jam, tarif_jam_pertama = excluded.tarif_jam_pertama,
        tarif_jam_berikutnya = excluded.tarif_jam_berikutnya, aktif = excluded.aktif, disahkan_pada = excluded.disahkan_pada
    `;
  }
  if (sah) {
    await tx`insert into public.log_audit(workspace_id, aktor, aksi, data)
      values (${workspace}, 'kepala_produksi_demo', 'sahkan_pengaturan_produksi', ${tx.json({ tahap })})`;
  }
  return { tersimpan: true as const };
}
