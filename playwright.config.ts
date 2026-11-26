import { defineConfig } from "@playwright/test";

// Lokal memakai Edge yang sudah terpasang; CI memakai Chromium dari Playwright.
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100",
    channel: process.env.CI ? undefined : "msedge",
    viewport: { width: 390, height: 844 },
  },
  projects: [
    { name: "hp", use: {} },
    { name: "hp-kurangi-gerak", use: { contextOptions: { reducedMotion: "reduce" } } },
  ],
});
