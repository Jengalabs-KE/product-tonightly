/**
 * May the shelf draw the made-up picks? Only in a dev build, or when `EXPO_PUBLIC_PICKS_FIXTURE=1` is set on
 * purpose (a preview build, the screenshots). A release build with no picks port draws no shelf at all: the app
 * never shows made-up places, ratings or friends (the same rule as `features/ask/model/useTilly.ts` and
 * `features/plan/data/bookingPort.tsx`).
 */
export function picksFixtureAllowed(dev: boolean = typeof __DEV__ !== "undefined" && __DEV__): boolean {
  return dev || process.env.EXPO_PUBLIC_PICKS_FIXTURE === "1";
}
