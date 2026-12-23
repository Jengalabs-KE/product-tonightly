import { isStoreBuild } from "@/src/shell/storeBuild";
import { exploreV3From } from "./derive";

/**
 * Is the v3 Explore on? `EXPO_PUBLIC_EXPLORE_V3=1` turns it on; with it off the live Explore is unchanged.
 * Its places are made up, so the store build refuses it whatever the setting says (shell/storeBuild.ts).
 * Read as a literal `process.env.EXPO_PUBLIC_EXPLORE_V3` so the bundler can inline it (as storeBuild.ts does).
 */
export function isExploreV3(): boolean {
  return !isStoreBuild() && exploreV3From(process.env.EXPO_PUBLIC_EXPLORE_V3);
}
