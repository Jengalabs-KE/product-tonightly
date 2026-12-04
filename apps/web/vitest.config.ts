import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  // Component tests (.tsx) use React's automatic JSX runtime; tsconfig says "preserve" for Next.
  esbuild: { jsx: "automatic" },
  test: {
    include: [
      "test/**/*.test.ts",
      "src/consumer/test/**/*.test.ts",
      "app/[(]guest[)]/**/*.test.ts",
      "app/[(]venue[)]/**/*.test.ts",
      // The consumer pages' own tests, the Trending now section among them.
      "app/[(]consumer[)]/**/*.test.tsx",
    ],
  },
});
