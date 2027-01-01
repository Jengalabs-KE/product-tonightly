// Explore's search results in 60 random orders: pages slow, failed and late, the list changed in between. Made-up rows.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { Gate, anyOrder, type ListScreen } from "@/src/shell/__tests__/anyOrder";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { PAGE } from "../../search/model";
import { hubFake } from "./hubFake";

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  const React = await import("react");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/", Redirect: () => null, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]) };
});
vi.mock("expo-location", () => ({
  getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  requestForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  Accuracy: { Balanced: 3 },
}));

const { ExploreScreen } = await import("../ExploreScreen");

/** Five pages a list; the server leaves most rows out of each page after it has cut it. */
const LISTS = ["food", "drinks"];
const TOTAL = 90;
const kept = (i: number) => i % 9 === 0;
const nameFor = (list: string, i: number) => `Made-up ${list} spot ${i}.`;
const pagesOf = (list: string) => Array.from({ length: Math.ceil(TOTAL / PAGE) }, (_, p) =>
  Array.from({ length: PAGE }, (_, i) => p * PAGE + i).filter((i) => i < TOTAL && kept(i)).map((i) => nameFor(list, i)));

let restore: (() => void) | null = null;
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
});

async function start(): Promise<{ s: ListScreen; gate: Gate }> {
  const gate = new Gate();
  const api = hubFake({});
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetcher = (async (url: string, init?: RequestInit) => {
    const u = new URL(String(url).replace(/^\/api/, "http://api.test"), "http://api.test");
    if (!u.pathname.endsWith("/search")) return api.fetch(u.toString(), init);
    const offset = Number(u.searchParams.get("offset") ?? 0);
    const list = LISTS.find((l) => u.searchParams.get("categories")?.includes(l))!;
    if (!(await gate.hold(list, offset / PAGE))) return json(500, { error: { code: "internal", message: "down" } });
    const results = Array.from({ length: PAGE }, (_, i) => offset + i).filter((i) => i < TOTAL && kept(i)).map((i) => ({
      kind: "place", id: `00000000-0000-4000-8000-${LISTS.indexOf(list) + 3}${String(i).padStart(11, "0")}`, score: 1, relevance: 1, parts: {}, flags: [],
      display: { name: nameFor(list, i), category: "food", area: "Westlands", lat: -1.27, lng: 36.81, travel_min: 5, from: "city", price_band: 2, open_now: true, status: "open", take_count: 0, checked_at: new Date().toISOString(), source: "Made-up" },
    }));
    return json(200, { results, understood: { text: "", areaIds: [], areas: [], categories: [], boostCategories: [], subcategories: [], tags: [], diets: [], corrections: [] }, hasMore: TOTAL > offset + PAGE, tookMs: 1 });
  }) as typeof fetch;
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: fetcher, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics: createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true }), prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const realFetch = globalThis.fetch;
  globalThis.fetch = fetcher;
  restore = () => void (globalThis.fetch = realFetch);
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme="light" fonts="system">
        <ShellProvider deps={deps}><ExploreScreen /></ShellProvider>
      </AppTheme>
    </SafeAreaProvider>,
  );
  let open = "food";
  const chip = () => within(screen.getByTestId("explore-controls")).getByText(open === "food" ? "Food" : "Drinks");
  await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  fireEvent.click(chip());
  const rows = () => screen.queryAllByTestId(/^result-\d+$/);
  return {
    gate,
    s: {
      pages: Object.fromEntries(LISTS.map((l) => [l, pagesOf(l)])),
      open: () => open,
      look: () => {
        const count = /^(\d+)(\+?) results$/.exec(screen.queryByText(/^\d+\+? results$/)?.textContent ?? "");
        if (!count) return null;
        return {
          rows: rows().map((r) => /Made-up \w+ spot \d+\./.exec(r.textContent + (r.getAttribute("aria-label") ?? ""))![0]),
          count: Number(count[1]), more: !!count[2], failed: !!screen.queryByText("We couldn't load more results"),
        };
      },
      // A scroll does not bubble, and only the list's own element listens: every parent of a row is tried.
      readOn: () => {
        for (let el = rows()[0]?.parentElement; el; el = el.parentElement) fireEvent.scroll(el);
      },
      change: () => {
        open = open === "food" ? "drinks" : "food";
        fireEvent.click(chip());
      },
    },
  };
}

describe("Explore's results in any order", () => {
  it.each([0, 1, 2])("the open list is true after every step of 20 orders (%i)", async (part) => {
    let late = 0;
    for (let n = 0; n < 20; n++) {
      const { s, gate } = await start();
      late += (await anyOrder(3000 + part * 20 + n, s, gate)).late;
      cleanup();
      restore?.();
    }
    expect(late).toBeGreaterThan(5);
  }, 120_000);
});
