import { defineConfig } from "vitest/config";

// The 45 scenario tests (G10) run from the tests package (tests/vitest.config.ts),
// which depends on this package and on the huddle engine.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
  },
});
