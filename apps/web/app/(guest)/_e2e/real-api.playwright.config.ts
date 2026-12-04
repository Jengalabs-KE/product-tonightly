import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The guest plan page against the REAL API and a real database (no mock), at 390 and 1440 wide.
 * How to run it: the top of `guest-real.e2e.ts`.
 *
 * This config starts the API (GUEST_REAL_API_PORT, default 5183) and the built web app
 * (GUEST_REAL_WEB_PORT, default 5184) and stops both when the run ends. It never reuses a server
 * that is already on those ports, so the page can never be answered by a mock by mistake.
 */
export const API_PORT = Number(process.env.GUEST_REAL_API_PORT ?? 5183);
export const WEB_PORT = Number(process.env.GUEST_REAL_WEB_PORT ?? 5184);
export const DB_URL = process.env.GUEST_REAL_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54422/tonightly_guest_e2e";
export const API = `http://127.0.0.1:${API_PORT}`;
const WEB = `http://127.0.0.1:${WEB_PORT}`;
const webDir = fileURLToPath(new URL("../../..", import.meta.url));
export const apiDir = fileURLToPath(new URL("../../../../api", import.meta.url));
const exe = process.env.PW_CHROMIUM;
const launchOptions = exe ? { executablePath: exe } : {};

export default defineConfig({
  testDir: ".",
  outputDir: join(tmpdir(), "pguest-real-e2e-results"),
  testMatch: /.*\.e2e\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: { baseURL: WEB, trace: "off", reducedMotion: "reduce", launchOptions, locale: "en-KE", timezoneId: "Africa/Nairobi" },
  projects: [
    { name: "phone-390", use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
    { name: "desktop-1440", use: { viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: [
    {
      command: "./node_modules/.bin/tsx src/server.ts",
      cwd: apiDir,
      url: `${API}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { TONIGHTLY_ENV: "local", API_HOST: "127.0.0.1", API_PORT: String(API_PORT), DATABASE_URL: DB_URL },
    },
    {
      command: `./node_modules/.bin/next start --port ${WEB_PORT} --hostname 127.0.0.1`,
      cwd: webDir,
      url: `${WEB}/robots.txt`,
      reuseExistingServer: false,
      timeout: 60_000,
      // The mock is switched off in so many words; the page's server calls the API above.
      env: { TONIGHTLY_ENV: "local", GUEST_PLAN_MOCK: "0", API_URL: API, NEXT_TELEMETRY_DISABLED: "1" },
    },
  ],
});
