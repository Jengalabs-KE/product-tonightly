// Tests for the events page. Run: pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/events/vitest.config.ts"
// (apps/web's own vitest.config.ts does not include app/(consumer).)
import { defineConfig } from "vitest/config";

const web = new URL("../../../", import.meta.url).pathname.replace(/\/$/, "");

export default defineConfig({
  root: web,
  resolve: { alias: { "@": web } },
  esbuild: { jsx: "automatic" },
  test: { include: ["app/[(]consumer[)]/events/**/*.test.{ts,tsx}"] },
});
