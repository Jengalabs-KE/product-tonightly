import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * The weather job's own unit run. No database: no `globalSetup`, no `TEST_DATABASE_URL`. Fetch, the
 * clock and the store are fakes inside the tests.
 * From apps/api: `pnpm exec vitest run --config src/worker/test/vitest.config.ts`.
 */
const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: resolve(here, "../../.."),
  test: {
    include: ["src/worker/test/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
  },
});
