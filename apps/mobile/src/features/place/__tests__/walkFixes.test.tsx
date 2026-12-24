// pwalk9 M6 and M7 on the place page: a venue's own Events tab names the venue and the organiser,
// and a closed place promises no alert that nothing sends. Made-up places and events.
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { hubFake } from "../../explore/__tests__/hubFake";
import { saveStore } from "../../explore/hub/saves";

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  const React = await import("react");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => params.value, usePathname: () => "/", Redirect: () => null, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]) };
});
vi.mock("expo-location", () => ({
  getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  requestForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  getLastKnownPositionAsync: vi.fn(async () => null),
  getCurrentPositionAsync: vi.fn(async () => null),
  Accuracy: { Balanced: 3 },
}));

const { PlaceScreen } = await import("../PlaceScreen");

// Whole-screen flows on a shared, busy machine can run past vitest's default 5 s.
vi.setConfig({ testTimeout: 20_000 });

let restore: (() => void) | null = null;
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
  saveStore.reset();
});

async function setup() {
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
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme="light" fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </AppTheme>
    </SafeAreaProvider>
  );
  return { api, wrap };
}

describe("a venue's own Events tab (M6)", () => {
  it("names this venue and the organiser", async () => {
    const s = await setup();
    const p = s.api.places.find((x) => s.api.events.some((e) => e.place_id === x.id))!;
    params.value = { placeId: p.id, tab: "events" };
    render(s.wrap(<PlaceScreen />));
    const tab = await screen.findByTestId("events-tab");
    expect(tab.textContent).toContain(p.name);
    expect(tab.textContent).toContain("Made-up Events (fixture)");
    expect(tab.textContent).not.toContain("Venue to be confirmed");
    expect(tab.textContent).not.toContain("Organiser not named");
  });
});

describe("a place that is not trading (M7)", () => {
  async function open(status: "closed_temporarily" | "opening_soon", opensOn: string | null) {
    const s = await setup();
    const p = s.api.places[1]!;
    Object.assign(p, { status, opens_on: opensOn });
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findByTestId("place");
    await act(async () => void fireEvent.scroll(screen.getByTestId("place")));
    return screen.getByTestId("place").textContent ?? "";
  }

  it("closed for now: no promise of an alert when it opens again", async () => {
    const text = await open("closed_temporarily", null);
    expect(text).toContain("This place is closed for now.");
    expect(text).not.toMatch(/hear when|opens again|tell you|let you know/i);
  });

  it("opening soon with no date: no promise, as no alert can be sent", async () => {
    const text = await open("opening_soon", null);
    expect(text).toContain("Not open yet.");
    expect(text).not.toMatch(/hear when|tell you|let you know/i);
  });

  it("opening soon with a date: the promise stays, the alert for it exists", async () => {
    const text = await open("opening_soon", "2027-03-05");
    expect(text).toContain("Save it to hear when it opens.");
  });
});
