import { defineConfig } from "vitest/config";

// One test file at a time: the files share a database. `fileParallelism: false` alone is not enough,
// because a VITEST_MAX_WORKERS set in the shell (our test queue sets it) overrides it.
process.env.VITEST_MAX_WORKERS = "1";

/**
 * B22's tests, on their own database (tonightly_b22, built by apps/api/scripts/test-db.sh).
 * Run from apps/api: pnpm exec vitest run --config src/modules/whatsapp/vitest.config.ts
 */
export default defineConfig({
  test: {
    root: new URL("../../..", import.meta.url).pathname,
    include: ["src/modules/whatsapp/test/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    globalSetup: ["src/modules/whatsapp/test/global-setup.ts"],
    env: {
      TEST_DB_NAME: "tonightly_b22",
      TEST_DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b22",
    },
  },
});
