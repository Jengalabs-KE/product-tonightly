/**
 * The re-skin of Tonight, Explore, place, event and Ask (plskin-a). The shell's own parts are covered by shell/__tests__/reskin.test.tsx.
 * The screens' shared parts live in src/ui (the shell has no stand-in kit).
 *   1. Every screen renders in light and dark, and the two look different (a snapshot per screen per theme).
 *   2. Every tap target is at least 44 points.
 *   3. The re-skinned files use kit components and tokens only: no hand-written colour, type size or radius.
 */
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { watchReads } from "@/src/shell/__tests__/reads";
import { router } from "@/src/shell/__tests__/setup";
import { hubFake } from "@/src/features/explore/__tests__/hubFake";
import { saveStore } from "@/src/features/explore/hub/saves";
import { routeForTab, tabForRoute } from "@/src/shell/tabs";

process.env.EXPO_PUBLIC_TILLY_FAST = "1";
process.env.EXPO_PUBLIC_TILLY = "fixture";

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
vi.mock("@/src/features/ask/voice/recorder", () => ({
  useRecorder: () => ({ available: true, requestPermission: async () => true, start: async () => undefined, stop: async () => null, cancel: async () => undefined, discard: () => undefined }),
}));

const { TonightScreen } = await import("@/src/features/tonight/TonightScreen");
const { ExploreScreen } = await import("@/src/features/explore/ExploreScreen");
const { PlaceScreen } = await import("@/src/features/place/PlaceScreen");
const { EventScreen } = await import("@/src/features/event/EventScreen");
const { AskScreen } = await import("@/src/features/ask/AskScreen");
const { NotFoundScreen } = await import("@/src/shell/NotFound");
const { StubScreen } = await import("@/src/shell/StubScreen");

/** A fixed clock, so "checked 2 days ago" and "in 3 hours" read the same on every run. */
const NOW = new Date("2026-12-04T15:00:00Z");

type Theme = "light" | "dark";

async function harness(theme: Theme, opts: { hub?: boolean; feeds?: boolean; never?: RegExp } = {}) {
  // Today (pb3) reads one GET /today call, which the hub fake serves only when its ranked feeds are mounted.
  const hub = opts.hub ? hubFake({ now: NOW, ...(opts.feeds ? { mount: { feeds: true } } : {}) }) : null;
  const api = hub ?? fakeApi();
  const kv = memoryKv();
  const reads = watchReads(api.fetch, opts.never);
  const cd = { deviceId: "device-abc-123", fetch: reads.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.phone);
  await session.verifyPhone(api.phone, "123456");
  const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string, init?: RequestInit) => reads.fetch(String(url).replace(/^\/api/, "http://api.test"), init)) as typeof fetch;
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme={theme} fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </AppTheme>
    </SafeAreaProvider>
  );
  return { api, wrap, answered: reads.answered, restore: () => void (globalThis.fetch = realFetch) };
}

/* ---------- reading the page the way a person (or a screen reader) meets it ---------- */

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/**
 * One line per element that says something: its role, test ID, spoken name, text and the colours it paints with.
 * Light and dark differ in the colour part, so a snapshot per theme catches a screen that stops following the theme.
 */
function describePage(root: HTMLElement): string {
  const out: string[] = [];
  const walk = (el: Element, depth: number) => {
    const html = el as HTMLElement;
    const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent?.trim()).filter(Boolean).join(" ");
    const bits = [
      el.getAttribute("role") ? `role=${el.getAttribute("role")}` : "",
      el.getAttribute("data-testid") ? `id=${el.getAttribute("data-testid")}` : "",
      el.getAttribute("aria-label") ? `name="${el.getAttribute("aria-label")}"` : "",
      html.style?.backgroundColor ? `bg=${html.style.backgroundColor.replace(/\s+/g, "")}` : "",
      html.style?.color ? `ink=${html.style.color.replace(/\s+/g, "")}` : "",
      own ? `"${own}"` : "",
    ].filter(Boolean);
    const spoken = bits.length > 0;
    if (spoken) out.push(`${"  ".repeat(Math.min(depth, 12))}${bits.join(" ")}`.replace(UUID, "<id>"));
    for (const child of Array.from(el.children)) walk(child, spoken ? depth + 1 : depth);
  };
  walk(root, 0);
  return out.join("\n");
}

