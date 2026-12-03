import base from "../../vitest.config";

// The buzz tests live beside the components (this workstream may only touch src/buzz). Same set-up as the
// package's own tests (react-native-web in jsdom), only the files differ. Run them with
//   pnpm --filter @tonightly/ui-native exec vitest run --config src/buzz/vitest.config.ts
export default {
  ...base,
  root: new URL("../..", import.meta.url).pathname,
  test: { ...base.test, include: ["src/buzz/**/*.test.{ts,tsx}"] },
};
