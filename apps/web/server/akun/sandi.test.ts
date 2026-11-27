import { createHmac, randomBytes, scryptSync } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { cocokSandi, hashSandi, HASH_TIRUAN } = await import("./sandi");
const rahasia = randomBytes(32).toString("hex");
vi.stubEnv("RATE_LIMIT_SECRET", rahasia);
afterAll(() => vi.unstubAllEnvs());
const { nilaiCookieAkun, bacaAkun, COOKIE_AKUN } = await import("./sesi");

const req = (nilai: string) => new NextRequest("https://localhost/", { headers: { cookie: COOKIE_AKUN + "=" + nilai } });
const ID = "11111111-1111-4111-8111-111111111111";

describe("akun", () => {
  it("hash kata sandi bergaram dan hanya cocok dengan sandi yang sama", async () => {
    const a = await hashSandi("rahasia123");
    expect(a).not.toBe(await hashSandi("rahasia123"));
    expect(await cocokSandi("rahasia123", a)).toBe(true);
    expect(await cocokSandi("rahasia124", a)).toBe(false);
    expect(await cocokSandi("apa saja", HASH_TIRUAN)).toBe(false);
  });

  it("menolak format hash rusak tanpa melempar galat", async () => {
    const sandi = "tenun-試".repeat(8);
    const hash = await hashSandi(sandi);
    const [versi, garam, nilai] = hash.split("$");
    for (const rusak of [
      hash.slice(0, -2), hash.slice(0, -1), hash + "0", hash + "$sisa",
      [versi, garam + "z", nilai].join("$"), [versi, garam, "gg".repeat(32)].join("$"),
    ]) {
      await expect(cocokSandi(sandi, rusak)).resolves.toBe(false);
    }
  });

  it("memverifikasi s1 dengan garam 16 byte, scrypt N=16384/r=8/p=1 dan keluaran 32 byte", async () => {
    const sandi = "é".repeat(127) + "織";
    const hash = await hashSandi(sandi);
    expect(hash).toMatch(/^s1\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    const [, garam, nilai] = hash.split("$");
    expect(scryptSync(sandi, Buffer.from(garam, "hex"), 32, { N: 16384, r: 8, p: 1 }).toString("hex")).toBe(nilai);
    expect(await cocokSandi(sandi, hash)).toBe(true);
    expect(await cocokSandi(sandi.slice(0, -1), hash)).toBe(false);
  });

  it("cookie akun: sah, diubah, dan kedaluwarsa", () => {
    const { nilai } = nilaiCookieAkun(ID);
    expect(COOKIE_AKUN.startsWith("__Host-")).toBe(true);
    const [id, exp, tanda] = nilai.split(".");
    const isi = [id, exp].join(".");
    const mac = (tujuan: string) => createHmac("sha256", rahasia).update(tujuan + "\0" + isi).digest("hex");
    expect(tanda).toBe(mac("akun"));
    expect(bacaAkun(req(nilai))).toBe(ID);
    for (const cookie of [
      [id, Number(exp) + 1, tanda].join("."), isi + ".", isi + "." + tanda.slice(1),
      isi + "." + tanda.toUpperCase(), nilai + ".", nilai + ".sisa",
      ...["sesi-demo", "kuota", "kotak-masuk"].map((tujuan) => isi + "." + mac(tujuan)),
    ]) {
      expect(bacaAkun(req(cookie))).toBeNull();
    }
    expect(bacaAkun(req(nilai.replace(ID, "22222222-2222-4222-8222-222222222222")))).toBeNull();
    expect(bacaAkun(req(nilaiCookieAkun(ID, Date.now() - 1).nilai))).toBeNull();
    expect(bacaAkun(req("sampah"))).toBeNull();
  });
});
