// The way in to the full search on the Explore tab (F5): one field, and the full search is a row in its filters, on the
// list, on the map and over the results. No second button floats over the page. Made-up data only.
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as RN from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { hubFake } from "./hubFake";

vi.mock("expo-location", () => ({
  getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  requestForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  getLastKnownPositionAsync: vi.fn(async () => null),
  getCurrentPositionAsync: vi.fn(async () => null),
  Accuracy: { Balanced: 3 },
}));

const { router } = await import("@/src/shell/__tests__/setup");
const { default: ExploreTab } = await import("../../../../app/(tabs)/explore");

vi.setConfig({ testTimeout: 20_000 });

let restore: (() => void) | null = null;
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
});

async function show() {
  const api = hubFake({});
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string, init?: RequestInit) => api.fetch(String(url).replace(/^\/api/, "http://api.test"), init)) as typeof fetch;
  restore = () => void (globalThis.fetch = realFetch);
  const word = api.places[0]!.name.split(" ")[0]!;
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 320, height: 640 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme="light" fonts="system">
        <ShellProvider deps={deps}><ExploreTab /></ShellProvider>
      </AppTheme>
    </SafeAreaProvider>,
  );
  return { word };
}

async function openFilters() {
  expect(screen.queryByTestId("search-entry")).toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: /^Filters/ }));
  return screen.findByTestId("open-search");
}

describe("the full search is reached through Explore's filters (F5)", () => {
  it("from the home list, and it opens the search page", async () => {
    const push = vi.spyOn(router, "push");
    await show();
    fireEvent.click(await openFilters());
    expect(push).toHaveBeenCalledWith("/search");
  });

  it("from the map", async () => {
    await show();
    fireEvent.click(await screen.findByRole("button", { name: "Show the map" }));
    await screen.findByTestId("explore-map");
    expect(await openFilters()).toBeTruthy();
  });

  it("with words typed, over the results", async () => {
    const { word } = await show();
    fireEvent.change(await screen.findByTestId("explore-search"), { target: { value: word } });
    await screen.findByTestId("result-0", undefined, { timeout: 10_000 });
    expect(await openFilters()).toBeTruthy();
  });
});

it.each([[320, 1, "Places, events, areas"], [320, 2, "Search"], [393, 1.3, "Places, events, areas"], [393, 2, "Search"]])("the hint fits its field: %s wide, letters %s times", async (width, fontScale, hint) => {
  const spy = vi.spyOn(RN, "useWindowDimensions").mockReturnValue({ width, height: 640, scale: 2, fontScale });
  try {
    await show();
    expect((await screen.findByTestId("explore-search")).getAttribute("placeholder")).toBe(hint);
    expect(screen.getByLabelText("Search places, events, areas")).toBeTruthy();
  } finally {
    spy.mockRestore();
  }
});
