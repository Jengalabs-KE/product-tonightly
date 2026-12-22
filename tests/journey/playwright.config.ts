/**
 * The journey test (PF35, PF36). Run it with `bash journey/run.sh` from tests/, which makes the
 * empty database and the web build first. Starts its own API and web server on ports 5186 and 5188
 * and stops them at the end. Test senders only.
 * PW_CHROMIUM: path to a Chromium, when the Playwright browser for this version is not installed.
 */
import { defineConfig } from "@playwright/test";
import path from "node:path";
import { API, API_PORT, DATABASE_URL, GATEWAY_SECRET, JOURNEY_DIR, ROOT, SMS_FILE, WEB, WEB_PORT } from "./support/env";

const exe = process.env.PW_CHROMIUM;
/** A model, search or speech key in the caller's shell must not reach the journey's API: blank is unset. */
const noTilly = Object.fromEntries(Object.keys(process.env).filter((k) => k.startsWith("TILLY_")).map((k) => [k, ""]));

export default defineConfig({
  testDir: ".",
  testMatch: "*.journey.ts",
  fullyParallel: true,
  workers: 4,
  retries: 0,
  forbidOnly: true,
  timeout: 360_000,
  expect: { timeout: 30_000 },
  reporter: [["list"]],
  outputDir: path.join(JOURNEY_DIR, ".out", "results"),
  use: { trace: "off", actionTimeout: 40_000, navigationTimeout: 60_000, launchOptions: exe ? { executablePath: exe } : {} },
  webServer: [
    {
      name: "api",
      command: "node_modules/.bin/tsx ../../tests/journey/server/api.ts",
      timeout: 120_000,
      cwd: path.join(ROOT, "apps/api"),
      url: `${API}/health`,
      reuseExistingServer: false,
      env: {
        ...noTilly,
        TONIGHTLY_ENV: "local",
        API_PORT: String(API_PORT),
        DATABASE_URL,
        GUEST_GATEWAY_SECRET: GATEWAY_SECRET,
        JOURNEY_SMS_FILE: SMS_FILE,
        JOURNEY_PID_FILE: path.join(JOURNEY_DIR, ".out", "api.pid"),
      },
    },
    {
      name: "web",
      command: `echo $$ > "${path.join(JOURNEY_DIR, ".out", "web.pid")}" && exec node_modules/.bin/next start -p ${WEB_PORT} -H 127.0.0.1`,
      timeout: 120_000,
      cwd: path.join(ROOT, "apps/web"),
      url: WEB,
      reuseExistingServer: false,
      env: {
        NEXT_PUBLIC_API_URL: API,
        NEXT_PUBLIC_SITE_URL: WEB,
        NEXT_TELEMETRY_DISABLED: "1",
        GUEST_GATEWAY_SECRET: GATEWAY_SECRET,
      },
    },
  ],
});
