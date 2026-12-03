import { defineConfig } from "vitest/config";

// The ratings tests live beside the components (this workstream may only touch src/ratings). Run them with
//   pnpm --filter @tonightly/ui-web exec vitest run --config src/ratings/vitest.config.ts
export default defineConfig({
  root: new URL("../..", import.meta.url).pathname,
  test: {
    include: ["src/ratings/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    globals: true,
  },
});
