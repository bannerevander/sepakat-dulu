import type { NextRequest } from "next/server";
import { wajibAkun } from "@/server/akun/sesi";
import { daftarPercakapan, pihakDari } from "@/server/chat/percakapan";
import { db } from "@/server/db";
import { jalankan } from "@/server/pembeli/http";

// D-28: daftar percakapan milik akun (pembeli atau UMKM) + jumlah pesan belum dibaca.
export const GET = (req: NextRequest) => jalankan(req, async () => daftarPercakapan(db(), await pihakDari(db(), wajibAkun(req))));
