import { createHash } from "node:crypto";
import {
  cariJalanAman,
  kanonikalisasiJson,
  ujiJanji,
  type InputMesin,
  type OpsiJalanAman,
  type PenempatanLemburSel,
  type TenggatInput,
} from "@sepakat/engine";
import type {
  BarisKelayakan,
  OpsiPembeli,
  ResponsPembeli,
  TabelPembeli,
} from "../kontrak";
import type { Keadaan } from "../konfirmasi/input";
import { Galat } from "../konfirmasi/workspace";

function idOpsi(sidik: string, nilai: unknown) {
  const bytes = createHash("sha256")
    .update(sidik + kanonikalisasiJson(nilai))
    .digest();
  bytes[6] = (bytes[6] & 15) | 0x80;
  bytes[8] = (bytes[8] & 63) | 0x80;
  const hex = bytes.toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}
export function daftarOpsi(k: Keadaan) {
  return cariJalanAman(k.input).opsi.map((o) => {
    const publik: OpsiPembeli = {
      idOpsi: idOpsi(k.sidikJari, [o.urutan, o.tuas, o.tenggat]),
      biaya: o.biaya,
      pakaiLembur: o.pakaiLembur,
      pemilikTindakan: o.pemilikTindakan,
      prasyarat: o.tanggalMulaiProduksi,
      tenggat: o.tenggat.map(({ tanggal, batas, jumlah }) => ({
        tanggal,
        batas,
        jumlah,
      })),
    };
    return { o, publik };
  });
}

const slot = (t: Pick<TenggatInput, "hari" | "batas">) =>
  2 * t.hari + Number(t.batas === "setelah_produksi");
function barisKelayakan(input: InputMesin): BarisKelayakan[] {
  const hasil: BarisKelayakan[] = [];
  const tenggat = [...input.tenggat].sort((a, b) => slot(a) - slot(b));
  const domain = tenggat.map((t, i) => {
    const izin = input.tuasDiizinkan.find(
      (l) => l.kode === "L3" && l.indeksTenggat === i,
    );
    const slots = [slot(t)];
    if (izin?.kode === "L3") {
      const batas = tenggat[i + 1]
        ? slot(tenggat[i + 1])
        : input.hari.length * 2;
      for (
        let s = slot(t) + 1;
        s < batas && slots.length <= (izin.maksSlot ?? Infinity);
        s++
      )
        if (input.jenisHari?.[Math.floor(s / 2)] === "kerja") slots.push(s);
    }
    return slots;
  });
  const maju = input.tuasDiizinkan.find((l) => l.kode === "L2");
  for (let mulai = input.mulaiProduksi; mulai >= 0; mulai--) {
    if (
      mulai < input.mulaiProduksi &&
      (!maju ||
        input.hari[mulai] < (maju.batasTanggalPalingAwal ?? input.hariIni))
    )
      break;
    if (mulai < input.mulaiProduksi && input.jenisHari?.[mulai] !== "kerja")
      continue;
    // Hasil kumulatif di satu slot tidak bergantung pada pembagian jumlah (§10.4).
    const nilai = new Map<number, { nominal: number; terburuk: number }>();
    for (const s of new Set(domain.flat())) {
      const t = {
        hari: Math.floor(s / 2),
        batas:
          s % 2 ? ("setelah_produksi" as const) : ("sebelum_produksi" as const),
        jumlah: input.sisaSerah,
      };
      const b = ujiJanji({ ...input, mulaiProduksi: mulai, tenggat: [t] })
        .kartuBukti?.baris[0];
      if (b) nilai.set(s, { nominal: b.siapNominal, terburuk: b.siapTerburuk });
    }
    for (const a of domain[0])
      for (const b of domain[1] ?? [null]) {
        const ss = b === null ? [a] : [a, b];
        if (ss.some((s) => !nilai.has(s))) continue;
        hasil.push({
          prasyarat: input.hari[mulai],
          slotTenggat: ss.map((s) => ({
            tanggal: input.hari[Math.floor(s / 2)],
            batas: s % 2 ? "setelah_produksi" : "sebelum_produksi",
          })),
          siapNominal: ss.map((s) => nilai.get(s)!.nominal),
          siapTerburuk: ss.map((s) => nilai.get(s)!.terburuk),
        });
      }
  }
  return hasil;
}

