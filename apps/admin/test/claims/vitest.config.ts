import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// One test file at a time: the files share a database. `fileParallelism: false` alone is not enough,
// because a VITEST_MAX_WORKERS set in the shell (our test queue sets it) overrides it.
process.env.VITEST_MAX_WORKERS = "1";

/**
 * The claims tests (b44v claims). The shared vitest.config.ts only includes test/unit and test/db,
 * and is not this part's file, so these run with their own config:
 *   pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project unit
 *   pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project db   (needs the local stack)
 */
const root = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig({
  root,
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@": root,
      "@tonightly/fixtures": fileURLToPath(new URL("../../../../packages/fixtures/src/index.ts", import.meta.url)),
      "server-only": fileURLToPath(new URL("../server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    projects: [
      { extends: true, test: { name: "unit", include: ["test/claims/**/*.test.{ts,tsx}"], exclude: ["test/claims/**/*.db.test.ts"] } },
      {
        extends: true,
        test: { name: "db", include: ["test/claims/**/*.db.test.ts"], fileParallelism: false, testTimeout: 30_000, hookTimeout: 60_000 },
      },
    ],
  },
});
