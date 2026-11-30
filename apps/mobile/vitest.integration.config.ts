import { defineConfig } from "vitest/config";

// The app's sign-in and onboarding code against the real API (apps/api), in this process, on its
// own database. Run with: pnpm --filter @tonightly/mobile test:api (builds the database first).
export default defineConfig({
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: "react-native-web" },
      { find: /^@\//, replacement: new URL("./", import.meta.url).pathname },
    ],
  },
  define: { __DEV__: "false" },
  test: {
    include: ["src/**/__tests__/**/*.integration.test.ts"],
    environment: "node",
    setupFiles: ["src/shell/__tests__/setup.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
