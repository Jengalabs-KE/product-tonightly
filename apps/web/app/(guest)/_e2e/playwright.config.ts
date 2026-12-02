import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Browser checks for the guest plan page v2, at 390 (phone) and 1440 (desktop), against the local
 * mock of the guest-token routes. Build first (`pnpm build` in apps/web), then, from apps/web:
 *   npx playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off
 * The servers start on ports 5186 (mock), 5187 (fake API) and 5188 (staging mode, mock off), all in the
 * repo's 5180 to 5189, and are stopped when the run ends.
 * PW_CHROMIUM: path to a Chromium, when the Playwright browser for this version is not installed.
 */
const PORT = Number(process.env.GUEST_E2E_PORT ?? 5186);
const WEB = `http://127.0.0.1:${PORT}`;
const FAKE_API_PORT = Number(process.env.GUEST_E2E_API_PORT ?? 5187);
const REAL_PORT = Number(process.env.GUEST_E2E_REAL_PORT ?? 5188);
const WEB_DIR = fileURLToPath(new URL("../../..", import.meta.url));
const exe = process.env.PW_CHROMIUM;
const launchOptions = exe ? { executablePath: exe } : {};

export default defineConfig({
  testDir: ".",
  outputDir: join(tmpdir(), "pguest-e2e-results"),
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: WEB, trace: "off", reducedMotion: "reduce", launchOptions, locale: "en-KE", timezoneId: "Africa/Nairobi" },
  projects: [
    { name: "phone-390", use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
    { name: "desktop-1440", use: { viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: [
    {
      // The local mock (made-up plans): the page and its states.
      command: `./node_modules/.bin/next start --port ${PORT} --hostname 127.0.0.1`,
      cwd: WEB_DIR,
      url: `${WEB}/p/FRIDINNER`,
      reuseExistingServer: true,
      timeout: 60_000,
      env: { TONIGHTLY_ENV: "local", GUEST_PLAN_MOCK: "1", NEXT_TELEMETRY_DISABLED: "1" },
    },
    {
      // A stand-in for the API's real guest routes, with the call log (guest-real.spec.ts).
      command: `node "app/(guest)/_e2e/fake-api.mjs" ${FAKE_API_PORT}`,
      cwd: WEB_DIR,
      url: `http://127.0.0.1:${FAKE_API_PORT}/__ping`,
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      // The same build in staging mode: the mock is off (even with the flag set), the page calls the API.
      command: `./node_modules/.bin/next start --port ${REAL_PORT} --hostname 127.0.0.1`,
      cwd: WEB_DIR,
      url: `http://127.0.0.1:${REAL_PORT}/p/REALOFF001`,
      reuseExistingServer: true,
      timeout: 60_000,
      env: {
        TONIGHTLY_ENV: "staging", GUEST_PLAN_MOCK: "1", API_URL: `http://127.0.0.1:${FAKE_API_PORT}`, NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});
