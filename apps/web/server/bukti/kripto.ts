import "server-only";
import { hkdfSync, randomBytes, webcrypto } from "node:crypto";
import { kanonikalisasiJson } from "@sepakat/engine";

const { subtle } = webcrypto;
const kurva = { name: "ECDSA", namedCurve: "P-256" };
const algoritma = { name: "ECDSA", hash: "SHA-256" };
const isi = (nilai: unknown) => Buffer.from(kanonikalisasiJson(nilai), "utf8");

async function pembungkus(ws: string) {
  // shortcut: ganti sumber HKDF dengan BUKTI_SECRET khusus setelah lomba.
  const rahasia = process.env.BUKTI_SECRET || process.env.RATE_LIMIT_SECRET;
  if (!rahasia || Buffer.byteLength(rahasia) < 32) throw new Error("Kunci bukti belum tersedia");
  const raw = hkdfSync("sha256", rahasia, ws, "sepakat-dulu/bukti/kunci-workspace/v1", 32);
  return subtle.importKey("raw", raw, "AES-GCM", false, ["wrapKey", "unwrapKey"]);
}

function parameter(ws: string, kid: string, iv: Buffer<ArrayBuffer>) {
  return { name: "AES-GCM", iv, additionalData: Buffer.from(ws + "/" + kid), tagLength: 128 };
}

export async function buatKunci(ws: string, kid: string) {
  const pasangan = await subtle.generateKey(kurva, true, ["sign", "verify"]);
  const iv = randomBytes(12);
  const ciphertext = await subtle.wrapKey("pkcs8", pasangan.privateKey, await pembungkus(ws), parameter(ws, kid, iv));
  return {
    publik: await subtle.exportKey("jwk", pasangan.publicKey),
    terenkripsi: Buffer.concat([iv, Buffer.from(ciphertext)]).toString("base64url"),
  };
}

export async function tandaTangani(ws: string, kid: string, terenkripsi: string, kuitansi: unknown) {
  const data = Buffer.from(terenkripsi, "base64url");
  // 12 byte IV + 16 byte tag GCM minimal; tolak bentuk non-kanonik.
  if (data.length < 28 || data.toString("base64url") !== terenkripsi) throw new Error("Kunci terenkripsi tidak valid");
  const kunci = await subtle.unwrapKey("pkcs8", data.subarray(12), await pembungkus(ws),
    parameter(ws, kid, data.subarray(0, 12)), kurva, false, ["sign"]);
  return Buffer.from(await subtle.sign(algoritma, kunci, isi(kuitansi))).toString("base64url");
}

export async function tandaSah(publik: JsonWebKey, tanda: string, kuitansi: unknown) {
  try {
    const kunci = await subtle.importKey("jwk", publik, kurva, false, ["verify"]);
    const bytes = Buffer.from(tanda, "base64url");
    return bytes.toString("base64url") === tanda && await subtle.verify(algoritma, kunci, bytes, isi(kuitansi));
  } catch {
    return false;
  }
}
