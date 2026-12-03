import { defineConfig } from "vitest/config";

// The ratings tests live beside the code (this part may only touch src/ratings). Run them with
//   pnpm --filter @tonightly/ranking exec vitest run --config src/ratings/vitest.config.ts
export default defineConfig({
  root: new URL("../..", import.meta.url).pathname,
  test: {
    include: ["src/ratings/**/*.test.ts"],
    environment: "node",
  },
});
