// Explore's search results are read to their end when the server leaves rows out of its pages after cutting them, and
// stop with the website's words where the route skips no further. Made-up rows only.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { CUT_WORDS, MAX_OFFSET, PAGE } from "../../search/model";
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

const rowId = (i: number) => `00000000-0000-4000-8000-3${String(i).padStart(11, "0")}`;

/** `total` places; the page is cut first and the rows `out` names are then left out of it, as the server does. */
async function setup(total: number, out: (i: number) => boolean, hold?: (url: URL) => Promise<void> | undefined) {
  const api = hubFake({});
  const offsets: number[] = [];
  const search = (url: URL) => {
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? PAGE);
    offsets.push(offset);
    const results = Array.from({ length: total }, (_, i) => i).slice(offset, offset + limit).filter((i) => !out(i)).map((i) => ({
      kind: "place", id: rowId(i), score: 1, relevance: 1, parts: {}, flags: [],
      display: { name: `Made-up spot ${i}`, category: "food", area: "Westlands", lat: -1.27, lng: 36.81, travel_min: 5, from: "city", price_band: 2, open_now: true, status: "open", take_count: 0, checked_at: new Date().toISOString(), source: "Made-up" },
    }));
    return new Response(JSON.stringify({ results, understood: { text: "made", areaIds: [], areas: [], categories: [], boostCategories: [], subcategories: [], tags: [], diets: [], corrections: [] }, hasMore: total > offset + limit, tookMs: 1 }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const fetcher = ((url: string, init?: RequestInit) => {
    const u = new URL(String(url).replace(/^\/api/, "http://api.test"), "http://api.test");
    if (!u.pathname.endsWith("/search")) return api.fetch(u.toString(), init);
    const answer = search(u);
    return hold?.(u)?.then(() => answer) ?? Promise.resolve(answer);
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
  fireEvent.change(await screen.findByTestId("explore-search"), { target: { value: "made" } });
  return { offsets, kept: Array.from({ length: total }, (_, i) => i).filter((i) => !out(i)).map((i) => `Made-up spot ${i}`) };
}

const rows = () => screen.queryAllByTestId(/^result-\d+$/);
const names = () => rows().map((r) => /Made-up spot \d+/.exec(r.textContent + (r.getAttribute("aria-label") ?? ""))?.[0]);

/** Scrolls to the end until the list asks for no more. */
async function readToEnd(offsets: number[]) {
  for (let i = 0; i < 40; i++) {
    const before = offsets.length;
    // A scroll does not bubble, and only the list's own element listens: every parent of a row is tried.
    for (let el = rows()[0]!.parentElement; el; el = el.parentElement) fireEvent.scroll(el);
    await new Promise((r) => setTimeout(r, 100));
    if (offsets.length === before) return;
  }
  throw new Error("the list never ended");
}

let restore: (() => void) | null = null;
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
});

describe("Explore: a long list of search results", () => {
  it("reaches every row once when each page is short", async () => {
    const s = await setup(90, (i) => i % 4 === 0);
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    await readToEnd(s.offsets);
    expect(names()).toEqual(s.kept);
    // The browser build's scroll view calls once more as a scroll ends, so a page may be asked for twice: the offsets
    // themselves are what counts.
    expect([...new Set(s.offsets)]).toEqual([0, 20, 40, 60, 80]);
    expect(screen.queryByTestId("search-cut")).toBeNull();
  });

  it("goes on past pages with every row left out, the first and a later one", async () => {
    const s = await setup(100, (i) => i < PAGE || (i >= 2 * PAGE && i < 3 * PAGE));
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    await readToEnd(s.offsets);
    expect(names()).toEqual(s.kept);
    expect(screen.queryByText("Nothing matches all of that.")).toBeNull();
  });

  it("stops at the route's last page and says so", async () => {
    const s = await setup(700, () => false);
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    await readToEnd(s.offsets);
    expect(Math.max(...s.offsets)).toBe(MAX_OFFSET);
    expect(rows()).toHaveLength(MAX_OFFSET + PAGE);
    expect(screen.getByTestId("search-cut").textContent).toBe(CUT_WORDS);
  }, 60_000);
});

describe("Explore: a slow page of the old words", () => {
  const end = () => {
    for (let el = rows()[0]!.parentElement; el; el = el.parentElement) fireEvent.scroll(el);
  };
  const calm = () => new Promise((r) => setTimeout(r, 100));
  const type = (value: string) => fireEvent.change(screen.getByTestId("explore-search"), { target: { value } });

  /** The first later page asked for waits until let go. `asked` is every call, as words and offset. */
  async function held(out: (i: number) => boolean) {
    const asked: string[] = [];
    let go: (() => void) | null = null;
    let waits = true;
    await setup(100, out, (u) => {
      asked.push(`${u.searchParams.get("q")} ${u.searchParams.get("offset") ?? 0}`);
      if (!waits || !Number(u.searchParams.get("offset") ?? 0)) return undefined;
      waits = false;
      return new Promise<void>((r) => (go = r));
    });
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    end();
    await waitFor(() => expect(go).not.toBeNull());
    type("other");
    await waitFor(() => expect(asked).toContain("other 0"));
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    await calm();
    return { asked, letGo: async () => { go!(); await calm(); } };
  }

  it("does not hold up the new list", async () => {
    const s = await held(() => false);
    end();
    await waitFor(() => expect(s.asked).toContain(`other ${PAGE}`));
    await waitFor(() => expect(rows().length).toBeGreaterThan(PAGE));
    await calm();
    // As above, a scroll may ask for more than one page: what matters is that the late answer takes none away.
    const before = rows().length;
    await s.letGo();
    expect(rows()).toHaveLength(before);
  });

  it("reads no further past empty pages once the words have changed", async () => {
    const s = await held((i) => i >= PAGE && i < 3 * PAGE);
    await s.letGo();
    expect(s.asked.filter((a) => a.startsWith("made"))).toEqual(["made 0", `made ${PAGE}`]);
  });

  it("does not hold up its own list either, once that is opened again from its first page", async () => {
    const asked: string[] = [];
    let go: (() => void) | null = null;
    const s = await setup(100, () => false, (u) => {
      const at = `${u.searchParams.get("q")} ${u.searchParams.get("offset") ?? 0}`;
      asked.push(at);
      return at === `made ${2 * PAGE}` && !go ? new Promise<void>((r) => (go = r)) : undefined;
    });
    await waitFor(() => expect(rows()).toHaveLength(PAGE));
    end();
    await calm();
    end();
    await waitFor(() => expect(go).not.toBeNull());
    type("other");
    await waitFor(() => expect(asked).toContain("other 0"));
    await waitFor(() => expect(rows()).toHaveLength(PAGE));
    end();
    await waitFor(() => expect(rows().length).toBeGreaterThan(PAGE));
    await calm();
    asked.length = 0;
    type("made");
    await waitFor(() => expect(asked).toContain("made 0"));
    await waitFor(() => expect(rows()).toHaveLength(PAGE));
    end();
    await waitFor(() => expect(asked).toContain(`made ${PAGE}`));
    go!();
    await calm();
    await readToEnd(s.offsets);
    expect(names()).toEqual(s.kept);
  });
});
