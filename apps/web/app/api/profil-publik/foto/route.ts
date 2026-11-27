import type { NextRequest } from "next/server";
import { wajibAkun, workspaceAkun } from "@/server/akun/sesi";
import { db } from "@/server/db";
import { bacaBerkas, hapusFoto, simpanFoto } from "@/server/data/foto";
import { Galat } from "@/server/konfirmasi/workspace";
import { jalankan } from "@/server/pembeli/http";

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
