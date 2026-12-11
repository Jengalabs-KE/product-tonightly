import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// One test file at a time: the files share a database. `fileParallelism: false` alone is not enough,
// because a VITEST_MAX_WORKERS set in the shell (our test queue sets it) overrides it.
process.env.VITEST_MAX_WORKERS = "1";

/**
 * Tests for the collections screen (apps/admin/src/collections). The console's own vitest config
 * is not this part's to change, so these have their own:
 *
 *   pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts
 *   pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts --project unit
 *   pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts --project db
 *
 * `unit` needs nothing. `db` needs the local database (127.0.0.1:54422, or ADMIN_TEST_DB_URL) and,
 * like the console's own database tests, runs every file inside one rolled-back transaction with
 * the collections SQL applied inside it.
 */
const admin = (rel: string) => fileURLToPath(new URL(rel, new URL("../../", import.meta.url)));

export default defineConfig({
  root: admin("."),
  // The console's tsconfig keeps JSX for Next; the screen tests render it, so turn it into calls here.
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@": admin("."),
      "@tonightly/fixtures": admin("../../packages/fixtures/src/index.ts"),
      "server-only": admin("./test/server-only-stub.ts"),
    },
  },
  test: {
    projects: [
      { extends: true, test: { name: "unit", include: ["test/collections/**/*.unit.test.{ts,tsx}"] } },
      {
        extends: true,
        test: {
          name: "db",
          include: ["test/collections/**/*.db.test.ts"],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
