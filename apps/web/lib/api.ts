"use client";

// Pemanggil API pemasok: memastikan sesi demo per pengunjung ada (FR-DEMO-03), lalu memetakan galat ke kode.
export class GalatApi extends Error {
  constructor(readonly kode: string, readonly isi: Record<string, unknown> = {}) {
    super(kode);
  }
}

let mulai: Promise<unknown> | null = null;
export const mulaiDemo = () => (mulai ??= fetch("/api/demo/mulai", { method: "POST" }).finally(() => (mulai = null)));

async function panggil<T>(url: string, init: RequestInit & { kunci?: string; json?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  if (init.kunci) headers["Idempotency-Key"] = init.kunci;
  const r = await fetch(url, { ...init, headers, cache: "no-store", body: init.json === undefined ? init.body : JSON.stringify(init.json) });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok || j.ok === false) throw new GalatApi(String(j.kode ?? "LAYANAN_TIDAK_TERSEDIA"), j);
  return (j.ok === true ? j.hasil : j) as T;
}

export async function apiPemasok<T>(url: string, init: RequestInit & { kunci?: string; json?: unknown } = {}): Promise<T> {
  try {
    return await panggil<T>(url, init);
  } catch (e) {
    if (!(e instanceof GalatApi) || e.kode !== "SESI_DEMO_DIPERLUKAN") throw e;
    await mulaiDemo();
    return panggil<T>(url, init);
  }
}
