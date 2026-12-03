// Tests for the search and map pages. Run: pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/search/vitest.config.ts"
// (apps/web's own vitest.config.ts does not include app/(consumer) yet; see the hand-over.)
import { defineConfig } from "vitest/config";

const web = new URL("../../../", import.meta.url).pathname.replace(/\/$/, "");

export default defineConfig({
  root: web,
  resolve: { alias: { "@": web } },
  esbuild: { jsx: "automatic" },
  test: { include: ["app/[(]consumer[)]/search/**/*.test.{ts,tsx}"] },
});
