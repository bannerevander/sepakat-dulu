import type { NextRequest } from "next/server";
import { slugPublik } from "@/server/cari/validasi";
import { fotoPublik } from "@/server/data/foto";

// Foto publik bengkel. Cache pendek agar foto yang dihapus/disembunyikan cepat hilang; ?v= yang tidak cocok
// dengan versi tersimpan tidak di-cache (temuan Neon R03-08).
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const slug = slugPublik.safeParse((await ctx.params).slug);
  const f = slug.success ? await fotoPublik(slug.data) : null;
  if (!f) return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
  const v = req.nextUrl.searchParams.get("v");
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.mime,
      "Cache-Control": v === String(f.versi) ? "public, max-age=300, must-revalidate" : "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
