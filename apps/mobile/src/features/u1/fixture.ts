// PF21 (U1): the one door to the made-up fixture. It is loaded with `require` behind the two literals the
// bundler inlines, so only a dev or marked preview build with EXPO_PUBLIC_U1=fixtures carries it.
import type * as Fixture from "@tonightly/contracts/u1-fixture";

export function u1Fixture(): typeof Fixture | null {
  const preview = (typeof __DEV__ !== "undefined" && __DEV__) || process.env.EXPO_PUBLIC_PREVIEW_BUILD === "1";
  if (process.env.EXPO_PUBLIC_U1 === "fixtures" && preview && process.env.EXPO_PUBLIC_STORE_BUILD !== "1") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- an import would ship it in every build
    return require("@tonightly/contracts/u1-fixture") as typeof Fixture;
  }
  return null;
}
