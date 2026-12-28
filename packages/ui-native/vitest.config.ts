import { defineConfig } from "vitest/config";

// Components render through react-native-web in jsdom: react-native is aliased to react-native-web
// and .web.* files win, the same way Expo's web build resolves them.
export default defineConfig({
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: "react-native-web" },
      { find: "@react-native/assets-registry/registry", replacement: new URL("./test/stubs/assets-registry.js", import.meta.url).pathname },
      { find: /^expo-image$/, replacement: new URL("./test/stubs/expo-image.tsx", import.meta.url).pathname },
    ],
    mainFields: ["module", "jsnext:main", "jsnext"],
    extensions: [".web.tsx", ".web.ts", ".web.mjs", ".web.js", ".tsx", ".ts", ".mjs", ".js", ".jsx", ".json"],
  },
  define: { __DEV__: "false" },
  test: {
    include: ["test/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    globals: true,
    setupFiles: ["test/setup.ts"],
    server: { deps: { inline: ["react-native-svg", "phosphor-react-native", "react-native-web", "react-native-gesture-handler", "react-native-reanimated", "react-native-worklets", "@shopify/flash-list"] } },
  },
});
