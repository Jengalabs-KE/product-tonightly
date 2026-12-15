import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { router } from "@/src/shell/__tests__/setup";
import { saveStore } from "../hub/saves";
import { hubFake, type Mount } from "./hubFake";

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));
const os = vi.hoisted(() => ({ asked: 0, granted: false, order: [] as string[], consentSent: null as null | (() => boolean) }));

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  const React = await import("react");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => params.value, usePathname: () => "/", Redirect: () => null, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]) };
});
// react-native-web's RefreshControl is a plain box: keep its onRefresh so a test can pull.
const pulls = vi.hoisted(() => ({ onRefresh: null as null | (() => void), refreshing: false }));
vi.mock("react-native", async (orig) => {
  const rn = await orig<Record<string, unknown>>();
  const React = await import("react");
  return {
    ...rn,
    RefreshControl: (p: { onRefresh?: () => void; refreshing?: boolean; children?: unknown }) => {
      pulls.onRefresh = p.onRefresh ?? null;
      pulls.refreshing = !!p.refreshing;
      return React.createElement("div", { "data-testid": "pull-refresh" }, p.children as never);
    },
  };
});
vi.mock("expo-location", () => ({
  getForegroundPermissionsAsync: vi.fn(async () => ({ granted: os.granted })),
  requestForegroundPermissionsAsync: vi.fn(async () => {
    os.asked++;
    os.order.push(os.consentSent?.() ? "os:location after consent" : "os:location before consent");
    os.granted = true;
    return { granted: true };
  }),
  getLastKnownPositionAsync: vi.fn(async () => ({ coords: { latitude: -1.26351, longitude: 36.80312 } })),
  getCurrentPositionAsync: vi.fn(async () => ({ coords: { latitude: -1.26351, longitude: 36.80312 } })),
  Accuracy: { Balanced: 3 },
}));

const { TonightScreen } = await import("../../tonight/TonightScreen");
const { ExploreScreen } = await import("../ExploreScreen");

async function setup(o: { signedIn?: boolean; mount?: Mount; theme?: "light" | "dark"; down?: string[] } = {}) {
  const api = hubFake({ mount: o.mount });
  const kv = memoryKv();
  // `down`: paths that answer 503, as when one service is out.
  const fetchOrDown = ((url: string, init?: RequestInit) => (o.down?.some((p) => String(url).includes(p))
    ? Promise.resolve(new Response(JSON.stringify({ error: { code: "unavailable", message: "Down for a moment." } }), { status: 503, headers: { "content-type": "application/json" } }))
    : api.fetch(url, init))) as typeof fetch;
  const cd = { deviceId: "device-abc-123", fetch: fetchOrDown, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  if (o.signedIn !== false) {
    await session.startPhone(api.phone);
    await session.verifyPhone(api.phone, "123456");
  }
  const transport = memoryTransport();
  const analytics = createAnalytics({ platform: "ios", transport, strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  // The hub calls the API at API_URL; point the module routes at the fake too.
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string, init?: RequestInit) => fetchOrDown(String(url).replace(/^\/api/, "http://api.test"), init)) as typeof fetch;
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme={o.theme ?? "light"} fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { api, kv, deps, transport, wrap, restore: () => void (globalThis.fetch = realFetch) };
}

let restore: (() => void) | null = null;
beforeEach(() => {
  params.value = {};
  os.asked = 0;
  os.granted = false;
  os.order.length = 0;
  os.consentSent = null;
  router.push.mockClear();
  saveStore.reset();
});
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
});



const feedHits = (s: { api: { hits: string[] } }, feed: string) => s.api.hits.filter((h) => h.startsWith(`GET /feeds/${feed}`));
const pull = async () => {
  await act(async () => {
    pulls.onRefresh!();
  });
};

describe("pull to refresh", () => {
  it("a feed screen loads page 1 again in place: the old list stays until the new one arrives", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "new_this_week" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("feed-item-0");
    expect(feedHits(s, "new_this_week").length).toBe(1);
    await pull();
    await waitFor(() => expect(feedHits(s, "new_this_week").length).toBe(2));
    expect(screen.getByTestId("feed-item-0")).toBeTruthy();
    expect(screen.queryByLabelText(/^Loading/)).toBeNull();
    // The spinner stops once the answer is in.
    await waitFor(() => expect(pulls.refreshing).toBe(false));
  });

  it("a pull that fails keeps the list and says it could not refresh", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "new_this_week" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("feed-item-0");
    s.api.feedState.new_this_week = "error";
    await pull();
    await screen.findByText(/Couldn't refresh/);
    expect(screen.getByTestId("feed-item-0")).toBeTruthy();
    expect(screen.queryByText("Try again")).toBeNull();
  });

  it("a pull on Tonight loads every section again", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<TonightScreen />));
    await screen.findByText("Picks for you");
    const today = () => s.api.hits.filter((h) => h.startsWith("GET /today")).length;
    await waitFor(() => expect(today()).toBe(1));
    await waitFor(() => expect(feedHits(s, "for_you").length).toBe(1));
    await pull();
    await waitFor(() => expect(today()).toBe(2));
    await waitFor(() => expect(feedHits(s, "for_you").length).toBe(2));
  });

  it("a pull on Explore loads the rows again, collections included", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("Collections");
    await waitFor(() => expect(feedHits(s, "collections").length).toBe(1));
    await pull();
    await waitFor(() => expect(feedHits(s, "collections").length).toBe(2));
    expect(feedHits(s, "this_weekend").length).toBe(2);
  });

  it("a pull on a collection page asks the route for that collection again", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "collections", collectionId: "5c0ffee0-0000-4000-8000-000000000001", title: "Friday night in Westlands" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("feed-item-0");
    await pull();
    await waitFor(() => expect(feedHits(s, "collections").length).toBe(2));
  });

  it("an empty feed, then something new, shows the new list after a pull", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.feedState.this_weekend = "empty";
    params.value = { feed: "this_weekend" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("Nothing here right now.");
    s.api.feedState.this_weekend = "ok";
    await pull();
    await screen.findByTestId("feed-item-0");
  });
});
