import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * The booking agent's database tests (B29 part 3), on their own database (`tonightly_b29`), so they never
 * touch the shared one or the API's. From apps/api:
 *   pnpm exec vitest run --config src/modules/bookings/vitest.config.ts
 * Set TEST_DB_REUSE=1 to skip rebuilding the database (README, "Tests").
 */
const here = dirname(fileURLToPath(import.meta.url));
const db = process.env.TEST_DB_NAME ?? "tonightly_b29";
process.env.TEST_DB_NAME = db;

export default defineConfig({
  root: resolve(here, "../../.."),
  test: {
    include: ["src/modules/bookings/test/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    globalSetup: [resolve(here, "../../../test/global-setup.ts")],
    env: {
      TEST_DB_NAME: db,
      TEST_DATABASE_URL: process.env.TEST_DATABASE_URL ?? `postgresql://postgres:postgres@127.0.0.1:54422/${db}`,
    },
  },
});
