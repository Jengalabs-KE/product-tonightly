import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * The editorial lane's own unit run (ps29). No database: no `globalSetup`, no `TEST_DATABASE_URL`.
 * From apps/api: `pnpm exec vitest run --config src/modules/editorial/vitest.config.ts`.
 * The database test of the route is test/contract/editorial.test.ts (the API's own db run).
 */
const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: resolve(here, "../../.."),
  test: {
    include: ["src/modules/editorial/test/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
  },
});
