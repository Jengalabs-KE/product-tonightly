import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * The freshness rules' own unit run (ps25). No database: no `globalSetup`, no `TEST_DATABASE_URL`.
 * From apps/api: `pnpm exec vitest run --config src/modules/freshness/vitest.config.ts`.
 */
const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: resolve(here, "../../.."),
  test: {
    include: ["src/modules/freshness/test/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
  },
});
