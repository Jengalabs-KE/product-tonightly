import { defineConfig } from "vitest/config";

const common = {
  resolve: { alias: { "@": import.meta.dirname } },
  // Component tests (.tsx) use React's automatic JSX runtime; tsconfig says "preserve" for Next.
  esbuild: { jsx: "automatic" as const },
};

export default defineConfig({
  test: {
    projects: [
      {
        ...common,
        test: {
          name: "web",
          root: import.meta.dirname,
          // Every web test, wherever it lives (_tests, __tests__, test, beside the page).
          include: ["**/*.test.{ts,tsx}"],
          // The plan views' tests stand in for the session and the router (plan/_tests/setup.tsx), which
          // would break every other test: they run as their own project below.
          exclude: ["**/node_modules/**", "**/.next/**", "**/dist/**", "src/consumer/plan/_tests/**"],
        },
      },
      {
        ...common,
        test: {
          name: "plan-views",
          root: import.meta.dirname,
          include: ["src/consumer/plan/_tests/**/*.test.{ts,tsx}"],
          exclude: ["**/node_modules/**"],
          setupFiles: ["src/consumer/plan/_tests/setup.tsx"],
        },
      },
    ],
  },
});
