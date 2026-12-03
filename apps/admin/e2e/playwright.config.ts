import { defineConfig, devices } from "@playwright/test";

/**
 * Browser flows for the admin console (F-11 and the 60-items-an-hour check), against the preview
 * on port 5186 and the shared local database with the demo rows from `pnpm seed`.
 * One worker: the flows change shared rows in order.
 */
export default defineConfig({
  testDir: "./specs",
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
    // Optional: a browser that is already installed (cloud sessions), else Playwright's own.
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  outputDir: "../test-results",
  projects: [{ name: "admin", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
