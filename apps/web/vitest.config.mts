import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Alias "@/" sama dengan tsconfig.json supaya tes bisa mengimpor kode aplikasi apa adanya.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
});
