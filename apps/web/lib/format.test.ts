import { describe, expect, it } from "vitest";
import { formatJumlah, formatRupiah } from "./format";

describe("format", () => {
  it("rupiah tanpa spasi dengan titik ribuan (EYD V)", () => {
    expect(formatRupiah(150000)).toBe("Rp150.000");
    expect(formatRupiah(0)).toBe("Rp0");
  });
  it("jumlah dengan satuan", () => {
    expect(formatJumlah(1250, "pcs")).toBe("1.250 pcs");
  });
});
