// The way in to the full search on the Explore tab: the first row of its lists, so at large text it scrolls away
// instead of holding part of the screen; under the map, which has no list to scroll with. Made-up data only.
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

const only = () => {
  const all = screen.getAllByTestId("search-entry");
  expect(all).toHaveLength(1);
  return all[0]!;
};

describe("the search button scrolls with Explore's lists (n3)", () => {
  it("on the home list it is inside the list", async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId("explore-browse").contains(only())).toBe(true));
  });

  it("on the map it has a row under the map", async () => {
    await show();
    fireEvent.click(await screen.findByText("Map"));
    await screen.findByTestId("explore-map");
    expect(screen.getByTestId("explore").contains(only())).toBe(true);
    expect(screen.getByTestId("explore-map").contains(only())).toBe(false);
  });

  it("with words typed it is inside the results list, above them", async () => {
    const { word } = await show();
    fireEvent.change(await screen.findByTestId("explore-search"), { target: { value: word } });
    const first = await screen.findByTestId("result-0", undefined, { timeout: 10_000 });
    const entry = only();
    expect(entry.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // It shares the results' scroller.
    let scroller: HTMLElement | null = first;
    while (scroller && !scroller.contains(entry)) scroller = scroller.parentElement;
    expect(scroller).not.toBe(screen.getByTestId("explore"));
  });
});
