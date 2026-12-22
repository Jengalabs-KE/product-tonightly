// pf20-fix1 M2 and M4, pf20-fix2: a made-up place shows only in a dev build or a marked preview build.
import { cleanup, render } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/", Redirect: () => null, useFocusEffect: () => {} };
});
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), Accuracy: { Balanced: 3 } }));

const { isExploreV3 } = await import("@/src/features/explore/v3/flag");
const { ExploreScreen } = await import("@/src/features/explore/ExploreScreen");
const { fallbackPort } = await import("@/src/features/suggest/afterSave/fixturePort");
const { bookingTestMode } = await import("@/src/features/plan/data/bookingPort");

afterEach(() => { cleanup(); vi.unstubAllEnvs(); });
const ask = { target: { kind: "place", id: "p1" }, name: "X" } as never;

describe("made-up places on the phone", () => {
  it("the store build refuses the new Explore even with its setting on", () => {
    vi.stubEnv("EXPO_PUBLIC_EXPLORE_V3", "1");
    expect(isExploreV3()).toBe(true);
    vi.stubEnv("EXPO_PUBLIC_STORE_BUILD", "1");
    expect(isExploreV3()).toBe(false);
  });
  it("a release build with no preview marker, or a misspelt one, shows nothing made up", () => {
    vi.stubEnv("EXPO_PUBLIC_EXPLORE_V3", "1");
    vi.stubEnv("EXPO_PUBLIC_BOOKING_TEST_MODE", "1");
    for (const marker of [undefined, "true", "l"]) {
      vi.stubEnv("EXPO_PUBLIC_PREVIEW_BUILD", marker);
      expect(isExploreV3()).toBe(false);
      expect(bookingTestMode(false)).toBe(false);
    }
  });
  it("where it does show, it says the data is an example", () => {
    vi.stubEnv("EXPO_PUBLIC_EXPLORE_V3", "1");
    expect(render(<ThemeProvider theme="light"><ExploreScreen /></ThemeProvider>).getByTestId("example-data").textContent).toContain("Example data");
  });
  it("'More like this' with no list given has no invented place outside a dev build", async () => {
    expect(await fallbackPort(false, false).moreLike(ask)).toEqual([]);
    expect(await fallbackPort(true, true).moreLike(ask)).toEqual([]);
    expect((await fallbackPort(true, false).moreLike(ask)).length).toBe(3);
  });
  it("the store build never plays a pretend venue answer", () => {
    vi.stubEnv("EXPO_PUBLIC_BOOKING_TEST_MODE", "1");
    expect(bookingTestMode(false, false)).toBe(true);
    expect(bookingTestMode(true, true)).toBe(false);
  });
});
