import { defineConfig } from "vitest/config";

// The buzz tests live beside the components (this workstream may only touch src/buzz). Run them with
//   pnpm --filter @tonightly/ui-web exec vitest run --config src/buzz/vitest.config.ts
export default defineConfig({
  root: new URL("../..", import.meta.url).pathname,
  test: {
    include: ["src/buzz/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    globals: true,
  },
});
