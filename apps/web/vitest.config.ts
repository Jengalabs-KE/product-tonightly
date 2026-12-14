import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  // Component tests (.tsx) use React's automatic JSX runtime; tsconfig says "preserve" for Next.
  esbuild: { jsx: "automatic" },
  test: {
    include: [
      // Every web test, wherever it lives (_tests, __tests__, test, beside the page).
      "**/*.test.{ts,tsx}",
    ],
    exclude: ["**/node_modules/**", "**/.next/**", "**/dist/**"],
  },
});
