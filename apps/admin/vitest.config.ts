import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The console's tsconfig keeps JSX for Next; the screen tests render it, so turn it into calls here.
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@": import.meta.dirname,
      // The fixtures package ships built files only after its own build; read its source instead.
      "@tonightly/fixtures": fileURLToPath(new URL("../../packages/fixtures/src/index.ts", import.meta.url)),
      // `server-only` throws outside the server bundle; in tests every file is server code.
      "server-only": fileURLToPath(new URL("./test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    projects: [
      { extends: true, test: { name: "unit", include: ["test/unit/**/*.test.ts", "test/unit/**/*.test.tsx"] } },
      // Needs the local database (127.0.0.1:54422). Each file runs inside one transaction that is
      // rolled back, with this branch's migration applied inside it, so nothing is left behind.
      {
        extends: true,
        test: {
          name: "db",
          include: ["test/db/**/*.test.ts"],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
