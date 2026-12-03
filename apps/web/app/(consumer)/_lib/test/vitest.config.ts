// Tests for the consumer pages' own files (B45, B37r). The web app's vitest.config.ts does not
// include app/(consumer)/ yet (hand-over: add "app/[(]consumer[)]/**/*.test.ts" to its include);
// until then run: pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/_lib/test/vitest.config.ts"
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

const web = resolve(import.meta.dirname, "../../../..");

export default defineConfig({
  root: web,
  resolve: { alias: { "@": web } },
  test: { include: ["app/[(]consumer[)]/**/*.test.ts"] },
});
