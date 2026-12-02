import base from "../../vitest.config";

// The ratings tests live beside the components (this workstream may only touch src/ratings). Same set-up as the
// package's own tests (react-native-web in jsdom), only the files differ. Run them with
//   pnpm --filter @tonightly/ui-native exec vitest run --config src/ratings/vitest.config.ts
export default {
  ...base,
  root: new URL("../..", import.meta.url).pathname,
  test: { ...base.test, include: ["src/ratings/**/*.test.{ts,tsx}"] },
};
