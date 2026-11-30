import { defineConfig } from "vitest/config";

// Database tests: they build and use this workstream's own database, tonightly_b24 (README, "Tests").
export default defineConfig({
  test: {
    include: ["test/db/**/*.test.ts"],
    globalSetup: ["test/db/global-setup.ts"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
