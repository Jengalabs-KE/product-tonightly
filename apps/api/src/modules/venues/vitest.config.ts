import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * B44v's tests, on their own database (tonightly_b44v, built by apps/api/scripts/test-db.sh), so they
 * never touch the shared one or the API's. From apps/api:
 *   pnpm exec vitest run --config src/modules/venues/vitest.config.ts
 * When the API's vitest include takes `src/modules/*\/test/**`, these run with `pnpm test` too.
 */
const here = dirname(fileURLToPath(import.meta.url));
const db = process.env.TEST_DB_NAME ?? "tonightly_b44v";
process.env.TEST_DB_NAME = db;

export default defineConfig({
  root: resolve(here, "../../.."),
  test: {
    include: ["src/modules/venues/test/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    globalSetup: [resolve(here, "../../../test/global-setup.ts")],
    env: {
      TEST_DB_NAME: db,
      TEST_DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:54422/${db}`,
    },
  },
});
