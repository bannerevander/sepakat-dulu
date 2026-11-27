import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { cocokSandi, hashSandi, HASH_TIRUAN } = await import("./sandi");
process.env.RATE_LIMIT_SECRET = "x".repeat(32);
const { nilaiCookieAkun, bacaAkun, COOKIE_AKUN } = await import("./sesi");

const req = (nilai: string) => ({ cookies: { get: () => ({ value: nilai }) } }) as never;
const ID = "11111111-1111-4111-8111-111111111111";

describe("akun", () => {
  it("hash kata sandi bergaram dan hanya cocok dengan sandi yang sama", async () => {
    const a = await hashSandi("rahasia123");
    expect(a).not.toBe(await hashSandi("rahasia123"));
    expect(await cocokSandi("rahasia123", a)).toBe(true);
    expect(await cocokSandi("rahasia124", a)).toBe(false);
    expect(await cocokSandi("apa saja", HASH_TIRUAN)).toBe(false);
  });

  it("cookie akun: sah, diubah, dan kedaluwarsa", () => {
    const { nilai } = nilaiCookieAkun(ID);
    expect(COOKIE_AKUN.startsWith("__Host-")).toBe(true);
    expect(bacaAkun(req(nilai))).toBe(ID);
    expect(bacaAkun(req(nilai.replace(ID, "22222222-2222-4222-8222-222222222222")))).toBeNull();
    expect(bacaAkun(req(nilaiCookieAkun(ID, Date.now() - 1).nilai))).toBeNull();
    expect(bacaAkun(req("sampah"))).toBeNull();
  });
});