beforeEach(() => {
  params.value = {};
  router.push.mockClear();
  saveStore.reset();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
let restore: (() => void) | null = null;
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
  vi.useRealTimers();
});

const THEMES: Theme[] = ["light", "dark"];

/* ---------- 1. every screen, light and dark ---------- */

describe("each screen renders in light and dark", () => {
  const SCREENS: Array<{ name: string; ready: () => Promise<unknown>; element: () => ReactNode; params?: () => Record<string, string>; hub?: boolean; feeds?: boolean; never?: RegExp }> = [
    { name: "Tonight", hub: true, feeds: true, element: () => <TonightScreen />, ready: () => screen.findByText("Picks for you") },
    // The picture of Explore is of its rows still loading, so their reads are never answered.
    { name: "Explore", hub: true, never: /\/feeds\//, element: () => <ExploreScreen />, ready: () => screen.findByTestId("explore-search") },
    { name: "Explore feed (New this week)", hub: true, element: () => <ExploreScreen />, params: () => ({ feed: "new_this_week" }), ready: () => screen.findByRole("button", { name: "Back" }) },
    { name: "Place", hub: true, element: () => <PlaceScreen />, params: () => ({ placeId: "__first_place__" }), ready: () => screen.findByText("Checked 1 Dec 2026") },
    { name: "Event", hub: true, element: () => <EventScreen />, params: () => ({ eventId: "__first_event__" }), ready: () => screen.findByText("Get tickets") },
    { name: "Ask (empty)", element: () => <AskScreen />, ready: () => screen.findByTestId("quota-line") },
    { name: "Ask (answer)", element: () => <AskScreen />, params: () => ({ q: "Rooftop for 6 on Friday, halal, under 2k" }), ready: () => screen.findByTestId("turn-done") },
    { name: "Not found", element: () => <NotFoundScreen />, ready: async () => screen.getByText("Go to Today") },
    { name: "Stub", element: () => <StubScreen title="Plans" owner="made-up owner" body="Coming soon" />, ready: async () => screen.getByText("Plans") },
  ];

  for (const s of SCREENS) {
    it(`${s.name}: a snapshot in each theme, and the two differ`, async () => {
      const pages: Record<string, string> = {};
      for (const theme of THEMES) {
        const h = await harness(theme, { hub: s.hub, feeds: s.feeds, never: s.never });
        restore = h.restore;
        const p = s.params?.() ?? {};
        const fake = h.api as ReturnType<typeof hubFake>;
        params.value = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === "__first_place__" ? fake.places[0]!.id : v === "__first_event__" ? fake.events[0]!.id : v]));
        const { container } = render(h.wrap(s.element()));
        await s.ready();
        await h.answered();
        // Wait for the slower calls (ratings, menu, friends) so both themes are read at the same point.
        await waitFor(() => expect(container.textContent).not.toMatch(/Loading|Searching/));
        pages[theme] = describePage(container);
        expect(pages[theme]).toMatchSnapshot(theme);
        cleanup();
        h.restore();
        restore = null;
      }
      // The colour part differs between the themes; the words do not.
      expect(pages.light).not.toBe(pages.dark);
      const words = (t: string) => t.split("\n").map((l) => l.replace(/ (bg|ink)=[^ ]+/g, ""));
      expect(words(pages.light!)).toEqual(words(pages.dark!));
    });
  }
});

/* ---------- 2. tap targets ---------- */

