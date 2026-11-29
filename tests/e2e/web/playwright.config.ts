import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright flows for the web surfaces: consumer web app, web guest pages,
 * the light venue page and the admin console. Every flow is pending until
 * its screens exist (see `../flows.ts`).
 *
 * Local runs point at preview servers on ports 5180 to 5189 (repo rule).
 * Staging runs set the URLs from the environment.
 */
const WEB = process.env.TONIGHTLY_WEB_URL ?? "http://localhost:5180";
const ADMIN = process.env.TONIGHTLY_ADMIN_URL ?? "http://localhost:5181";

export default defineConfig({
  testDir: "./specs",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    trace: "off",
    screenshot: "only-on-failure",
    colorScheme: "dark",
    locale: "en-KE",
    timezoneId: "Africa/Nairobi",
  },
  projects: [
    { name: "web", testDir: "./specs/web", use: { ...devices["Desktop Chrome"], baseURL: WEB } },
    // The guest vote page must work on a low-end phone on a slow network; see support/test.ts (slowNetwork).
    { name: "guest", testDir: "./specs/guest", use: { ...devices["Pixel 5"], baseURL: WEB } },
    { name: "venue", testDir: "./specs/venue", use: { ...devices["Desktop Chrome"], baseURL: WEB } },
    { name: "admin", testDir: "./specs/admin", use: { ...devices["Desktop Chrome"], baseURL: ADMIN } },
  ],
});
