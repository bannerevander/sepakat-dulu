import type { NextRequest } from "next/server";
import { slugPublik } from "@/server/cari/validasi";
import { fotoPublik } from "@/server/data/foto";

// Foto publik bengkel; URL memuat ?v=versi sehingga aman di-cache lama.
export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const slug = slugPublik.safeParse((await ctx.params).slug);
  const f = slug.success ? await fotoPublik(slug.data) : null;
  if (!f) return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.mime,
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
