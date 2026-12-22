import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.next/**",
      "**/.next-budget/**",
      "**/.expo/**",
      "**/.astro/**",
      "**/public/maplibre/**",
      "**/web-build/**",
      "**/next-env.d.ts",
      "**/expo-env.d.ts",
      "services/ingest/**",
      "tests/e2e/mobile/scripts/**", // Maestro scripts run in its own runtime (globals like http, output)
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx,js,mjs,cjs}"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
  {
    // TODO(B10): the design-system kits use latest-value refs and React Native Animated values,
    // which the new react-hooks/refs rule flags. Fix in the kits, then remove this override.
    files: ["packages/ui-native/src/**", "packages/ui-web/src/**"],
    rules: { "react-hooks/refs": "off" },
  },
  {
    // Playwright fixtures call a function named `use`, which the hooks rule mistakes for React's.
    files: ["tests/e2e/web/**"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  {
    files: ["**/*.cjs", "**/babel.config.js", "**/metro.config.js"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
);
