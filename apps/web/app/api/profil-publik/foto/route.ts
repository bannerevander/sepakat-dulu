import type { NextRequest } from "next/server";
import { wajibAkun, workspaceAkun } from "@/server/akun/sesi";
import { db } from "@/server/db";
import { bacaBerkas, hapusFoto, simpanFoto } from "@/server/data/foto";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan } from "@/server/pembeli/http";

// QA-13: pemilik tetap bisa melihat fotonya sendiri walau profil belum ditampilkan.
export function GET(req: NextRequest) {
  return jalankan(req, async () => {
    const akun = wajibAkun(req);
    const [f] = await db()<{ data: Buffer; mime: string }[]>`
      select f.data, f.mime from public.foto_usaha f join public.workspaces w on w.id = f.workspace_id where w.akun_id = ${akun}`;
    if (!f) throw new Galat("BUKTI_TIDAK_DITEMUKAN", 404);
    return new Response(new Uint8Array(f.data), {
      headers: { "Content-Type": f.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
    });
  });
}

// Foto usaha untuk Cari bengkel (D-20): badan permintaan = berkas WebP/JPEG mentah (sudah diperkecil di browser).
export function PUT(req: NextRequest) {
  return jalankan(req, async () => {
    const akun = wajibAkun(req);
    // Akun tanpa workspace (pembeli) ditolak sebelum berkas dibaca (R05-09).
    if (!(await db().begin((tx) => workspaceAkun(tx, akun)))) throw new Galat("KHUSUS_UMKM", 403);
    const data = await bacaBerkas(req);
    return db().begin(async (tx) => {
      const w = await workspaceAkun(tx, akun, true);
      if (!w) throw new Galat("KHUSUS_UMKM", 403);
      return simpanFoto(tx, w.id, data);
    });
  });
}

export function DELETE(req: NextRequest) {
  return jalankan(req, async () => {
    const akun = wajibAkun(req);
    return db().begin(async (tx) => {
      const w = await workspaceAkun(tx, akun, true);
      if (!w) throw new Galat("KHUSUS_UMKM", 403);
      return hapusFoto(tx, w.id);
    });
  });
}
