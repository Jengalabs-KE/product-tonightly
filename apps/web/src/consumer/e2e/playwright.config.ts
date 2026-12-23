// Playwright flows for the consumer web (B18): F-2 Home and Ask, F-3 Place page, F-4 Group plan,
// plus page weight. Runs against the web app on 5180 and an API on its own test database.
//
//   pnpm --filter @tonightly/web e2e:db     # build tonightly_web_test (once, about 15 s)
//   pnpm --filter @tonightly/web e2e        # starts the API (5187), its worker and a production build of the web app (5180) unless running
//   E2E_PROD=1 pnpm --filter @tonightly/web e2e    # also measures page weight
//
// The API's mock SMS provider writes sign-in codes to its log (local only); the tests read them
// from E2E_API_LOG. Every phone number is in the reserved fake range (+254 000 ...).
import { defineConfig, devices } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

const WEB = process.env.TONIGHTLY_WEB_URL ?? "http://127.0.0.1:5180";
const API = process.env.E2E_API_URL ?? "http://127.0.0.1:5187";
const DB = process.env.WEB_TEST_DB ?? "tonightly_web_test";
export const API_LOG = process.env.E2E_API_LOG ?? join(tmpdir(), "tonightly-web-e2e-api.log");
const apiPort = new URL(API).port;
const dbUrl = `postgresql://postgres:postgres@127.0.0.1:54422/${DB}`;
const apiDir = join(import.meta.dirname, "../../../../api");
const webDir = join(import.meta.dirname, "../../..");

export default defineConfig({
  testDir: "./specs",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: WEB, trace: "off", screenshot: "only-on-failure", locale: "en-KE", timezoneId: "Africa/Nairobi" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /weight/ },
    // A low-end Android phone: small screen, touch, and a slow CPU and network (set in the specs).
    { name: "low-end-android", use: { ...devices["Galaxy S5"], colorScheme: "dark" }, testMatch: /f0[23]|lowend/ },
    { name: "weight", use: { ...devices["Desktop Chrome"] }, testMatch: /weight/ },
  ],
  webServer: [
    {
      command: `sh -c 'TONIGHTLY_ENV=local API_PORT=${apiPort} API_HOST=127.0.0.1 DATABASE_URL=${dbUrl} node_modules/.bin/tsx src/server.ts > ${API_LOG} 2>&1'`,
      cwd: apiDir,
      url: `${API}/health`,
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: `sh -c 'TONIGHTLY_ENV=local DATABASE_URL=${dbUrl} WORKER_ID=web-e2e node_modules/.bin/tsx src/worker.ts > ${API_LOG}.worker 2>&1'`,
      cwd: apiDir,
      // The worker has no port; the API's health shows it. Reused when the API is.
      url: `${API}/health`,
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      // A production build, as phones get it: the slowed-down phone never goes quiet on the dev server's
      // unbuilt scripts, and page weight is only true of a build.
      command: `export NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_TONIGHTLY_API_URL=${API} && node scripts/copy-maplibre-worker.mjs && node_modules/.bin/next build && exec node_modules/.bin/next start --port ${new URL(WEB).port || 5180} --hostname 127.0.0.1`,
      cwd: webDir,
      url: WEB,
      reuseExistingServer: true,
      timeout: 300_000,
    },
  ],
});
