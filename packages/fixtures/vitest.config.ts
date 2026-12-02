import { defineConfig } from "vitest/config";

// The 45 scenario tests (G10) live in tests/scenarios. They run here too, so
// `pnpm test` and the lean merge check (turbo, fixtures and its dependents)
// run them. They import the scenario fixtures and the huddle engine by path.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts", "../../tests/scenarios/**/*.test.ts"],
    environment: "node",
  },
});
