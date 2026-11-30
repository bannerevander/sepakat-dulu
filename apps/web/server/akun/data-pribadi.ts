import "server-only";
import type postgres from "postgres";
import { z } from "zod";
import { cocokSandi, hashSandi } from "./sandi";
import { Galat } from "@/server/konfirmasi/workspace";

// FR-PRIV-01 (UU 27/2022): pemilik akun bisa mengunduh datanya dan menghapus akunnya sendiri.

/** Semua data milik akun sebagai JSON. Kata sandi (hash) tidak pernah ikut. */
export async function eksporData(sql: postgres.Sql, akun: string) {
  return sql.begin(async (tx) => {
    const [a] = await tx<{ email: string; nama: string | null; jenis: string; dibuat_pada: Date }[]>`
      select email, nama, jenis, dibuat_pada from public.akun where id = ${akun}`;
    if (!a) throw new Galat("MASUK_DIPERLUKAN", 401);
    const percakapan = await tx`
      select c.id, w.nama as bengkel, c.dibuat_pada,
        coalesce((select jsonb_agg(jsonb_build_object('pengirim', m.pengirim, 'jenis', m.jenis, 'isi', m.isi, 'pada', m.dibuat_pada) order by m.dibuat_pada)
          from public.pesan m where m.percakapan_id = c.id), '[]'::jsonb) as pesan
      from public.percakapan c join public.workspaces w on w.id = c.workspace_id
      where c.akun_pembeli_id = ${akun} or w.akun_id = ${akun}`;
    if (a.jenis === "pembeli") {
      const pesanan = await tx`
        select o.id, w.nama as bengkel, o.keluarga_produk as produk, o.jumlah_total as jumlah, o.dibuat_pada
        from public.pesanan o join public.workspaces w on w.id = o.workspace_id where o.akun_pembeli_id = ${akun}`;
      const permintaan = await tx`
        select keluarga_produk as produk, jumlah, tanggal_wajib, label_pembeli, kontak_whatsapp, catatan, status, dibuat_pada
        from public.permintaan_masuk where akun_pembeli_id = ${akun}
        union all
        select keluarga_produk, jumlah, tanggal_wajib, label_pembeli, kontak_whatsapp, catatan, 'papan', dibuat_pada
        from public.permintaan_terbuka where akun_pembeli_id = ${akun}`;
      return { akun: a, pesanan, permintaan, percakapan, diekspor: new Date().toISOString() };
    }
    const [w] = await tx<{ id: string }[]>`select id from public.workspaces where akun_id = ${akun}`;
    const ws = w?.id ?? null;
    const usaha = await tx`select nama, zona_waktu, pola_hari_kerja, dibuat_pada from public.workspaces where id = ${ws}`;
    const profil = await tx`select slug, nama_tampil, kota, alamat, keluarga_produk, minimum_pesanan, deskripsi, tampil from public.profil_publik where workspace_id = ${ws}`;
    const kapasitas = await tx`select t.nama as tahap, c.tanggal, c.jenis_hari, c.kapasitas_normal, c.cadangan, c.disahkan_pada
      from public.kapasitas_harian c join public.tahap t on t.id = c.tahap_id where c.workspace_id = ${ws} order by c.tanggal, t.urutan`;
    const pesanan = await tx`select o.kode, o.label_pembeli, o.keluarga_produk, o.jumlah_total, o.status, o.dibuat_pada,
      coalesce((select jsonb_agg(jsonb_build_object('versi', n.versi, 'status', n.status, 'permintaan', n.permintaan) order by n.versi)
        from public.penawaran n where n.pesanan_id = o.id), '[]'::jsonb) as penawaran
      from public.pesanan o where o.workspace_id = ${ws} order by o.dibuat_pada`;
    const kesepakatan = await tx`select id, status, kuitansi, hash_kuitansi, dibuat_pada from public.kesepakatan where workspace_id = ${ws}`;
    const lapor = await tx`select t.nama as tahap, l.keluarga_produk, l.tanggal, l.rencana, l.aktual_lolos_qc, l.menit_lembur
      from public.lapor_harian l join public.tahap t on t.id = l.tahap_id where l.workspace_id = ${ws} order by l.tanggal`;
    const mitra = await tx`select nama_samaran, jumlah, tanggal_siap, slot_siap, harga_per_unit, berlaku_sampai, terpakai from public.tawaran_mitra where workspace_id = ${ws}`;
    const permintaan = await tx`select label_pembeli, keluarga_produk, jumlah, tanggal_wajib, kontak_whatsapp, catatan, status, dibuat_pada
      from public.permintaan_masuk where workspace_id = ${ws}`;
    return { akun: a, usaha: usaha[0] ?? null, profil: profil[0] ?? null, kapasitas, pesanan, kesepakatan, lapor, mitra, permintaan, percakapan, diekspor: new Date().toISOString() };
  });
}