export function tabel(k: Keadaan): TabelPembeli {
  return {
    sidikJari: k.sidikJari,
    minimumWajib: k.input.minimumWajib ?? 0,
    kelipatanBatch: k.input.kelipatanBatch,
    jumlah: k.input.sisaSerah,
    bertahap: k.input.aturanSerah === "bertahap",
    opsi: daftarOpsi(k).map((x) => x.publik),
    baris: barisKelayakan(k.input),
  };
}

export function pilihan(
  k: Keadaan,
  r: Exclude<ResponsPembeli, { jenis: "tolak" }>,
) {
  const daftar = daftarOpsi(k);
  if (r.sidikJari !== k.sidikJari)
    throw new Galat(
      "DATA_BERUBAH",
      409,
      daftar.map((x) => x.publik),
    );
  let input: InputMesin = k.input;
  let lembur: PenempatanLemburSel[] = [];
  let tuas: OpsiJalanAman["tuas"] = [];
  let publik: OpsiPembeli;
  let opsiMitra: OpsiJalanAman | null = null;
  if (r.jenis === "pilih") {
    const opsi = daftar.find((x) => x.publik.idOpsi === r.idOpsi);
    if (!opsi) throw new Galat("INPUT_TIDAK_VALID", 422);
    publik = opsi.publik;
    tuas = opsi.o.tuas;
    lembur = tuas.flatMap((l) => (l.kode === "L4" ? l.penempatan : []));
    if (opsi.o.pakaiMitra) opsiMitra = opsi.o;
    const ekstra = input.tahap.map(() => input.hari.map(() => 0));
    for (const l of lembur)
      ekstra[l.indeksTahap][l.indeksHari] += l.tambahanUnit;
    input = {
      ...input,
      mulaiProduksi: opsi.o.mulaiProduksi,
      tenggat: opsi.o.tenggat,
      ekstra,
    };
  } else {
    const b = barisKelayakan(input)[r.indeksBaris];
    const q = r.jumlahPertama,
      sisa = input.sisaSerah - q;
    if (
      !b ||
      sisa < 0 ||
      q < (input.minimumWajib ?? 0) ||
      (b.slotTenggat.length === 1
        ? sisa !== 0
        : sisa === 0 || q % input.kelipatanBatch !== 0)
    )
      throw new Galat("INPUT_TIDAK_VALID", 422);
    const tenggat = b.slotTenggat.map((s, i) => ({
      ...s,
      jumlah: i ? sisa : q,
    }));
    input = {
      ...input,
      mulaiProduksi: input.hari.indexOf(b.prasyarat),
      tenggat: tenggat.map((t) => ({
        ...t,
        hari: input.hari.indexOf(t.tanggal),
      })),
    };
    publik = {
      idOpsi: idOpsi(k.sidikJari, [b.prasyarat, tenggat]),
      prasyarat: b.prasyarat,
      tenggat,
      biaya: 0,
      pakaiLembur: false,
      pemilikTindakan: ["pembeli"],
    };
  }
  const uji = ujiJanji(input);
  // L6: ujiJanji publik tidak memasukkan unit mitra; opsi dari cariJalanAman (input & sidik jari sama) sudah teruji aman.
  if (opsiMitra)
    return {
      publik, tuas, lembur,
      uji: { ...uji, status: "aman" as const, tenggat: opsiMitra.tenggat, reservasi: opsiMitra.reservasi, kartuBukti: opsiMitra.kartuBukti,
        tanggalSemuaSiapNominal: opsiMitra.tanggalSemuaSiapNominal, tanggalSemuaSiapTerburuk: opsiMitra.tanggalSemuaSiapTerburuk },
    };
  return { publik, tuas, lembur, uji };
}
