import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Browser checks for the guest plan page v2, at 390 (phone) and 1440 (desktop), against the local
 * mock of the guest-token routes. Build first (`pnpm build` in apps/web), then, from apps/web:
 *   npx playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off
 * The server starts on port 5186 (the repo's 5180 to 5189) and is stopped when the run ends.
 * PW_CHROMIUM: path to a Chromium, when the Playwright browser for this version is not installed.
 */
const PORT = Number(process.env.GUEST_E2E_PORT ?? 5186);
const WEB = `http://127.0.0.1:${PORT}`;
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
  webServer: {
    command: `./node_modules/.bin/next start --port ${PORT} --hostname 127.0.0.1`,
    cwd: fileURLToPath(new URL("../../..", import.meta.url)),
    url: `${WEB}/p/FRIDINNER`,
    reuseExistingServer: true,
    timeout: 60_000,
    env: { TONIGHTLY_ENV: "local", GUEST_PLAN_MOCK: "1", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
