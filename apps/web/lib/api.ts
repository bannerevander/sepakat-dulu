"use client";

// Pemanggil API pemasok: memetakan galat ke kode; tanpa akun (D-16, D-18) pengguna diarahkan ke halaman Masuk.
export class GalatApi extends Error {
  constructor(readonly kode: string, readonly isi: Record<string, unknown> = {}) {
    super(kode);
  }
}

export async function apiPemasok<T>(url: string, init: RequestInit & { kunci?: string; json?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  if (init.kunci) headers["Idempotency-Key"] = init.kunci;
  const r = await fetch(url, { ...init, headers, cache: "no-store", body: init.json === undefined ? init.body : JSON.stringify(init.json) });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok || j.ok === false) {
    const kode = String(j.kode ?? "LAYANAN_TIDAK_TERSEDIA");
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (kode === "MASUK_DIPERLUKAN") window.location.assign("/masuk?ke=" + encodeURIComponent(window.location.pathname + window.location.search));
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (kode === "KHUSUS_UMKM") window.location.assign("/pembeli");
    throw new GalatApi(kode, j);
  }
  return (j.ok === true ? j.hasil : j) as T;
}
