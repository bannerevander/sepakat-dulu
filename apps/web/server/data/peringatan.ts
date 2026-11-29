import "server-only";
import { ujiJanji, type OpsiJalanAman } from "@sepakat/engine";
import { bacaInput } from "@/server/konfirmasi/input";
import type { Tx } from "@/server/konfirmasi/workspace";
import type { SlotTenggat } from "@/server/kontrak";

export type PeringatanJanji = {
  idPenawaran: string;
  idPesanan: string;
  label: string;
  produk: string;
  jumlah: number;
  status: "rapuh" | "tidak_layak";
  tenggat: (SlotTenggat & { jumlah: number })[];
};

/**
 * FR-REAL-03 · Peringatan dini. Setiap janji aktif diuji ulang (mesin yang sama, H-07) untuk sisa hari kerjanya:
 * - produksi yang direncanakan janji ini sebelum hari ini dianggap sudah jadi, dikurangi kekurangan Lapor Harian
 *   pada hari itu (realisasi hari yang sudah lewat);
 * - kekurangan yang dilaporkan untuk hari ini mengurangi kapasitas bebas hari ini.
 * Hanya janji yang TURUN status (aman tanpa kekurangan → tidak aman dengan kekurangan) yang ditampilkan.
 */
export async function bacaPeringatan(tx: Tx, ws: string): Promise<{ peringatan: PeringatanJanji[] }> {
  // Kekurangan per (tahap, tanggal): rencana terbesar − total hasil, agar laporan beberapa produk tidak dihitung ganda.
  const kurang = await tx<{ tahap: string; tanggal: string; kurang: number }[]>`
    select l.tahap_id::text as tahap, l.tanggal::text, (max(l.rencana) - sum(l.aktual_lolos_qc))::int as kurang
    from public.lapor_harian l where l.workspace_id = ${ws}
    group by l.tahap_id, l.tanggal having max(l.rencana) > sum(l.aktual_lolos_qc)`;
  if (!kurang.length) return { peringatan: [] };
  const kurangDi = (tahap: string, tanggal: string) => kurang.find((x) => x.tahap === tahap && x.tanggal === tanggal)?.kurang ?? 0;

  const aktif = await tx<{ id: string; janji: string; idPesanan: string; tenggat: (SlotTenggat & { jumlah: number })[]; tuas: OpsiJalanAman["tuas"]; label: string; produk: string; jumlah: number }[]>`
    select k.penawaran_id as id, k.id as janji, k.pesanan_id as "idPesanan", o.tenggat, o.tuas, p.label_pembeli as label,
      p.keluarga_produk as produk, p.jumlah_total as jumlah
    from public.kesepakatan k
    join public.opsi_penawaran o on o.id = k.opsi_id
    join public.pesanan p on p.id = k.pesanan_id
    where k.workspace_id = ${ws} and k.status = 'aktif'
    order by k.dibuat_pada desc limit 20`;
  const peringatan: PeringatanJanji[] = [];
  for (const a of aktif) {
    // shortcut: janji dengan porsi mitra (L6) belum diuji ulang di sini; tambahkan bila kuota mitra ikut dilaporkan harian.
    if (a.tuas.some((l) => l.kode === "L6")) continue;
    let k: Awaited<ReturnType<typeof bacaInput>>;
    try {
      k = await bacaInput(tx, a.id, true);
    } catch {
      continue;
    }
    const { input, tahapIds } = k;
    const { hari } = input;
    const tenggat = a.tenggat.map((t) => ({ hari: hari.indexOf(t.tanggal), batas: t.batas, jumlah: t.jumlah }));
    // Tenggat yang sudah lewat dicatat lewat serah terima, bukan diuji ulang di sini.
    if (!tenggat.length || tenggat.some((t) => t.hari < 0)) continue;

    // Progres janji: rencana produksi tahap terakhir sebelum hari ini, dikurangi kekurangan laporan pada hari itu.
    const akhir = tahapIds[tahapIds.length - 1];
    const lalu = await tx<{ tanggal: string; jumlah: number }[]>`
      select tanggal::text, sum(jumlah)::int as jumlah from public.alokasi
      where kesepakatan_id = ${a.janji} and tahap_id = ${akhir} and jenis in ('normal', 'lembur') and tanggal < ${input.hariIni}::date
      group by tanggal`;
    const jadiRencana = lalu.reduce((n, r) => n + r.jumlah, 0);
    const jadiNyata = lalu.reduce((n, r) => n + r.jumlah - Math.min(r.jumlah, kurangDi(akhir, r.tanggal)), 0);

    // Lembur yang sudah disetujui untuk janji ini tetap dipakai (L4).
    const ekstra = input.tahap.map(() => hari.map(() => 0));
    for (const l of a.tuas) {
      if (l.kode !== "L4") continue;
      for (const p of l.penempatan) {
        const s = input.tahap.findIndex((t) => t.kunci === p.kunciTahap);
        const d = hari.indexOf(p.tanggal);
        if (s >= 0 && d >= 0) ekstra[s][d] += p.tambahanUnit;
      }
    }
    const bebas = input.bebas.map((baris, s) =>
      baris.map((v, d) => (v === null ? null : Math.max(0, v - kurangDi(tahapIds[s], hari[d])))),
    );
    const stok = (jadi: number) => Math.min(input.sisaSerah, input.stokJadi + jadi);
    try {
      const dasar = { ...input, tenggat, ekstra, minimumWajib: tenggat[0].jumlah, tuasDiizinkan: [] };
      const sebelum = ujiJanji({ ...dasar, stokJadi: stok(jadiRencana) });
      const sesudah = ujiJanji({ ...dasar, stokJadi: stok(jadiNyata), bebas });
      if (sebelum.status === "aman" && (sesudah.status === "rapuh" || sesudah.status === "tidak_layak")) {
        peringatan.push({ idPenawaran: a.id, idPesanan: a.idPesanan, label: a.label, produk: a.produk, jumlah: a.jumlah, status: sesudah.status, tenggat: a.tenggat });
      }
    } catch {
      // Input yang tidak valid untuk diuji ulang (mis. kalender berubah) dilewati, bukan dianggap aman atau rawan.
    }
  }
  return { peringatan };
}
