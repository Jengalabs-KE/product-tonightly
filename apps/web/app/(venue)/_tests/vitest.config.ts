import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The venue page's unit tests. Until apps/web/vitest.config.ts includes app/(venue) (request in the
// README), run them with: npx vitest run --config "app/(venue)/_tests/vitest.config.ts" (from apps/web).
const root = fileURLToPath(new URL("../../..", import.meta.url));
export default defineConfig({
  root,
  resolve: { alias: { "@": root } },
  test: { include: ["app/[(]venue[)]/**/*.test.ts"], environment: "node" },
});
