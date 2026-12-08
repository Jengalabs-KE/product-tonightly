import { defineConfig, devices } from "@playwright/test";

/**
 * The claims flow (b44v claims), on its own so the shared config is untouched. Same setup as
 * playwright.config.ts: preview on port 5186, the shared local database, the seeded staff.
 *   pnpm --filter @tonightly/admin exec playwright test -c e2e/claims.config.ts
 */
export default defineConfig({
  testDir: ".",
  testMatch: /claims\.spec\.ts$/,
  globalSetup: "./global-setup.ts",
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
