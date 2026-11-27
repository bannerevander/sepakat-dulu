import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Mesin diimpor sebagai sumber TypeScript dari workspace (H-07).
  transpilePackages: ["@sepakat/engine"],
  cacheComponents: true,
  // NFR-S-05 (temuan Neon R03-06): cegah clickjacking pada tombol setuju/kunci, dan MIME sniffing.
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
