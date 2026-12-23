/**
 * Must this build keep made-up content out (places, reviews, ratings, posters, pages, pretend venue answers)?
 * The gate is closed unless the build proves it is safe: a dev build (`__DEV__`), or a preview build marked
 * exactly `EXPO_PUBLIC_PREVIEW_BUILD=1` (`eas.json`, profile `preview`; the run sheets for local preview builds).
 * A missing or misspelt marker means blocked. `EXPO_PUBLIC_STORE_BUILD=1` (the `production` profile) always
 * blocks, whatever else is set (docs/store/eas-release.md, "Demo reviews are staging only").
 *
 * Both variables are read as literal `process.env.X` so the bundler can inline them.
 */
export function storeBuildFrom(store: string | undefined, preview: string | undefined, dev: boolean): boolean {
  if (store?.trim() === "1") return true;
  return !(dev || preview === "1");
}

export function isStoreBuild(): boolean {
  return storeBuildFrom(process.env.EXPO_PUBLIC_STORE_BUILD, process.env.EXPO_PUBLIC_PREVIEW_BUILD, typeof __DEV__ !== "undefined" && __DEV__);
}
