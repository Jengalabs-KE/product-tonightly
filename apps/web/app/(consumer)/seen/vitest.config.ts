import { defineConfig } from "vitest/config";

// The Seen pages' own test run (node, no DOM). From apps/web:
//   npx vitest run --config "app/(consumer)/seen/vitest.config.ts"
// The web's main config does not include app/(consumer) tests yet; the hand-over asks for the line.
const web = new URL("../../../", import.meta.url).pathname;

export default defineConfig({
  root: web,
  resolve: { alias: { "@": web.replace(/\/$/, "") } },
  test: { include: ["app/[(]consumer[)]/seen/**/*.test.ts"] },
});
