// Pembersih metadata foto usaha (temuan Neon R03-14): foto publik tidak boleh membawa koordinat GPS / EXIF,
// termasuk unggahan yang melewati kompresi kanvas di browser. Struktur berkas juga diperiksa; berkas rusak → null.
// Murni (tanpa I/O) agar bisa diuji langsung.

const gabung = (bagian: Uint8Array[]) => {
  const hasil = new Uint8Array(bagian.reduce((n, b) => n + b.length, 0));
  let i = 0;
  for (const b of bagian) {
    hasil.set(b, i);
    i += b.length;
  }
  return hasil;
};

// JPEG: buang APP1 (EXIF/XMP), APP13 (IPTC/Photoshop), dan komentar; sisanya disalin apa adanya.
function bersihJpeg(b: Uint8Array): Uint8Array | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const keluar: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    if (m === 0xda) {
      // Awal data gambar: salin sampai akhir; berkas sah diakhiri EOI (FF D9).
      if (b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9) return null;
      keluar.push(b.subarray(i));
      return gabung(keluar);
    }
    if (m === 0xd9) return null;
    const panjang = (b[i + 2] << 8) | b[i + 3];
    if (panjang < 2 || i + 2 + panjang > b.length) return null;
    if (m !== 0xe1 && m !== 0xed && m !== 0xfe) keluar.push(b.subarray(i, i + 2 + panjang));
    i += 2 + panjang;
  }
  return null;
}

const teks = (b: Uint8Array, a: number) => String.fromCharCode(b[a], b[a + 1], b[a + 2], b[a + 3]);
const u32 = (b: Uint8Array, a: number) => (b[a] | (b[a + 1] << 8) | (b[a + 2] << 16) | (b[a + 3] << 24)) >>> 0;

// WebP: buang chunk EXIF dan "XMP ", matikan flag-nya di VP8X, lalu hitung ulang ukuran RIFF.
function bersihWebp(b: Uint8Array): Uint8Array | null {
  if (b.length < 20 || teks(b, 0) !== "RIFF" || teks(b, 8) !== "WEBP" || u32(b, 4) + 8 > b.length) return null;
  const akhir = u32(b, 4) + 8;
  const chunk: Uint8Array[] = [];
  let adaGambar = false;
  let i = 12;
  while (i < akhir) {
    if (i + 8 > akhir) return null;
    const jenis = teks(b, i);
    const ukuran = u32(b, i + 4);
    const ujung = i + 8 + ukuran + (ukuran % 2);
    if (ujung > akhir) return null;
    if (jenis === "VP8 " || jenis === "VP8L" || jenis === "ANMF") adaGambar = true;
    if (jenis !== "EXIF" && jenis !== "XMP ") {
      const salin = b.slice(i, ujung);
      if (jenis === "VP8X" && ukuran >= 1) salin[8] &= ~0x0c; // bit EXIF (0x08) dan XMP (0x04)
      chunk.push(salin);
    }
    i = ujung;
  }
  if (!adaGambar) return null;
  const isi = gabung(chunk);
  const kepala = new Uint8Array(12);
  kepala.set(b.subarray(0, 12));
  const ukuranRiff = isi.length + 4;
  kepala.set([ukuranRiff & 0xff, (ukuranRiff >> 8) & 0xff, (ukuranRiff >> 16) & 0xff, (ukuranRiff >>> 24) & 0xff], 4);
  return gabung([kepala, isi]);
}

export function bersihkanMetadata(b: Uint8Array): { mime: "image/webp" | "image/jpeg"; data: Uint8Array } | null {
  if (b.length > 12 && teks(b, 0) === "RIFF" && teks(b, 8) === "WEBP") {
    const data = bersihWebp(b);
    return data && { mime: "image/webp", data };
  }
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    const data = bersihJpeg(b);
    return data && { mime: "image/jpeg", data };
  }
  return null;
}