describe("tap targets are at least 44 points", () => {
  const px = (v: string) => (v.endsWith("px") ? Number.parseFloat(v) : Number.NaN);
  /** Size from the style the page really paints with: the larger of height and min-height (RN lets min-height win). */
  const own = (el: HTMLElement, a: "height" | "width") => {
    const cs = getComputedStyle(el);
    const min = a === "height" ? cs.minHeight : cs.minWidth;
    return Math.max(px(cs[a]) || 0, px(min) || 0);
  };
  /**
   * jsdom has no layout, so a pressable that is tall because of what is inside it (a photo card) takes the
   * largest height written on itself or on anything inside it. A button with text only must say its own height.
   */
  const tall = (el: HTMLElement) => Math.max(own(el, "height"), ...Array.from(el.querySelectorAll<HTMLElement>("*")).map((d) => own(d, "height")));
  const wide = (el: HTMLElement) => own(el, "width");
  const TAPPABLE = '[role="button"], [role="tab"], [role="link"], [role="switch"], [role="checkbox"]';

  /** Rows that are tap targets by design but report their size through a child (a chip's text row, a card's pressable fills it). */
  async function tapTargets(theme: Theme, el: ReactNode, hub = true) {
    const h = await harness(theme, { hub });
    restore = h.restore;
    const { container } = render(h.wrap(el));
    return { container, h };
  }

  it("Ask: buttons, chips, links and the composer", async () => {
    params.value = { q: "Rooftop for 6 on Friday, halal, under 2k" };
    const { container } = await tapTargets("light", <AskScreen />, false);
    await screen.findByTestId("turn-done");
    const targets = Array.from(container.querySelectorAll<HTMLElement>(TAPPABLE));
    expect(targets.length).toBeGreaterThan(5);
    const small = targets.filter((t) => tall(t) < 44 || (t.getAttribute("role") === "button" && wide(t) > 0 && wide(t) < 44)).map((t) => t.getAttribute("aria-label") ?? t.textContent);
    expect(small).toEqual([]);
  });

  it("Place: back, share, save, actions, tabs and the bottom bar", async () => {
    const h = await harness("light", { hub: true });
    restore = h.restore;
    const fake = h.api as ReturnType<typeof hubFake>;
    params.value = { placeId: fake.places[0]!.id };
    const { container } = render(h.wrap(<PlaceScreen />));
    await screen.findByTestId("place");
    const targets = Array.from(container.querySelectorAll<HTMLElement>(TAPPABLE));
    expect(targets.length).toBeGreaterThan(6);
    const small = targets.filter((t) => tall(t) < 44 || (t.getAttribute("role") === "button" && wide(t) > 0 && wide(t) < 44)).map((t) => t.getAttribute("aria-label") ?? t.textContent);
    expect(small).toEqual([]);
  });

  it("Event: back, share, save, tabs and Get tickets", async () => {
    const h = await harness("light", { hub: true });
    restore = h.restore;
    const fake = h.api as ReturnType<typeof hubFake>;
    params.value = { eventId: fake.events[0]!.id };
    const { container } = render(h.wrap(<EventScreen />));
    await screen.findByTestId("event");
    const targets = Array.from(container.querySelectorAll<HTMLElement>(TAPPABLE));
    expect(targets.length).toBeGreaterThan(4);
    const small = targets.filter((t) => tall(t) < 44 || (t.getAttribute("role") === "button" && wide(t) > 0 && wide(t) < 44)).map((t) => t.getAttribute("aria-label") ?? t.textContent);
    expect(small).toEqual([]);
  });

  it("Tonight and Explore: search, filter, chips, list and map switch", async () => {
    for (const [el, ready] of [[<TonightScreen key="t" />, "Picks for you"], [<ExploreScreen key="e" />, null]] as const) {
      const h = await harness("light", { hub: true, feeds: el.key === "t" });
      restore = h.restore;
      const { container } = render(h.wrap(el));
      if (ready) await screen.findByText(ready);
      else await screen.findByTestId("explore-search");
      // The kit's plan card is one pressable over three text lines and the crew's faces (about 100 points of content);
      // jsdom cannot measure text, so it is left out here rather than counted as short.
      const targets = Array.from(container.querySelectorAll<HTMLElement>(TAPPABLE)).filter((t) => !t.closest('[data-testid="live-plan"]'));
      expect(targets.length).toBeGreaterThan(3);
      const small = targets.filter((t) => tall(t) < 44 || (t.getAttribute("role") === "button" && wide(t) > 0 && wide(t) < 44)).map((t) => t.getAttribute("aria-label") ?? t.textContent);
      expect(small).toEqual([]);
      cleanup();
      h.restore();
      restore = null;
    }
  });
});

