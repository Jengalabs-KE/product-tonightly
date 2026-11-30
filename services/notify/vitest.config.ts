import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    exclude: ["test/db/**"],
    environment: "node",
    // Property tests run hundreds of random sequences; CI runners are slower than a laptop.
    testTimeout: 30_000,
  },
});
