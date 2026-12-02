import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The Takes pages' own tests (apps/web's vitest.config.ts does not include app/(consumer)).
// From apps/web: npx vitest run --config "app/(consumer)/takes/vitest.config.ts"
const web = fileURLToPath(new URL("../../..", import.meta.url));

export default defineConfig({
  root: web,
  resolve: { alias: { "@": web.replace(/\/$/, "") } },
  esbuild: { jsx: "automatic" },
  test: { include: ["app/[(]consumer[)]/takes/_tests/**/*.test.{ts,tsx}"], environment: "node" },
});
