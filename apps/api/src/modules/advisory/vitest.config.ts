import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * The area advisory's own unit run (ps30). No database: no `globalSetup`, no `TEST_DATABASE_URL`.
 * From apps/api: `pnpm exec vitest run --config src/modules/advisory/vitest.config.ts`.
 */
const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: resolve(here, "../../.."),
  test: {
    include: ["src/modules/advisory/test/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
  },
});
