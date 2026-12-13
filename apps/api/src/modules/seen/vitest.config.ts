import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// One test file at a time: the files share a database. `fileParallelism: false` alone is not enough,
// because a VITEST_MAX_WORKERS set in the shell (our test queue sets it) overrides it.
process.env.VITEST_MAX_WORKERS = "1";

/**
 * The Seen module's own test run, on its own database (`tonightly_seen`), so it never touches the
 * shared one. From apps/api: `npx vitest run --config src/modules/seen/vitest.config.ts`.
 * When the integrator adds `src/modules/*\/test/**` to the API's vitest include, these run with `pnpm test` too.
 */
const here = dirname(fileURLToPath(import.meta.url));
const db = process.env.TEST_DB_NAME ?? "tonightly_seen";
process.env.TEST_DB_NAME = db;

export default defineConfig({
  root: resolve(here, "../../.."),
  test: {
    include: ["src/modules/seen/test/**/*.test.ts"],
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
