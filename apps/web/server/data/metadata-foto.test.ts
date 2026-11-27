import { describe, expect, it } from "vitest";
import { bersihkanMetadata } from "./metadata-foto";

const seg = (m: number, isi: number[]) => [0xff, m, ((isi.length + 2) >> 8) & 0xff, (isi.length + 2) & 0xff, ...isi];
const gps = [...Buffer.from("Exif\0\0GPS-LAT-3.59")];
const jpeg = (...segmen: number[][]) => new Uint8Array([0xff, 0xd8, ...segmen.flat(), 0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]);

const le = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const chunk = (jenis: string, isi: number[]) => [...Buffer.from(jenis), ...le(isi.length), ...isi, ...(isi.length % 2 ? [0] : [])];
const webp = (...c: number[][]) => {
  const isi = [...Buffer.from("WEBP"), ...c.flat()];
  return new Uint8Array([...Buffer.from("RIFF"), ...le(isi.length), ...isi]);
};

describe("bersihkanMetadata (R03-14)", () => {
  it("JPEG: membuang EXIF/GPS (APP1), IPTC (APP13), komentar; JFIF dan data gambar tetap", () => {
    const jfif = seg(0xe0, [...Buffer.from("JFIF\0"), 1, 1]);
    const hasil = bersihkanMetadata(jpeg(jfif, seg(0xe1, gps), seg(0xed, [9, 9]), seg(0xfe, [7])))!;
    expect(hasil.mime).toBe("image/jpeg");
    expect([...hasil.data]).toEqual([...jpeg(jfif)]);
    expect(Buffer.from(hasil.data).includes("GPS")).toBe(false);
  });

  it("WebP: membuang chunk EXIF dan XMP, mematikan flag VP8X, menghitung ulang ukuran RIFF", () => {
    const hasil = bersihkanMetadata(webp(chunk("VP8X", [0x0c | 0x10, 0, 0, 0, 1, 0, 0, 1, 0, 0]), chunk("VP8 ", [1, 2, 3, 4]), chunk("EXIF", gps), chunk("XMP ", [1])))!;
    expect(hasil.mime).toBe("image/webp");
    expect([...hasil.data]).toEqual([...webp(chunk("VP8X", [0x10, 0, 0, 0, 1, 0, 0, 1, 0, 0]), chunk("VP8 ", [1, 2, 3, 4]))]);
    expect(Buffer.from(hasil.data).includes("GPS")).toBe(false);
  });

  it("menolak berkas rusak minimal dan bukan gambar", () => {
    for (const rusak of [
      new Uint8Array([0xff, 0xd8, 0xff, 0x00]),
      jpeg(seg(0xe0, [1])).subarray(0, -2), // tanpa EOI
      new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff]), // panjang segmen melebihi berkas
      new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP"), 0]),
      webp(chunk("EXIF", gps)), // tanpa data gambar
      new Uint8Array(Buffer.from("<svg onload=alert(1)>")),
    ]) {
      expect(bersihkanMetadata(rusak)).toBeNull();
    }
  });
});
