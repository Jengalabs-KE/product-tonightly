import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  test: { include: ["test/**/*.test.ts", "src/consumer/test/**/*.test.ts", "app/[(]guest[)]/**/*.test.ts", "app/[(]venue[)]/**/*.test.ts"] },
});