/* ---------- 3. kit components and tokens only ---------- */

describe("re-skinned files draw from the kit only", () => {
  const SRC = join(__dirname, "..", "..");
  // The shell's files are scanned by the shell's own test (kitScan), so they are not repeated here.
  const FILES: string[] = [];
  const FOLDERS = ["features/tonight", "features/explore", "features/place", "features/event", "features/ask"];

  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) return n === "__tests__" || n === "fixture" ? [] : walk(p);
      return /\.tsx?$/.test(n) ? [p] : [];
    });
  }
  /** Screens only: files that draw. Logic files (models, ports, hub clients) hold no styles to check. */
  const files = [...FILES.map((f) => join(SRC, f)), ...FOLDERS.flatMap((f) => walk(join(SRC, f)))];
  const code = (p: string) => readFileSync(p, "utf8").split("\n").map((l) => l.replace(/\/\/.*$/, "")).join("\n");

  it("covers every screen file", () => {
    const names = files.map((f) => relative(SRC, f));
    for (const must of ["features/tonight/TonightScreen.tsx", "features/explore/ExploreScreen.tsx", "features/place/PlaceScreen.tsx", "features/event/EventScreen.tsx", "features/ask/AskScreen.tsx"]) {
      expect(names).toContain(must);
    }
  });

  it("writes no colour of its own", () => {
    const bad = files.filter((p) => /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(code(p))).map((p) => relative(SRC, p));
    expect(bad).toEqual([]);
  });

  it("writes no type size, weight or font of its own", () => {
    const bad = files.filter((p) => /\b(fontSize|fontWeight|fontFamily|lineHeight|letterSpacing)\s*:/.test(code(p))).map((p) => relative(SRC, p));
    expect(bad).toEqual([]);
  });

  it("writes no radius of its own (tokens only)", () => {
    const bad = files.filter((p) => /\bborder(Top|Bottom)?(Left|Right)?Radius\s*:\s*[\d(]/.test(code(p))).map((p) => relative(SRC, p));
    expect(bad).toEqual([]);
  });

  it("imports no old kit component (v1) for drawing", () => {
    // Screens use `@/src/ui` (kit v2 plus the few parts the kit lacks). The old package stays only in
    // `ui/index.tsx` (word helpers and icons). Logic files (`.ts`) may import its types and word helpers.
    const bridge = ["ui/index.tsx"];
    const bad = files.filter((p) => p.endsWith(".tsx") && /from "@tonightly\/ui-native"/.test(code(p)) && !bridge.some((b) => p.endsWith(b))).map((p) => relative(SRC, p));
    expect(bad).toEqual([]);
  });

  it("Trending sits one gutter in: no gutter wrapper on Explore (Today's trending is a row of its feed), only the switch is padded", () => {
    // pb3: Today draws trending as one row of the one feed (today/TodayRowsView), not as the strip.
    expect(code(join(SRC, "features/tonight/TonightScreen.tsx"))).not.toContain("<TrendingNow");
    const lines = code(join(SRC, "features/explore/ExploreScreen.tsx")).split("\n").filter((l) => l.includes("<TrendingNow"));
    expect(lines.length).toBe(1);
    expect(lines[0]).not.toMatch(/padding|space\.gutter/);
    const t = code(join(SRC, "features/explore/components/TrendingNow.tsx"));
    expect(t).toMatch(/@\/src\/ui/);
    // The one gutter padding in the strip belongs to the segmented control's wrapper.
    const pads = t.split("\n").filter((l) => /paddingHorizontal/.test(l));
    expect(pads.some((l) => /-switch/.test(l))).toBe(true);
  });
});

/* ---------- the tab bar's route mapping ---------- */

describe("tabs", () => {
  it("map the kit's keys to the app's routes and back", () => {
    expect(tabForRoute("tonight")).toBe("today");
    expect(routeForTab("today")).toBe("tonight");
    for (const r of ["explore", "plans", "activity", "me"]) expect(routeForTab(tabForRoute(r))).toBe(r);
  });
});
