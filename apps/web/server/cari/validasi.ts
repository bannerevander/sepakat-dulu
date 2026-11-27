import "server-only";
import { types } from "node:util";
import { z } from "zod";
import { HARI_PILIHAN, KOTA, PRODUK, type Produk } from "@/lib/cari/umum";

const kebutuhan = z.strictObject({
  produk: z.enum(PRODUK),
  jumlah: z.number().int().min(1).max(20_000),
  kota: z.enum(["", ...KOTA]).default(""),
  hari: z.number().int().min(HARI_PILIHAN[0]).max(HARI_PILIHAN.at(-1)!),
});

const permintaan = kebutuhan.extend({
  label: z.string().max(60).pipe(z.string().trim().min(1)),
  kontak: z.string().max(32).transform((s) => s.replace(/[ -]/g, ""))
    .pipe(z.string().regex(/^(?:\+62|62|0)8\d{7,12}$/))
    .transform((s) => s.replace(/^(?:\+62|0)/, "62")),
  catatan: z.string().max(280).default(""),
  situs: z.string().max(280).optional(),
});

export type Kebutuhan = z.output<typeof kebutuhan>;
export type Galat = "PRODUK" | "JUMLAH" | "KOTA" | "TANGGAL";
export type GalatMinta = Galat | "LABEL" | "KONTAK" | "CATATAN";
const kode = new Map<string, GalatMinta>([
  ["produk", "PRODUK"], ["jumlah", "JUMLAH"], ["kota", "KOTA"], ["hari", "TANGGAL"],
  ["label", "LABEL"], ["kontak", "KONTAK"], ["catatan", "CATATAN"],
]);

// Hanya baca properti data milik objek. Aksesori, proxy, dan properti turunan
// tidak perlu dievaluasi untuk memvalidasi isian formulir yang seluruhnya skalar.
function isian(x: unknown, bidang: Record<string, unknown>): Record<string, unknown> | null {
  if (!x || typeof x !== "object" || types.isProxy(x)) return null;
  const proto = Object.getPrototypeOf(x);
  if (proto !== null && proto !== Object.prototype) return null;
  const hasil: Record<string, unknown> = Object.create(null);
  for (const k of Reflect.ownKeys(x)) {
    if (typeof k !== "string" || !Object.hasOwn(bidang, k)) return null;
    const d = Object.getOwnPropertyDescriptor(x, k)!;
    if (!("value" in d)) return null;
    hasil[k] = typeof d.value === "object" || typeof d.value === "function" ? null : d.value;
  }
  return hasil;
}

function kodeGalat(error: z.ZodError) {
  return [...new Set(error.issues.map((i) => kode.get(String(i.path[0])) ?? "PRODUK"))];
}

export function periksaKebutuhan(x: unknown): { ok: true; nilai: Kebutuhan } | { ok: false; galat: Galat[] } {
  const r = kebutuhan.safeParse(isian(x, kebutuhan.shape));
  if (!r.success) return { ok: false, galat: kodeGalat(r.error) as Galat[] };
  return { ok: true, nilai: r.data };
}

export const slugPublik = z.string().max(80).pipe(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/));

export function periksaPermintaan(x: unknown, bengkel: { produk: Produk[]; minimum: number } | null) {
  const data = isian(x, permintaan.shape);
  if (typeof data?.situs === "string" && data.situs !== "") return { jenis: "jebakan" } as const;
  const r = permintaan.safeParse(data);
  const galat: GalatMinta[] = [];
  if (!bengkel || !bengkel.produk.some((p) => p === data?.produk)) galat.push("PRODUK");
  if (bengkel && typeof data?.jumlah === "number" && data.jumlah < bengkel.minimum) galat.push("JUMLAH");
  if (!r.success) galat.push(...kodeGalat(r.error));
  if (!r.success || galat.length) return { jenis: "galat", galat: [...new Set(galat)] } as const;
  return { jenis: "sah", nilai: r.data } as const;
}
