import { defineConfig, devices } from "@playwright/test";

/**
 * The collections publish flow in Chromium, against the console on port 5186 and the shared local
 * database (the console's own config only reads ./specs, which is not this part's folder):
 *
 *   pnpm --filter @tonightly/admin exec playwright test -c e2e/collections.config.ts
 *
 * Needs the same local stack as `pnpm e2e` (Supabase on 127.0.0.1:54421/54422, the mail inbox on
 * 54424, the console running with `pnpm dev`). One worker: the flow changes shared rows in order.
 */
export default defineConfig({
  testDir: ".",
  testMatch: "collections-*.spec.ts",
  globalSetup: "./collections-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.TONIGHTLY_ADMIN_URL ?? "http://127.0.0.1:5186",
    trace: "off",
    screenshot: "only-on-failure",
    colorScheme: "dark",
    locale: "en-KE",
    timezoneId: "Africa/Nairobi",
  },
  outputDir: "../test-results",
  projects: [{ name: "admin", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
