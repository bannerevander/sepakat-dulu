import { describe, expect, it } from "vitest";
import { ujiJanji, type InputMesin } from "@sepakat/engine";
import { inputKDemo } from "../../lib/demo/mesin";
import { konfirmasiPenawaran, responsPembeli } from "../kontrak";
import type { Keadaan } from "../konfirmasi/input";
import { pilihan, tabel } from "./kelayakan";

const keadaan = (input: InputMesin): Keadaan => ({
  input,
  sidikJari: "b".repeat(64),
  disahkan: null,
  ws: "ws",
  id: "penawaran",
  pesanan: "pesanan",
  lama: null,
  tahapIds: ["a", "b", "c"],
});
describe("Tabel kelayakan pembeli", () => {
  it("semua kombinasi L2 dan slot L3 berisi hanya tanggal, slot, dan hasil mesin", () => {
    const input = inputKDemo();
    input.jenisHari = input.hari.map(() => "kerja");
    input.tenggat[0].hari = 2;
    input.tuasDiizinkan.push({ kode: "L3", indeksTenggat: 0 });
    const t = tabel(keadaan(input));
    expect(t.baris.length).toBeGreaterThan(2);
    for (const baris of t.baris) {
      expect(Object.keys(baris).sort()).toEqual([
        "prasyarat",
        "siapNominal",
        "siapTerburuk",
        "slotTenggat",
      ]);
      const r = ujiJanji({
        ...input,
        mulaiProduksi: input.hari.indexOf(baris.prasyarat),
        tenggat: baris.slotTenggat.map((s, i) => ({
          hari: input.hari.indexOf(s.tanggal),
          batas: s.batas,
          jumlah: input.tenggat[i].jumlah,
        })),
      });
      expect(baris.siapNominal).toEqual(
        r.kartuBukti?.baris.map((b) => b.siapNominal),
      );
      expect(baris.siapTerburuk).toEqual(
        r.kartuBukti?.baris.map((b) => b.siapTerburuk),
      );
    }
    for (const o of t.opsi)
      expect(Object.keys(o).sort()).toEqual([
        "biaya",
        "idOpsi",
        "pakaiLembur",
        "pemilikTindakan",
        "prasyarat",
        "tenggat",
      ]);
  });
  it("AT-26 memakai 140 kapasitas sah sebelum gangguan 40 untuk pesanan 100", () => {
    const k = keadaan({
      ...inputKDemo(),
      tahap: [{ kunci: "jahit", nama: "Jahit", lagHari: 0 }],
      hari: ["2026-12-01"],
      jenisHari: ["kerja"],
      bebas: [[140]],
      sisaSerah: 100,
      mulaiProduksi: 0,
      minimumWajib: 100,
      tenggat: [{ hari: 0, batas: "setelah_produksi", jumlah: 100 }],
      tuasDiizinkan: [],
    });
    expect(tabel(k).baris[0]).toMatchObject({
      siapNominal: [100],
      siapTerburuk: [100],
    });
  });
  it("usul rapuh boleh disimpan; pilihan lintas snapshot dan jumlah di luar batch ditolak", () => {
    const k = keadaan(inputKDemo());
    const r = {
      jenis: "usul" as const,
      sidikJari: k.sidikJari,
      indeksBaris: 0,
      jumlahPertama: 400,
    };
    expect(pilihan(k, r).uji.status).toBe("rapuh");
    expect(() => pilihan(k, { ...r, jumlahPertama: 399 })).toThrow(
      "INPUT_TIDAK_VALID",
    );
    expect(() => pilihan(k, { ...r, sidikJari: "c".repeat(64) })).toThrow(
      "DATA_BERUBAH",
    );
  });
  it("validasi menolak angka pecahan serta atestasi tanpa persetujuan pekerja", () => {
    expect(
      responsPembeli.safeParse({
        jenis: "usul",
        sidikJari: "a".repeat(64),
        jumlahPertama: 10.5,
        indeksBaris: 0,
      }).success,
    ).toBe(false);
    expect(
      konfirmasiPenawaran.safeParse({
        idRespons: "00000000-0000-4000-8000-000000000001",
        atestasi: {
          sebagaiKepalaProduksi: true,
          persetujuanPekerja: false,
          upah: true,
          konsumsi: true,
          jumlahPekerja: 1,
        },
      }).success,
    ).toBe(false);
  });
});
