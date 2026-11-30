import { defineConfig } from "vitest/config";

// Database tests: need tonightly_b25 created and loaded (see README, "Run the database tests").
export default defineConfig({
  test: {
    include: ["test/db/**/*.test.ts"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
