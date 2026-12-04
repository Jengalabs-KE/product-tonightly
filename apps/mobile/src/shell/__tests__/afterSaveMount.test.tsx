// pui15 fix1: the real RootLayout mounts the after-save host once, so a save from a pushed place page
// shows the toast. The root stack here is the place page itself (pushed pages sit on the root stack).
import { cleanup, configure, fireEvent, render, screen } from "@testing-library/react";
import { AccessibilityInfo } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hubFake } from "@/src/features/explore/__tests__/hubFake";
import { saveStore } from "@/src/features/explore/hub/saves";
import { makeClient } from "../api";
import { SessionStore } from "../session";
import { router } from "./setup";

configure({ asyncUtilTimeout: 8000 });
vi.setConfig({ testTimeout: 60_000 });

const walk = vi.hoisted(() => ({ stack: null as null | (() => unknown), params: {} as Record<string, string> }));

vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("./setup");
  const Stack = () => (walk.stack ? (walk.stack() as React.ReactNode) : null);
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => walk.params,
    usePathname: () => "/place/x",
    useFocusEffect: (fn: () => void | (() => void)) => React.useEffect(fn, [fn]),
    Redirect: () => null,
    Stack: Object.assign(Stack, { Screen: () => null }),
  };
});
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("expo-status-bar", () => ({ StatusBar: () => null }));
vi.mock("@expo-google-fonts/bricolage-grotesque", () => ({ BricolageGrotesque_600SemiBold: 1, BricolageGrotesque_700Bold: 2, BricolageGrotesque_800ExtraBold: 3 }));
vi.mock("@expo-google-fonts/plus-jakarta-sans", () => ({ PlusJakartaSans_400Regular: 1, PlusJakartaSans_500Medium: 2, PlusJakartaSans_600SemiBold: 3, PlusJakartaSans_700Bold: 4, PlusJakartaSans_800ExtraBold: 5 }));
vi.mock("expo-location", () => ({
  getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  requestForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  getLastKnownPositionAsync: vi.fn(async () => null),
  getCurrentPositionAsync: vi.fn(async () => ({ coords: { latitude: -1.26351, longitude: 36.80312 } })),
  Accuracy: { Balanced: 3 },
}));
vi.mock("expo-linking", () => ({ openURL: vi.fn(async () => true) }));

const { RootLayout } = await import("../RootLayout");
const { kv } = await import("../kv");
const { PlaceScreen } = await import("@/src/features/place/PlaceScreen");

beforeEach(() => {
  localStorage.clear();
  saveStore.reset();
  router.push.mockClear();
  vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
});
afterEach(() => {
  cleanup();
  walk.stack = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the real root layout", () => {
  it("a save from a place page shows exactly one toast, and Undo takes it back", async () => {
    const hub = hubFake({ newAccount: false });
    vi.stubGlobal("fetch", ((url: string | URL | Request, init?: RequestInit) => hub.fetch(String(url instanceof Request ? url.url : url), init)) as typeof fetch);
    const cd = { deviceId: "device-abc-123", fetch: globalThis.fetch, baseUrl: "http://api.test" };
    const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "web", makeClient: (t) => makeClient(t, cd) });
    await session.restore();
    await session.startPhone(hub.phone);
    await session.verifyPhone(hub.phone, "123456");
    const place = hub.places[0]!;
    walk.params = { placeId: place.id };
    walk.stack = () => <PlaceScreen />;
    render(<RootLayout />);
    fireEvent.click(await screen.findByLabelText(`Save ${place.name}`));
    await screen.findByText("Saved to Want to go");
    expect(screen.getAllByText("Saved to Want to go")).toHaveLength(1);
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(hub.saves.size).toBe(0));
  });
});
