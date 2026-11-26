import { describe, expect, it } from "vitest";
import { cariJalanAman } from "@sepakat/engine";
import { inputKDemo } from "./mesin";
import { formatTanggal } from "../format";

// Data halaman Catat pesanan harus memberi angka AT-01/AT-02 yang sama dengan mesin (H-13).
describe("data K-DEMO di web", () => {
  it("AT-01 rawan 400/360, lalu 3 cara aman L1 → L2 → L4", () => {
    const r = cariJalanAman(inputKDemo());
    expect(r.statusAsli).toBe("rapuh");
    const kamis = r.hasilAsli.kartuBukti!.baris[0];
    expect([kamis.siapNominal, kamis.siapTerburuk]).toEqual([400, 360]);
    expect(r.opsi.map((o) => o.tuas[0].kode)).toEqual(["L1", "L2", "L4"]);
    expect(r.opsi[0].tenggat.map((x) => x.jumlah)).toEqual([360, 140]);
    expect(r.opsi[2].biaya).toBe(150_000);
  });
  it("tanggal lokal tidak bergeser oleh zona waktu perangkat", () => {
    expect(formatTanggal("2026-12-03")).toBe("Kamis, 3 Des");
  });
});
