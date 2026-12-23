import { defineConfig } from "vitest/config";

// Screens render through react-native-web in jsdom (as in packages/ui-native): react-native is
// aliased to react-native-web and .web.* files win, as in Expo's web build. Expo native modules
// are mocked in each test.
export default defineConfig({
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: "react-native-web" },
      { find: "@react-native/assets-registry/registry", replacement: new URL("./src/shell/__tests__/stubs/assets-registry.js", import.meta.url).pathname },
      { find: /^expo-image$/, replacement: new URL("../../packages/ui-native/test/stubs/expo-image.tsx", import.meta.url).pathname },
      { find: /^@shopify\/flash-list$/, replacement: new URL("./src/features/explore/__tests__/stubs/flash-list.tsx", import.meta.url).pathname },
      { find: /^@\//, replacement: new URL("./", import.meta.url).pathname },
    ],
    mainFields: ["module", "jsnext:main", "jsnext"],
    extensions: [".web.tsx", ".web.ts", ".web.mjs", ".web.js", ".tsx", ".ts", ".mjs", ".js", ".jsx", ".json"],
  },
  define: { __DEV__: "false" },
  test: {
    include: ["test/**/*.test.{ts,tsx}", "src/**/__tests__/**/*.test.{ts,tsx}"],
    exclude: ["**/*.integration.test.ts"],
    environment: "jsdom",
    globals: true,
    // Screen tests render through react-native-web in jsdom and run slowly when the machine is busy.
    testTimeout: 30000,
    setupFiles: ["../../packages/ui-native/test/setup.ts", "src/shell/__tests__/setup.ts"],
    server: { deps: { inline: ["react-native-svg", "phosphor-react-native", "react-native-web", "@tonightly/ui-native", "react-native-gesture-handler", "react-native-reanimated", "react-native-worklets", "@shopify/flash-list"] } },
  },
});
