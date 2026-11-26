import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Mesin diimpor sebagai sumber TypeScript dari workspace (H-07).
  transpilePackages: ["@sepakat/engine"],
  cacheComponents: true,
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
