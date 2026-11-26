import { z } from "zod";
import {
  hitungSidikJariInput,
  kanonikalisasiJson,
  sha256Hex,
  kunciMingguSenin,
  PROFIL_YURISDIKSI_ID,
  validasiInputMesin,
  type KebijakanLembur,
  type InputMesin,
  type JenisHari,
} from "@sepakat/engine";
import { Galat, type Tx } from "./workspace";
import { HARI_DEMO } from "../demo/sesi";

const permintaan = z.object({
  aturanSerah: z.enum(["bertahap", "wajib_lengkap"]),
  kelipatanBatch: z.number().int().positive(),
  minimumWajib: z.number().int().nonnegative().nullable().optional(),
  prasyaratBisaDimajukan: z.boolean().default(false),
  awalHorizon: z.iso.date().optional(),
  akhirHorizon: z.iso.date().optional(),
  tenggat: z
    .array(
      z.object({
        tanggal: z.iso.date(),
        batas: z.enum(["sebelum_produksi", "setelah_produksi"]),
        jumlah: z.number().int().positive(),
        bolehDigeser: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(2),
});

function belumSah(): never {
  throw new Galat("DATA_BELUM_SAH", 409);
}

export async function bacaInput(tx: Tx, id: string, perkiraan = false) {
  const [p] =
    await tx`select p.*, o.jumlah_total-o.jumlah_terserah as sisa, o.stok_jadi,
    w.versi_template as versi_aktif, w.template_id,w.profil_yurisdiksi_kode,w.pola_hari_kerja,
    -- Jam demo tetap (sama dengan UI dan pencarian), agar seed 30 Nov–11 Des tetap bisa dikunci saat penilaian 1–10 Des.
    case when w.demo then ${HARI_DEMO} else (clock_timestamp() at time zone w.zona_waktu)::date::text end as hari_ini,
    (p.prasyarat_pada at time zone w.zona_waktu)::date::text as prasyarat,
    l.jawaban_minimum,l.jawaban_bertahap,
    (select k.id from kesepakatan k where k.pesanan_id=p.pesanan_id and k.status='aktif') as lama
    from penawaran p join pesanan o on o.id=p.pesanan_id join workspaces w on w.id=p.workspace_id
    left join tautan_pembeli l on l.penawaran_id=p.id where p.id=${id}`;
  if (
    !p ||
    p.profil_yurisdiksi_kode !== "ID" ||
    p.versi_aktif !== p.versi_template ||
    (p.permintaan.templateId && p.template_id !== p.permintaan.templateId)
  )
    belumSah();
  const parsed = permintaan.safeParse(p.permintaan);
  if (!parsed.success) belumSah();
  const r = parsed.data;
  const ws = String(p.workspace_id);
  const tahap =
    await tx`select t.id,t.kunci,t.nama,t.lag_hari,g.delta,g.disahkan_pada,
    b.jam_per_hari,b.jam_per_minggu,b.unit_per_jam,b.tarif_jam_pertama,b.tarif_jam_berikutnya,
    b.aktif,b.disahkan_pada as lembur_disahkan,b.diubah_pada as versi_kebijakan
    from tahap t left join pengaturan_gangguan g on g.tahap_id=t.id
    left join kebijakan_lembur b on b.tahap_id=t.id where t.workspace_id=${ws} order by t.urutan`;
  const pengaturanSah = tahap.every((t) =>
    (t.delta === null || t.disahkan_pada) && (t.aktif === null || t.lembur_disahkan));

  // Tanpa awal khusus, cakup minggu prasyarat, termasuk hari yang boleh dimajukan.
  const awal = [
    String(p.hari_ini),
    r.awalHorizon ?? kunciMingguSenin(p.prasyarat),
  ]
    .sort()
    .at(-1)!;
  const terakhirDiminta = r.tenggat
    .map((t) => t.tanggal)
    .sort()
    .at(-1)!;
  const akhir = r.akhirHorizon ?? terakhirDiminta;
  if (akhir < terakhirDiminta) belumSah();
  const kalender = await tx`select d::date::text as tanggal from
    generate_series(${awal}::date::timestamp,least(${akhir}::date,${awal}::date+62)::timestamp,interval '1 day') d
    where extract(isodow from d)<=${p.pola_hari_kerja} or d::date in ${tx(r.tenggat.map((t) => t.tanggal))}
    or exists
    (select 1 from kapasitas_harian c where c.workspace_id=${ws} and c.tanggal=d::date)
    order by d limit 32`;
  const hari = kalender.map((d) => String(d.tanggal));
  if (!perkiraan && (!hari.length || hari.length > 31 || !hari.includes(akhir))) belumSah();
  const sel =
    await tx`select c.tahap_id,c.tanggal::text,c.jenis_hari,c.disahkan_pada,c.kapasitas_normal,c.cadangan,
    coalesce(a.terpakai,0)::int as terpakai, a.riwayat
    from kapasitas_harian c left join lateral (
      select sum(a.jumlah) filter(where a.jenis not in ('lembur','cadangan_dilepas')) as terpakai,
        jsonb_agg(jsonb_build_array(a.id,a.jenis,a.jumlah) order by a.id) as riwayat
      from alokasi a left join kesepakatan k on k.id=a.kesepakatan_id
      where (k.status='aktif' or a.kesepakatan_id is null) and a.workspace_id=c.workspace_id and a.tahap_id=c.tahap_id and a.tanggal=c.tanggal
        and a.pesanan_id is distinct from ${p.pesanan_id}::uuid
    ) a on true where c.workspace_id=${ws} and c.tanggal between ${awal} and ${akhir}
    order by c.tahap_id,c.tanggal`;
  const cells = new Map(sel.map((c) => [c.tahap_id + "/" + c.tanggal, c]));
  const jenisHari: JenisHari[] = hari.map((d) => {
    const jenis = cells.get(tahap[0]?.id + "/" + d)?.jenis_hari;
    return jenis && tahap.every((t) => cells.get(t.id + "/" + d)?.jenis_hari === jenis)
      ? jenis : "tidak_diketahui";
  });
  const kalenderSah = hari.every((d, i) =>
    jenisHari[i] !== "tidak_diketahui" && tahap.every((t) => cells.get(t.id + "/" + d)?.disahkan_pada));
  const bebas = tahap.map((t) =>
    hari.map((d) => {
      const c = cells.get(t.id + "/" + d);
      return c ? c.kapasitas_normal - c.cadangan - c.terpakai : null;
    }),
  );
  const jam = await tx`select e.tahap_id,e.tanggal::text,sum(e.jam)::int as jam
    from pengecualian_lembur e join kesepakatan k on k.id=e.kesepakatan_id
    where e.workspace_id=${ws} and (k.pesanan_id<>${p.pesanan_id} or e.tanggal<${p.hari_ini})
    and e.tanggal between date_trunc('week',${awal}::date)::date
    and date_trunc('week',${akhir}::date)::date+6 group by e.tahap_id,e.tanggal order by e.tahap_id,e.tanggal`;
  const kebijakan: KebijakanLembur[] = tahap
    .filter((t) => t.aktif && t.lembur_disahkan)
    .map((t) => {
      const saldo = jam.filter((e) => e.tahap_id === t.id);
      const terpakai = hari.map(
        (d) => saldo.find((e) => e.tanggal === d)?.jam ?? 0,
      );
      return {
        kunciTahap: t.kunci,
        unitPerJam: Number(t.unit_per_jam),
        jamPerHari: t.jam_per_hari,
        jamPerMinggu: t.jam_per_minggu,
        tarifJamPertama: t.tarif_jam_pertama,
        tarifJamBerikutnya: t.tarif_jam_berikutnya,
        jamTerpakaiHari: terpakai,
        sisaJamHari: terpakai.map((h) => Math.max(0, t.jam_per_hari - h)),
        sisaJamMinggu: hari.map((d) =>
          Math.max(
            0,
            t.jam_per_minggu -
              saldo
                .filter(
                  (e) => kunciMingguSenin(e.tanggal) === kunciMingguSenin(d),
                )
                .reduce((a, e) => a + e.jam, 0),
          ),
        ),
      };
    });
  const lengkap =
    r.aturanSerah === "wajib_lengkap" ||
    p.jawaban_bertahap === false ||
    p.jawaban_minimum === p.sisa;
  const tenggat = r.tenggat.map((t) => ({
    hari: hari.indexOf(t.tanggal),
    batas: t.batas,
    jumlah: t.jumlah,
  }));
  const input: InputMesin = {
    hariIni: p.hari_ini,
    hari,
    jenisHari,
    bebas,
    tahap: tahap.map((t) => ({
      kunci: t.kunci,
      nama: t.nama,
      lagHari: t.lag_hari,
    })),
    mulaiProduksi: hari.findIndex((d) => d >= p.prasyarat),
    stokJadi: p.stok_jadi,
    sisaSerah: p.sisa,
    tenggat: lengkap ? [{ ...tenggat[0], jumlah: p.sisa }] : tenggat,
    minimumWajib: lengkap
      ? p.sisa
      : (p.jawaban_minimum ?? r.minimumWajib ?? null),
    kelipatanBatch: r.kelipatanBatch,
    aturanSerah: lengkap ? "wajib_lengkap" : "bertahap",
    gamma: 1,
    delta: Object.fromEntries(tahap.map((t) => [t.kunci, t.delta ?? 0])),
    profilYurisdiksi: PROFIL_YURISDIKSI_ID,
    tuasDiizinkan: [
      ...(!lengkap ? [{ kode: "L1" as const }] : []),
      ...(r.prasyaratBisaDimajukan ? [{ kode: "L2" as const }] : []),
      ...r.tenggat
        .slice(0, lengkap ? 1 : 2)
        .flatMap((t, i) =>
          t.bolehDigeser ? [{ kode: "L3" as const, indeksTenggat: i }] : [],
        ),
      ...(kebijakan.length ? [{ kode: "L4" as const, kebijakan }] : []),
    ],
  };
  const validasi = validasiInputMesin(input);
  if (!validasi.valid && perkiraan) {
    throw new Galat("INPUT_TIDAK_VALID", 422, undefined, [...new Set(validasi.galat.map(({ kode }) => kode))]);
  }
  const inputSah = pengaturanSah && kalenderSah && bebas.every((row) => row.every((v) => v === null || v >= 0));
  if (!validasi.valid || (!perkiraan && !inputSah)) belumSah();
  const sidikJari = sha256Hex(
    kanonikalisasiJson({
      mesin: hitungSidikJariInput(input),
      tuas: input.tuasDiizinkan,
      id,
      versi: p.versi,
      lama: p.lama,
      template: p.template_id,
      versiTemplate: p.versi_template,
      prasyarat: p.prasyarat_pada.toISOString(),
      sel: sel.map((c) => [
        c.tanggal,
        c.tahap_id,
        c.kapasitas_normal,
        c.cadangan,
        c.riwayat,
        c.disahkan_pada?.toISOString(),
      ]),
      kebijakan: tahap.map((t) => [
        t.id,
        t.versi_kebijakan?.toISOString() ?? null,
        t.disahkan_pada?.toISOString() ?? null,
      ]),
    }),
  );
  return {
    input,
    inputSah,
    sidikJari,
    ws,
    id,
    pesanan: String(p.pesanan_id),
    lama: p.lama as string | null,
    tahapIds: tahap.map((t) => String(t.id)),
    disahkan: p.sidik_jari_input as string | null,
  };
}
export type Keadaan = Omit<Awaited<ReturnType<typeof bacaInput>>, "inputSah">;
