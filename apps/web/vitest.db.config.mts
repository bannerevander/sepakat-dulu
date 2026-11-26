import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const require = createRequire(import.meta.url);

export default defineConfig({
  root: fileURLToPath(new URL("../..", import.meta.url)),
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      postgres: require.resolve("postgres"),
      "next/server": require.resolve("next/server"),
      "next/headers": require.resolve("next/headers"),
    },
  },
  test: {
    include: ["db/tes/**/*.test.ts"],
    globalSetup: ["db/tes/persiapan.ts"],
    fileParallelism: false,
  },
});
