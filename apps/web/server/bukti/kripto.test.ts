import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { kanonikalisasiJson } from "@sepakat/engine";
import { buatKunci, tandaSah, tandaTangani } from "./kripto";

vi.mock("server-only", () => ({}));

describe("tanda tangan Bukti Sepakat (ECDSA P-256 atas JCS)", () => {
  beforeAll(() => vi.stubEnv("RATE_LIMIT_SECRET", "x".repeat(48)));
  const ws = randomUUID();
  const kid = randomUUID();
  const kuitansi = { versiSkema: "sepakat-dulu/bukti/1", tenggat: [{ tanggal: "2026-12-03", batas: "setelah_produksi", jumlah: 360 }], biaya: [] };

  it("sah untuk isi yang sama walau urutan kunci berbeda; gagal bila satu angka diubah", async () => {
    const { publik, terenkripsi } = await buatKunci(ws, kid);
    expect(JSON.stringify(publik)).not.toContain('"d"'); // kunci privat tidak ikut tersimpan publik
    const tanda = await tandaTangani(ws, kid, terenkripsi, kuitansi);
    const diacak = { biaya: [], tenggat: [{ jumlah: 360, batas: "setelah_produksi", tanggal: "2026-12-03" }], versiSkema: "sepakat-dulu/bukti/1" };
    expect(kanonikalisasiJson(diacak)).toBe(kanonikalisasiJson(kuitansi));
    expect(await tandaSah(publik, tanda, diacak)).toBe(true);
    const diubah = { ...kuitansi, tenggat: [{ ...kuitansi.tenggat[0], jumlah: 370 }] };
    expect(await tandaSah(publik, tanda, diubah)).toBe(false);
    // Ubah satu karakter di tengah (selalu berbeda); mengganti 2 karakter terakhir dengan "AA" kadang tidak mengubah apa pun.
    const rusak = tanda.slice(0, 10) + (tanda[10] === "A" ? "B" : "A") + tanda.slice(11);
    expect(await tandaSah(publik, rusak, kuitansi)).toBe(false);
  });

  it("kunci privat terenkripsi terikat ke workspace dan kid (AAD)", async () => {
    const { terenkripsi } = await buatKunci(ws, kid);
    await expect(tandaTangani(randomUUID(), kid, terenkripsi, kuitansi)).rejects.toThrow();
    await expect(tandaTangani(ws, randomUUID(), terenkripsi, kuitansi)).rejects.toThrow();
  });
});
