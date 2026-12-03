import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Until the workspace root lands (B01), the fixtures package is reached by path.
// After B07 this alias can go and the dependency becomes "@tonightly/fixtures": "workspace:*".
export default defineConfig({
  resolve: {
    alias: {
      "@tonightly/fixtures": fileURLToPath(new URL("../packages/fixtures/src/index.ts", import.meta.url)),
    },
  },
  test: {
    include: ["unit/**/*.test.ts", "fake-venues/**/*.test.ts", "scenarios/**/*.test.ts"],
    environment: "node",
  },
});
