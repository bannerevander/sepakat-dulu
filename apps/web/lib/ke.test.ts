import { describe, expect, it } from "vitest";
import { tujuanAman } from "./ke";

const O = "https://sepakat-dulu.vercel.app";

describe("tujuanAman (?ke= setelah masuk)", () => {
  it("menerima jalur internal biasa beserta kueri dan hash", () => {
    expect(tujuanAman("/b/abc?x=1#y", O)).toBe("/b/abc?x=1#y");
    expect(tujuanAman("/saya", O)).toBe("/saya");
  });
  it.each(["//evil.com", "/.//evil.com", "/a/..//evil.com", "/./\\evil.com", "/\t/evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", "//[", ""])(
    "menolak %j", (ke) => expect(tujuanAman(ke, O)).toBeNull(),
  );
});
