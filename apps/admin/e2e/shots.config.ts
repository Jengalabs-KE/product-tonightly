import { defineConfig, devices } from "@playwright/test";

/**
 * Screenshots of every screen for a look-over: `pnpm shots` (writes to SHOTS_DIR or ./shots).
 * Widths 1440 and 1280 (and 390 for the narrow check), light and dark. Project names are
 * `<width>-<theme>`, and they end up in the file names.
 */
const sizes = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];
const themes = ["light", "dark"] as const;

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
  projects: sizes.flatMap((viewport) =>
    themes.map((colorScheme) => ({
      name: `${viewport.width}-${colorScheme}`,
      use: { ...devices["Desktop Chrome"], viewport, colorScheme },
    })),
  ),
});
