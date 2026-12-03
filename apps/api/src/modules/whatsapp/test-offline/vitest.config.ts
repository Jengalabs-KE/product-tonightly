import { defineConfig } from "vitest/config";

/**
 * The 1:1 plan flow's API pieces that need no database: persistence of plans as rows, the hand-off row, the
 * organiser's command job, the on/off switch. Run from apps/api:
 *   pnpm exec vitest run --config src/modules/whatsapp/test-offline/vitest.config.ts
 * The tests in people-sql.test.ts also run the real SQL when PEOPLE_TEST_PG_URL points at a scratch Postgres
 * (a throwaway server with no tables of ours: the test makes its own in a schema it drops).
 */
export default defineConfig({
  test: {
    root: new URL("../../../..", import.meta.url).pathname,
    include: ["src/modules/whatsapp/test-offline/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