// Minimal 6 sama dengan daftar (D-19).
// R08-05: sandi baru tidak boleh spasi saja, berisi karakter kontrol (tak bisa diketik ulang di /masuk), atau sama dengan yang lama.
export const sandiBaruSkema = z.string().min(6).max(128).refine((s) => s.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(s));
export const gantiSandiSkema = z
  .strictObject({ sandiLama: z.string().min(1).max(128), sandiBaru: sandiBaruSkema })
  .refine((d) => d.sandiBaru !== d.sandiLama);

/**
 * Ganti kata sandi saat sudah masuk; wajib kata sandi lama (sesi yang tertinggal di perangkat lain saja tidak cukup).
 * shortcut: cookie sesi tanpa tabel sesi, jadi perangkat lain yang sudah masuk tetap masuk sampai cookie-nya
 * kedaluwarsa (maks. 30 hari); tambah tabel sesi bila perlu "keluar dari semua perangkat".
 */
export async function gantiSandi(sql: postgres.Sql, akun: string, sandiLama: string, sandiBaru: string) {
  // R08-02: scrypt di luar transaksi (tidak menahan koneksi/kunci); simpan dengan compare-and-swap pada hash lama.
  const [a] = await sql<{ sandi_hash: string }[]>`select sandi_hash from public.akun where id = ${akun}`;
  if (!a) throw new Galat("MASUK_DIPERLUKAN", 401);
  if (!(await cocokSandi(sandiLama, a.sandi_hash))) throw new Galat("MASUK_GAGAL", 401);
  const hashBaru = await hashSandi(sandiBaru);
  const ganti = await sql`update public.akun set sandi_hash = ${hashBaru} where id = ${akun} and sandi_hash = ${a.sandi_hash} returning id`;
  // Diganti bersamaan dari tempat lain (atau akun dihapus): sandi lama yang dikirim tidak berlaku lagi.
  if (!ganti.length) throw new Galat("MASUK_GAGAL", 401);
  // R09-09: tautan lupa sandi yang masih aktif tidak boleh menimpa sandi yang baru diganti.
  await sql`delete from public.reset_sandi where akun_id = ${akun}`;
  return { diganti: true as const };
}

export const hapusAkunSkema = z.strictObject({ email: z.string().trim().toLowerCase().max(254), sandi: z.string().min(1).max(128) });

/**
 * Hapus akun beserta seluruh datanya (workspace, pesanan, chat ikut terhapus lewat ON DELETE CASCADE). Konfirmasi
 * dengan mengetik ulang email. Permintaan pembeli yang memuat nomor WhatsApp juga dihapus.
 */
export async function hapusAkun(sql: postgres.Sql, akun: string, email: string, sandi: string) {
  return sql.begin(async (tx) => {
    const [a] = await tx<{ email: string; sandi_hash: string }[]>`select email, sandi_hash from public.akun where id = ${akun} for update`;
    if (!a) throw new Galat("MASUK_DIPERLUKAN", 401);
    // R07-13: penghapusan permanen wajib email + kata sandi (sesi yang tertinggal saja tidak cukup).
    if (a.email.toLowerCase() !== email || !(await cocokSandi(sandi, a.sandi_hash))) throw new Galat("MASUK_GAGAL", 401);
    // R07-01: kunci workspace agar tidak balapan dengan konfirmasi/kapasitas; lembur dihapus lebih dulu.
    await tx`select id from public.workspaces where akun_id = ${akun} for update`;
    await tx`set constraints all deferred`;
    await tx`delete from public.pengecualian_lembur where workspace_id in (select id from public.workspaces where akun_id = ${akun})`;
    // R07-02: nomor WhatsApp pembeli dihapus dari permintaan dan tautan yang tetap disimpan bengkel.
    await tx`delete from public.permintaan_terbuka where akun_pembeli_id = ${akun}`;
    await tx`delete from public.permintaan_masuk where akun_pembeli_id = ${akun} and status = 'baru'`;
    await tx`update public.permintaan_masuk set kontak_whatsapp = null, kontak_dihapus_pada = clock_timestamp()
      where akun_pembeli_id = ${akun} and kontak_whatsapp is not null`;
    await tx`update public.tautan_pembeli l set kontak_pembeli = null, kontak_dihapus_pada = clock_timestamp()
      from public.penawaran n join public.pesanan o on o.id = n.pesanan_id
      where l.penawaran_id = n.id and o.akun_pembeli_id = ${akun} and l.kontak_pembeli is not null`;
    await tx`delete from public.akun where id = ${akun}`;
    return { terhapus: true as const };
  });
}
