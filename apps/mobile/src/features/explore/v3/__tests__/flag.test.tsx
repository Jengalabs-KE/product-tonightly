/** pb3c, phone: `EXPO_PUBLIC_EXPLORE_V3=1` puts the v3 Explore in the live tab; off, the live Explore is untouched. */
import { cleanup, render } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/", Redirect: () => null, useFocusEffect: () => {} };
});
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), Accuracy: { Balanced: 3 } }));

const { ExploreScreen } = await import("../../ExploreScreen");
const { isExploreV3 } = await import("../flag");

afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe("EXPO_PUBLIC_EXPLORE_V3", () => {
  it("is off unless it is exactly 1", () => {
    expect(isExploreV3()).toBe(false);
    vi.stubEnv("EXPO_PUBLIC_EXPLORE_V3", "yes");
    expect(isExploreV3()).toBe(false);
    vi.stubEnv("EXPO_PUBLIC_EXPLORE_V3", "1");
    expect(isExploreV3()).toBe(true);
  });
  it("on: the live tab shows the v3 home, with no shell needed", () => {
    vi.stubEnv("EXPO_PUBLIC_EXPLORE_V3", "1");
    const { getByTestId } = render(<ThemeProvider theme="light"><ExploreScreen /></ThemeProvider>);
    expect(getByTestId("explore-home")).toBeTruthy();
  });
});
