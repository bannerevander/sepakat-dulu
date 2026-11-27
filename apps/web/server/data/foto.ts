import "server-only";
import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { Galat, type Tx } from "@/server/konfirmasi/workspace";

export const MAKS_FOTO = 300_000;

// Jenis ditentukan dari isi berkas, bukan header yang dikirim browser.
export function jenisFoto(b: Uint8Array): "image/webp" | "image/jpeg" | null {
  const teks = (a: number, z: number) => String.fromCharCode(...b.subarray(a, z));
  if (b.length > 12 && teks(0, 4) === "RIFF" && teks(8, 12) === "WEBP") return "image/webp";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  return null;
}

export async function bacaBerkas(req: NextRequest): Promise<Uint8Array> {
  if (Number(req.headers.get("content-length") ?? 0) > MAKS_FOTO) throw new Galat("INPUT_TIDAK_VALID", 413);
  const reader = req.body?.getReader();
  if (!reader) throw new Galat("INPUT_TIDAK_VALID", 422);
  const potongan: Uint8Array[] = [];
  let ukuran = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    ukuran += value.byteLength;
    if (ukuran > MAKS_FOTO) {
      await reader.cancel();
      throw new Galat("INPUT_TIDAK_VALID", 413);
    }
    potongan.push(value);
  }
  return Buffer.concat(potongan);
}

export async function simpanFoto(tx: Tx, workspace: string, data: Uint8Array) {
  const mime = jenisFoto(data);
  if (!mime) throw new Galat("INPUT_TIDAK_VALID", 415);
  const [f] = await tx<{ versi: number }[]>`
    insert into public.foto_usaha (workspace_id, mime, data) values (${workspace}, ${mime}, ${Buffer.from(data)})
    on conflict (workspace_id) do update set mime = excluded.mime, data = excluded.data,
      versi = public.foto_usaha.versi + 1, diubah_pada = now()
    returning versi`;
  return { versi: f.versi };
}

export async function hapusFoto(tx: Tx, workspace: string) {
  await tx`delete from public.foto_usaha where workspace_id = ${workspace}`;
  return { versi: null };
}

// Publik: hanya foto bengkel yang profilnya sedang tampil.
export async function fotoPublik(slug: string) {
  const [f] = await db()<{ mime: string; data: Buffer; versi: number }[]>`
    select f.mime, f.data, f.versi from public.foto_usaha f
    join public.profil_publik p on p.workspace_id = f.workspace_id
    join public.workspaces w on w.id = f.workspace_id
    where p.slug = ${slug} and p.tampil and w.sesi_demo_id is null`;
  return f ?? null;
}
