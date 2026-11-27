import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const hitung = promisify(scrypt) as (sandi: string, garam: Buffer, panjang: number) => Promise<Buffer>;

export async function hashSandi(sandi: string): Promise<string> {
  const garam = randomBytes(16);
  return `s1$${garam.toString("hex")}$${(await hitung(sandi, garam, 32)).toString("hex")}`;
}

export async function cocokSandi(sandi: string, hash: string): Promise<boolean> {
  const bagian = /^s1\$([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(hash);
  if (!bagian) return false;
  const [, garam, nilai] = bagian;
  return timingSafeEqual(await hitung(sandi, Buffer.from(garam, "hex"), 32), Buffer.from(nilai, "hex"));
}

// Hash tiruan: login email tak dikenal tetap menghitung scrypt supaya waktunya tidak membocorkan email.
export const HASH_TIRUAN = `s1$${"00".repeat(16)}$${"00".repeat(32)}`;
