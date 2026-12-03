import { defineConfig, devices } from "@playwright/test";

/** Screenshots of every screen for a look-over: `pnpm shots` (writes to SHOTS_DIR or ./shots). */
export default defineConfig({
  testDir: "./shots",
  workers: 1,
  timeout: 300_000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.TONIGHTLY_ADMIN_URL ?? "http://127.0.0.1:5186",
    locale: "en-KE",
    timezoneId: "Africa/Nairobi",
    // Optional: a browser that is already installed (cloud sessions), else Playwright's own.
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  outputDir: "../test-results",
  projects: [
    { name: "dark", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, colorScheme: "dark" } },
    { name: "light", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, colorScheme: "light" } },
  ],
});
