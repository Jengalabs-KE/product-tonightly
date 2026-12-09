/**
 * Is this the store build (the EAS `production` profile)? `eas.json` sets `EXPO_PUBLIC_STORE_BUILD=1` there and
 * nowhere else. When it is on, the app never shows made-up places, reviews, ratings, posters or pages, whatever
 * other variables the build environment holds (docs/store/eas-release.md, "Demo reviews are staging only").
 * Dev, preview and test builds do not carry it and behave as before.
 *
 * The variable is read as a literal `process.env.EXPO_PUBLIC_STORE_BUILD` so the bundler can inline it.
 */
export function storeBuildFrom(value: string | undefined): boolean {
  return value?.trim() === "1";
}

export function isStoreBuild(): boolean {
  return storeBuildFrom(process.env.EXPO_PUBLIC_STORE_BUILD);
}
