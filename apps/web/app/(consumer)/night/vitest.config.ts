// Tests for the night page and Square up. The app's own vitest.config.ts lists the folders it runs
// and does not list this one (it is outside this part's files), so run these with:
//   pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/night/vitest.config.ts"
// The views are drawn on the server (react-dom/server) and checked as HTML: no browser needed.
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: import.meta.dirname,
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": resolve(import.meta.dirname, "../../..") } },
  test: { include: ["_tests/**/*.test.{ts,tsx}"] },
});
