/**
 * The journey test (PF35, PF36). Run it with `bash journey/run.sh` from tests/, which makes the
 * empty database and the web build first. Starts its own API and web server on ports 5186 and 5188
 * and stops them at the end. Test senders only.
 */
import { defineConfig } from "@playwright/test";
import path from "node:path";
import { API, API_PORT, DATABASE_URL, GATEWAY_SECRET, JOURNEY_DIR, ROOT, SMS_FILE, WEB, WEB_PORT } from "./support/env";

export default defineConfig({
  testDir: ".",
  testMatch: "*.journey.ts",
  fullyParallel: true,
  workers: 4,
  retries: 0,
  forbidOnly: true,
  timeout: 240_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  outputDir: path.join(JOURNEY_DIR, ".out", "results"),
  use: { trace: "off", actionTimeout: 20_000, navigationTimeout: 30_000 },
  webServer: [
    {
      name: "api",
      command: "node_modules/.bin/tsx ../../tests/journey/server/api.ts",
      cwd: path.join(ROOT, "apps/api"),
      url: `${API}/health`,
      reuseExistingServer: false,
      env: {
        TONIGHTLY_ENV: "local",
        API_PORT: String(API_PORT),
        DATABASE_URL,
        GUEST_GATEWAY_SECRET: GATEWAY_SECRET,
        JOURNEY_SMS_FILE: SMS_FILE,
      },
    },
    {
      name: "web",
      command: `node_modules/.bin/next start -p ${WEB_PORT} -H 127.0.0.1`,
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
