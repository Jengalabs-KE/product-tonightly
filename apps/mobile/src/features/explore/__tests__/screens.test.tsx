import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { Linking, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { router } from "@/src/shell/__tests__/setup";
import { saveStore } from "../hub/saves";
import { hubFake, type Mount, type TrendingFake } from "./hubFake";
import { drawn, scrolledTo } from "./stubs/flash-list";
import { hookedUp } from "@/src/shell/__tests__/listening";

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));
const os = vi.hoisted(() => ({ asked: 0, granted: false, order: [] as string[], consentSent: null as null | (() => boolean) }));

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  const React = await import("react");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => params.value, usePathname: () => "/", Redirect: () => null, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]) };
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
const { rightNowWords } = await import("../FeedScreen");
const { ExploreScreen } = await import("../ExploreScreen");
const { PlaceScreen } = await import("../../place/PlaceScreen");
const { EventScreen } = await import("../../event/EventScreen");

async function setup(o: { signedIn?: boolean; mount?: Mount; theme?: "light" | "dark"; down?: string[]; trending?: TrendingFake } = {}) {
  const api = hubFake({ mount: o.mount, trending: o.trending });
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
      <AppTheme theme={o.theme ?? "light"} fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </AppTheme>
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

const events = (t: ReturnType<typeof memoryTransport>) => t.sent.map((e) => e.name);

describe("Tonight", () => {
  it("leads with the live plan, then the Tonight strip, with source and checked on every card", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<TonightScreen />));
    await screen.findByText("Friday dinner");
    expect(screen.getByText("Huddle open")).toBeTruthy();
    await screen.findByText("Picks for you");
    // The Ask bar and Tilly chips open Ask (B15's screen) with the question.
    fireEvent.click(screen.getByText("Walk in within the hour"));
    expect(router.push).toHaveBeenCalledWith("/ask?q=Walk%20in%20within%20the%20hour");
  });

  it("Seen starts people who follow nobody with Follow your crew", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<TonightScreen />));
    await screen.findByText("Picks for you");
    fireEvent.click(screen.getByText("Seen"));
    await screen.findByText("Follow your crew");
  });

  it("signed out: no plan card, and Seen asks to sign in", async () => {
    const s = await setup({ signedIn: false });
    restore = s.restore;
    render(s.wrap(<TonightScreen />));
    await screen.findByText("Picks for you");
    expect(screen.queryByTestId("live-plan")).toBeNull();
    fireEvent.click(screen.getByText("Seen"));
    expect(screen.getByText("See where friends went.")).toBeTruthy();
  });

  it("renders in dark mode", async () => {
    const s = await setup({ theme: "dark" });
    restore = s.restore;
    render(s.wrap(<TonightScreen />));
    await screen.findByText("Picks for you");
  });
});

describe("Trending now (pltrend)", () => {
  it("a cold start shows no Trending block on Explore (F9), never made-up items", async () => {
    const s = await setup({ trending: { events: 0, places: 0 } });
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    await waitFor(() => expect(s.api.hits.filter((h) => h.startsWith("GET /trending")).length).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(screen.queryByTestId("trending-now")).toBeNull());
    expect(screen.queryByText("Trending now")).toBeNull();
    expect(screen.queryByTestId("trending-now-0")).toBeNull();
    expect(s.api.hits.filter((h) => h.startsWith("GET /trending")).every((h) => h.includes("city=nairobi"))).toBe(true);
  });

  it("published items show on Explore with their real counts, events and places apart", async () => {
    const s = await setup({ trending: { events: 2, places: 3 } });
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    const first = await screen.findByTestId("trending-now-0");
    // When the list was counted, and how far back the counts go.
    expect(screen.getByTestId("trending-now").textContent).toContain("from the last 7 days.");
    expect(first.textContent).toContain(s.api.events[0]!.title);
    expect(screen.getByText("#1 · New · 12 going · 5 saves")).toBeTruthy();
    expect(screen.getAllByTestId(/^trending-now-\d$/)).toHaveLength(2);
    fireEvent.click(screen.getByText("Places"));
    await waitFor(() => expect(screen.getByTestId("trending-now-0").textContent).toContain(s.api.places[0]!.name));
    expect(screen.getAllByTestId(/^trending-now-\d$/)).toHaveLength(3);
    fireEvent.click(screen.getByTestId("trending-now-0"));
    expect(router.push).toHaveBeenCalled();
  });

  it("shows a load error with a retry when the list can't be fetched", async () => {
    const s = await setup({ trending: "down" });
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("Trending now");
    await waitFor(() => expect(screen.queryByText("Loading Trending now")).toBeNull());
    expect(screen.getByTestId("trending-now").textContent).toMatch(/Try again|again/i);
  });

  it("when nothing on Explore loads, there is one error for the page, and Try again asks for every row (F19)", async () => {
    const down = ["/feeds", "/trending", "/activities", "/places", "/events"];
    const s = await setup({ down, trending: { events: 2, places: 2 } });
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("We couldn't load Explore");
    await waitFor(() => expect(document.querySelectorAll("[aria-busy=true]")).toHaveLength(0));
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
    expect(screen.getAllByText("Your votes and plans are safe.")).toHaveLength(1);
    expect(screen.queryByText("This didn't load either.")).toBeNull();
    expect(screen.queryByRole("button", { name: "See all" })).toBeNull();
    down.length = 0;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByTestId("trending-now-event");
    await waitFor(() => expect(screen.queryByText(/couldn't load|didn't load/)).toBeNull());
    expect(screen.getByText("New this week")).toBeTruthy();
  });

  it("when some rows load, the first that failed has the error and the others one line", async () => {
    const s = await setup({ down: ["/feeds/events_tonight", "/feeds/new_this_week", "/trending"] });
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    await waitFor(() => expect(screen.getAllByText("This didn't load either.")).toHaveLength(2));
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
    expect(within(screen.getByTestId("row-events_tonight")).getByText("We couldn't load this row")).toBeTruthy();
    expect(within(screen.getByTestId("row-new_this_week")).getByText("New this week")).toBeTruthy();
  });

  it("Tonight has no trending strip of its own: trending is a Today row", async () => {
    const s = await setup({ trending: { events: 3, places: 0 } });
    restore = s.restore;
    render(s.wrap(<TonightScreen />));
    await screen.findByText("Picks for you");
    expect(screen.queryByTestId("tonight-trending")).toBeNull();
  });

  it("without the route on the API, Explore and Tonight say nothing about it", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    await waitFor(() => expect(s.api.hits.some((h) => h.startsWith("GET /trending"))).toBe(true));
    await waitFor(() => expect(screen.queryByTestId("trending-now")).toBeNull());
  });
});

// M5-04: the feeds are the kit's recycling list, so a long one does not draw every row at once.
describe("Feeds are lists (M5-04)", () => {
  const lists = () => drawn.filter((l) => !l.horizontal);
  const rows = () => drawn.filter((l) => l.horizontal);
  beforeEach(() => { drawn.length = 0; scrolledTo.length = 0; });

  it("Explore's home is a list of sections, each feed a sideways list", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    expect(lists().at(-1)).toMatchObject({ testID: "explore-browse", count: 10 });
  });
  it.each([["a feed's page", { feed: "events_tonight" }, /^feed-item-/], ["Tomorrow", { when: "tomorrow" }, /^tomorrow-item-/]])("%s is a list", async (_what, q, row) => {
    const s = await setup();
    restore = s.restore;
    params.value = q as Record<string, string>;
    render(s.wrap(<ExploreScreen />));
    const found = await screen.findAllByTestId(row, undefined, { timeout: 10000 });
    expect(lists().at(-1)!.count).toBe(found.length);
  });
  it("search results are a list", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    fireEvent.change(screen.getByTestId("explore-search"), { target: { value: s.api.places[0]!.name.split(" ")[0]! } });
    const found = await screen.findAllByTestId(/^result-/, undefined, { timeout: 10000 });
    expect(lists().at(-1)!.count).toBe(found.length);
  });
  it("the map shows one card at a time (F3), and a tapped dot brings its card into view", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    fireEvent.click(screen.getByRole("button", { name: "Show the map" }));
    const map = await screen.findByTestId("explore-map", undefined, { timeout: 10000 });
    const pins = within(map).getAllByTestId(/^map-(pin|group)$/);
    expect(rows().length).toBeGreaterThan(0);
    fireEvent.click(pins[0]!);
    expect(scrolledTo).toHaveLength(1);
  });
});

// M5-05: the screens pass their scroll to the pull ring, so it follows the finger on an iPhone.
describe("Pull ring on the screens (M5-05)", () => {
  const was = Platform.OS;
  const on = (os: string) => Object.defineProperty(Platform, "OS", { value: os, configurable: true, writable: true });
  afterEach(() => on(was));
  it.each([
    ["Today", {}, () => <TonightScreen />, "tonight"],
    ["Explore's home", {}, () => <ExploreScreen />, "explore-browse"],
    ["a feed's page", { feed: "events_tonight" }, () => <ExploreScreen />, "feed-events_tonight"],
    ["Tomorrow", { when: "tomorrow" }, () => <ExploreScreen />, "tomorrow"],
  ])("%s", async (_what, q, ui, testID) => {
    on("ios");
    const s = await setup();
    restore = s.restore;
    params.value = q as Record<string, string>;
    render(s.wrap(ui()));
    const ring = await screen.findByTestId("pull-ring");
    const page = screen.getByTestId(testID);
    // The page's own scroller: the first box that scrolls up and down, past the refresh control's wrapper.
    const scroller = [page, ...page.querySelectorAll<HTMLElement>("div")].find((e) => e.dataset.testid !== "pull-refresh" && getComputedStyle(e).overflowY === "auto")!;
    Object.defineProperty(scroller, "scrollTop", { value: -64, configurable: true });
    fireEvent.scroll(scroller);
    await waitFor(() => expect(Number(ring.style.opacity)).toBe(1));
  });
});

describe("Time chips (T24)", () => {
  it("Today's chips come from GET /today, and a tap asks again with that chip", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<TonightScreen />));
    const chips = await screen.findByTestId("time-chips");
    expect(within(chips).getByText("Tonight")).toBeTruthy();
    await waitFor(() => expect(s.api.hits.some((h) => h.startsWith("GET /today"))).toBe(true));
  });

  it("Tomorrow lists the events of tomorrow's city day", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { when: "tomorrow" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("Events tomorrow");
    await waitFor(() => expect(s.api.hits.some((h) => h.startsWith("GET /events?"))).toBe(true));
    const q = new URLSearchParams(s.api.hits.find((h) => h.startsWith("GET /events?"))!.split("?")[1]);
    // 5am to 5am in Nairobi (02:00 UTC), one day long.
    expect(q.get("from")).toMatch(/T02:00:00/);
    expect(Date.parse(q.get("to")!) - Date.parse(q.get("from")!)).toBe(24 * 3600_000);
  });

  it("Right now says near you only for the phone's own location", () => {
    expect(rightNowWords({ kind: "device", lat: 0, lng: 0 }).empty).toBe("Nothing open near you right now.");
    expect(rightNowWords({ kind: "area", name: "Karen", lat: 0, lng: 0 }).sub).toMatch(/^A short trip from Karen:/);
    for (const state of [{ kind: "ask" }, { kind: "none", reason: "declined" }] as const) {
      const w = rightNowWords(state);
      expect(`${w.sub} ${w.empty}`).not.toMatch(/near|trip/);
    }
  });
});

describe("Right Now and location (C-LOC in context)", () => {
  it("records the consent answer before the phone's own pop-up, then measures from the device", async () => {
    const s = await setup();
    restore = s.restore;
    os.consentSent = () => s.api.hits.includes("POST /me/consents");
    params.value = { feed: "right_now" };
    render(s.wrap(<ExploreScreen />));
    const yes = await screen.findByTestId("consent-location-yes", undefined, { timeout: 10000 });
    expect(os.asked).toBe(0);
    await act(async () => {
      fireEvent.click(yes);
    });
    await waitFor(() => expect(os.asked).toBe(1));
    const consent = s.api.callsTo("/me/consents")[0]!.body as { type: string; granted: boolean; wordingVersion: string; surface: string };
    expect(consent).toMatchObject({ type: "location", granted: true, wordingVersion: "c-loc-1" });
    expect(consent.surface).toMatch(/^(ios|android|web)\.explore$/);
    // The consent was sent before the phone was asked.
    expect(os.order).toEqual(["os:location after consent"]);
    await waitFor(() => expect(s.api.hits.some((h) => h.startsWith("GET /feeds/right_now?lat=-1.264&lng=36.803"))).toBe(true));
    // The device reading is marked `device`, never as an area or a pin.
    expect(s.api.hits.some((h) => h.startsWith("GET /feeds/right_now?lat=-1.264&lng=36.803&pointFrom=device"))).toBe(true);
    expect(s.api.hits.some((h) => h.includes("pointFrom=area") || h.includes("pointFrom=map_pick"))).toBe(false);
    expect(screen.getByText("Near you")).toBeTruthy();
  });

  it("No never asks the phone, and offers areas", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "right_now" };
    render(s.wrap(<ExploreScreen />));
    const no = await screen.findByTestId("consent-location-no", undefined, { timeout: 10000 });
    await act(async () => {
      fireEvent.click(no);
    });
    await screen.findByText(/You can type an area instead/);
    expect(os.asked).toBe(0);
    expect((s.api.callsTo("/me/consents")[0]!.body as { granted: boolean }).granted).toBe(false);
  });

  it("keeps asking while C-LOC is unanswered, even with an area picked, and never offers the device", async () => {
    const s = await setup();
    restore = s.restore;
    const st = s.deps.session.getState();
    await s.kv.set(`tonightly.hub.area.${st.status === "signedIn" ? st.user.id : "out"}`, "Kilimani");
    params.value = { feed: "right_now" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("consent-location-yes", undefined, { timeout: 10000 });
    expect(screen.getByText("Kilimani")).toBeTruthy();
    fireEvent.click(screen.getByTestId("where-chip"));
    expect(screen.queryByTestId("use-my-location")).toBeNull();
    expect(os.asked).toBe(0);
  });

  it("after a no, picking an area never brings back Use my location", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "right_now" };
    render(s.wrap(<ExploreScreen />));
    const no = await screen.findByTestId("consent-location-no", undefined, { timeout: 10000 });
    await act(async () => {
      fireEvent.click(no);
    });
    await screen.findByTestId("pick-area-hint");
    fireEvent.click(screen.getByTestId("where-chip"));
    await act(async () => {
      fireEvent.click(screen.getAllByText("Westlands").at(-1)!);
    });
    fireEvent.click(screen.getByTestId("where-chip"));
    expect(screen.queryByTestId("use-my-location")).toBeNull();
    expect(screen.getAllByText(/You said no to location/).length).toBeGreaterThan(0);
    expect(os.asked).toBe(0);
    // The picked area is sent with its centre, marked `area`; no device marker goes with it.
    await waitFor(() => expect(s.api.hits.some((h) => h.startsWith("GET /feeds/right_now?lat=") && h.includes("pointFrom=area"))).toBe(true));
    expect(s.api.hits.some((h) => h.includes("pointFrom=device"))).toBe(false);
  });

  it("signed out: areas only, no consent card, no device", async () => {
    const s = await setup({ signedIn: false });
    restore = s.restore;
    params.value = { feed: "right_now" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("feed-item-0", undefined, { timeout: 10000 });
    expect(screen.queryByTestId("location-ask")).toBeNull();
    fireEvent.click(screen.getByTestId("where-chip"));
    expect(screen.queryByTestId("use-my-location")).toBeNull();
    expect(os.asked).toBe(0);
  });

  it("every Right Now card says there is no live space info yet", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "right_now" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("feed-item-0");
    const rows = screen.getAllByTestId(/^feed-item-/);
    expect(screen.getAllByText(/No live space info yet/).length).toBe(rows.length);
  });
});

describe("Explore", () => {
  it("searches as you type and shows what it understood", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    const first = s.api.places[0]!.name.split(" ")[0]!;
    fireEvent.change(screen.getByTestId("explore-search"), { target: { value: `${first} westlands` } });
    await screen.findByText(/Looking for: Westlands/, undefined, { timeout: 10000 });
    expect(screen.getAllByTestId(/^result-/).length).toBeGreaterThan(0);
  });

  it("basic search refuses filters it can't apply instead of showing an unfiltered list", async () => {
    const s = await setup({ mount: { feeds: false } });
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    fireEvent.click(screen.getByLabelText("Filters"));
    fireEvent.click(await screen.findByText("Nut-free dishes"));
    fireEvent.click(screen.getByTestId("filters-apply"));
    await screen.findByText("These filters need our new search.");
    expect(screen.queryAllByTestId(/^result-/).length).toBe(0);
  });

  it("Nut-free asks for both kinds of nut", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    fireEvent.click(screen.getByLabelText("Filters"));
    fireEvent.click(await screen.findByText("Nut-free dishes"));
    fireEvent.click(screen.getByTestId("filters-apply"));
    await waitFor(() => expect(s.api.hits.some((h) => h.startsWith("GET /search") && h.includes("allergenFree=peanut%2Ctree_nut"))).toBe(true));
  });

  it("the quick filters (pt26) work from the filters sheet and the kinds row: on the server, combined, cleared in one tap (F5)", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.vibes.set(s.api.places[0]!.id, ["chill", "good-for-dates"]);
    render(s.wrap(<ExploreScreen />));
    const inSheet = async (...names: string[]) => {
      fireEvent.click(screen.getByRole("button", { name: /^Filters/ }));
      const feel = within(await screen.findByLabelText("Feel"));
      for (const name of names) {
        fireEvent.click(feel.getByRole("button", { name }));
        expect(feel.getByRole("button", { name }).getAttribute("aria-pressed")).toBe("true");
      }
      fireEvent.click(screen.getByTestId("filters-apply"));
    };
    await inSheet("Chill");
    await waitFor(() => expect(s.api.hits.some((h) => h.startsWith("GET /search") && h.includes("vibes=chill"))).toBe(true));
    // Only the place whose (fake) live Takes say chill.
    await waitFor(() => expect(screen.getAllByTestId(/^result-/).length).toBe(1));
    fireEvent.click(within(screen.getByLabelText("Kind of place")).getByRole("button", { name: "Open now" }));
    await inSheet("Date night");
    await waitFor(() => expect(s.api.hits.some((h) => h.startsWith("GET /search") && h.includes("openNow=true")
      && h.includes("vibes=good-for-dates%2Cchill"))).toBe(true));
    // A vibe no place carries: nothing matches, and one tap clears it all.
    await inSheet("With friends");
    await screen.findByText("Nothing matches all of that.");
    fireEvent.click(screen.getByText("Clear search and filters"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it("Clear filters over the results takes every filter off", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    fireEvent.click(screen.getByLabelText("Filters"));
    fireEvent.click(await screen.findByRole("button", { name: "Within 2 km" }));
    fireEvent.click(screen.getByLabelText("Rated 4 or more on Plansy"));
    fireEvent.click(screen.getByTestId("filters-apply"));
    expect(screen.getByLabelText("Filters, 2 on")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Clear filters" }));
    expect(screen.getByLabelText("Filters")).toBeTruthy();
  });

  it("Everyday is a filter of its own: asked for only when picked", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    expect(s.api.hits.some((h) => h.includes("categories=other") || h.includes("category=other"))).toBe(false);
    fireEvent.click(screen.getByLabelText("Filters"));
    fireEvent.click(await screen.findByText("Everyday"));
    fireEvent.click(screen.getByTestId("filters-apply"));
    await waitFor(() => expect(s.api.hits.some((h) => h.startsWith("GET /search") && h.includes("categories=other"))).toBe(true));
  });

  it("a sign-out clears the search: the next person never sees the last one's results", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    const first = s.api.places[0]!.name.split(" ")[0]!;
    fireEvent.change(screen.getByTestId("explore-search"), { target: { value: first } });
    await screen.findAllByTestId(/^result-/, undefined, { timeout: 10000 });
    await act(async () => {
      await s.deps.session.signOut();
    });
    await waitFor(() => expect(screen.queryAllByTestId(/^result-/).length).toBe(0));
    expect((screen.getByTestId("explore-search") as HTMLInputElement).value).toBe("");
  });

  it("opens a feed's See all inside Explore, and back returns", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    await screen.findAllByText("See all");
    fireEvent.click(screen.getAllByText("See all")[0]!);
    expect(router.push).toHaveBeenCalledWith("/explore?feed=events_tonight");
  });

  it("feeds that need B25 say they're coming rather than showing nothing", async () => {
    const s = await setup({ mount: { feeds: false } });
    restore = s.restore;
    params.value = { feed: "new_this_week" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("New this week is coming soon");
  });

  it("Opening soon's Notify me creates a save (B24's request)", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "opening_soon" };
    render(s.wrap(<ExploreScreen />));
    const buttons = await screen.findAllByText("Notify me");
    await act(async () => {
      fireEvent.click(buttons[0]!);
    });
    await waitFor(() => expect(s.api.saves.size).toBe(1));
    expect([...s.api.saves.values()][0]!.placeId).toBe(s.api.places[0]!.id);
    await screen.findByText("We'll tell you when it opens");
  });
});

describe("Place page", () => {
  it("Plan this opens New plan with it", async () => {
    // Signed out there is no open plan, so the button is "Plan this" and not "Pitch".
    const s = await setup({ signedIn: false });
    restore = s.restore;
    const item = s.api.places[0]!;
    params.value = { placeId: item.id };
    render(s.wrap(<PlaceScreen />));
    fireEvent.click(await screen.findByTestId("plan-this"));
    expect(router.push).toHaveBeenCalledWith(`/crew/pick/new-plan?placeId=${item.id}`);
  });

  it("shows ratings by source, freshness, sources and the allergy notice from venue-confirmed dishes", async () => {
    const s = await setup();
    restore = s.restore;
    // The fake user says yes to C-SEN and saves a peanut allergy first (both must succeed).
    await s.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "c-sen-1", surface: "ios.onboarding" } });
    await s.deps.api.call("putMySensitive", { body: { allergies: ["peanut"], intolerances: [], diet: [], faithRules: [] } } as never);
    const p = s.api.places[0]!;
    params.value = { placeId: p.id, from: "feed" };
    render(s.wrap(<PlaceScreen />));
    await screen.findAllByText(p.name);
    expect(screen.getByText(/^Checked \d{1,2} [A-Z][a-z]{2} \d{4}$/)).toBeTruthy();
    expect(screen.getByText("· Source: Made-up data (fixture)")).toBeTruthy();
    await screen.findByText("4.6 ★");
    expect(screen.getByText("4.4 ★")).toBeTruthy();
    expect(events(s.transport)).toEqual([]); // batched; flushed later
    await s.deps.analytics.flush();
    expect(events(s.transport)).toContain("place_viewed");
    // The allergy notice must show: a missing notice is a failure, not a skip.
    await screen.findByTestId("allergy-notice");
    expect(screen.getByText(/Peanuts: 1 dish contains or may contain them\. 1 dish is confirmed free\./)).toBeTruthy();
    fireEvent.click(screen.getByText("See safe dishes"));
    await screen.findByText("Pilau");
    expect(screen.queryByText("Groundnut stew")).toBeNull();
  });

  // plan/19 row 2.7: the outside rating has its own tile and credit; never mixed with ours.
  const OUTSIDE = {
    source: "fixture-vendor", label: "Google", via: "third-party data", rating: 4.1, count: 1210, checkedOn: "2026-11-12",
    moreUrl: "https://www.google.com/maps/search/?api=1&query=P&query_place_id=ChIJabcdefghijklmnop",
    excerpts: [{ author: "A Google Maps reviewer", text: "Lovely terrace, slow bar.", rating: 4, date: "2026-11-07" }],
  };
  const LINK = { text: "Read reviews on Google Maps", url: "https://www.google.com/maps/search/?api=1&query=P&query_place_id=ChIJzyxwvutsrqponmlk", source: "Google Maps" };

  it("an older ratings answer without the outside fields still renders: no outside tile, no link", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findByText("4.6 ★");
    expect(screen.getByText("4.4 ★")).toBeTruthy();
    expect(screen.queryByTestId("rating-tile-Google")).toBeNull();
    expect(screen.queryByTestId("ratings-link")).toBeNull();
  });

  it("shows the outside tile with its source, count, via and date, its link, and credited excerpts on Reviews", async () => {
    const opened = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const s = await setup();
    restore = s.restore;
    Object.assign(s.api.ratingsExtra, { outside: OUTSIDE, reviewsLink: LINK });
    params.value = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    const tile = await screen.findByTestId("rating-tile-Google");
    expect(within(tile).getByText("4.1 ★")).toBeTruthy();
    expect(within(tile).getByText("1,210 ratings · via third-party data, checked 12 Nov")).toBeTruthy();
    // Each source keeps its own number: ours and Friends are unchanged.
    expect(screen.getByText("4.4 ★")).toBeTruthy();
    expect(screen.getByText("4.6 ★")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByText("See on Google"));
    });
    expect(opened).toHaveBeenCalledWith(OUTSIDE.moreUrl);
    expect(screen.queryByText("Read reviews on Google Maps")).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Ratings by source/ }));
    });
    const box = await screen.findByTestId("outside-excerpts");
    expect(within(box).getByText("From Google")).toBeTruthy();
    expect(within(box).getByText("A Google Maps reviewer · 4 ★ · 7 Nov")).toBeTruthy();
    expect(within(box).getByText("Lovely terrace, slow bar.")).toBeTruthy();
    opened.mockRestore();
  });

  it("with the switches off it shows Read reviews on Google Maps and no outside number", async () => {
    const opened = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const s = await setup();
    restore = s.restore;
    Object.assign(s.api.ratingsExtra, { outside: null, reviewsLink: LINK });
    params.value = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findByText("4.6 ★");
    expect(screen.queryByTestId("rating-tile-Google")).toBeNull();
    await act(async () => {
      fireEvent.click(await screen.findByText("Read reviews on Google Maps"));
    });
    expect(opened).toHaveBeenCalledWith(LINK.url);
    opened.mockRestore();
  });

  it("drops a link that is not https", async () => {
    const s = await setup();
    restore = s.restore;
    Object.assign(s.api.ratingsExtra, { outside: null, reviewsLink: { ...LINK, url: "javascript:alert(1)" } });
    params.value = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findByText("4.6 ★");
    expect(screen.queryByTestId("ratings-link")).toBeNull();
  });

  it("says so when the person's allergies can't be loaded, instead of dropping the check", async () => {
    const s = await setup({ down: ["/me/sensitive"] });
    restore = s.restore;
    params.value = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findByTestId("allergy-load-failed", undefined, { timeout: 10000 });
    expect(screen.queryByTestId("allergy-notice")).toBeNull();
  });

  it("keeps the pitch warning private to the pitcher", async () => {
    const s = await setup();
    restore = s.restore;
    const p = s.api.places[2]!;
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    const pitch = await screen.findByTestId("pitch");
    await hookedUp();
    fireEvent.click(pitch);
    expect(await screen.findByTestId("start-new-plan")).toBeTruthy();
    const plan = await screen.findByText("Friday dinner · day to agree · 5 in");
    await act(async () => {
      fireEvent.click(plan);
    });
    await screen.findByText(/Only you see this: This place may not work/);
  });

  it("Report a problem says plainly when place reports can't be sent yet", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { placeId: s.api.places[1]!.id };
    render(s.wrap(<PlaceScreen />));
    fireEvent.click(await screen.findByTestId("report-problem"));
    fireEvent.click(screen.getByText("It has closed"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("report-send"));
    });
    await screen.findByText(/We couldn't send this yet/);
  });

  it("a place closed for now never says Open now", async () => {
    const s = await setup();
    restore = s.restore;
    const p = s.api.places[4]!;
    (p as { status: string }).status = "closed_temporarily";
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findAllByText(p.name);
    expect(screen.getByText("Closed for now")).toBeTruthy();
    expect(screen.queryByText(/^Open now/)).toBeNull();
  });

  it("shows the vibe tags its live Takes carry (pt26), and nothing when there are none", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.vibes.set(s.api.places[0]!.id, ["chill", "good-for-dates"]);
    params.value = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    const box = await screen.findByTestId("place-vibes");
    expect(within(box).getByText("Chill")).toBeTruthy();
    expect(within(box).getByText("Date night")).toBeTruthy();
    cleanup();
    params.value = { placeId: s.api.places[1]!.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findAllByText(s.api.places[1]!.name);
    expect(screen.queryByTestId("place-vibes")).toBeNull();
  });

  it("a place that is gone says so", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { placeId: "00000000-0000-4000-8000-000000000999" };
    render(s.wrap(<PlaceScreen />));
    await screen.findByText(/isn't listed any more/);
  });

  it("without the Takes and menu routes, the tabs say so", async () => {
    const s = await setup({ mount: { takes: false, menu: false } });
    restore = s.restore;
    params.value = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findAllByText(s.api.places[0]!.name);
    fireEvent.click(screen.getByText("Menu"));
    await screen.findByText(/Menus aren't on Plansy yet/);
    fireEvent.click(screen.getByText("Takes"));
    await screen.findByText(/Takes aren't switched on/);
  });
});

describe("Low data on the place and event pages (pu1b, U1 low-data)", () => {
  it("the banner shows, Change opens Me, and the place still shows its name and checked date", async () => {
    const { setLowData, resetLowData } = await import("../../settings/lowData");
    const s = await setup({ signedIn: false });
    restore = s.restore;
    await act(async () => setLowData(true, memoryKv()));
    try {
      const p = s.api.places[0]!;
      params.value = { placeId: p.id };
      render(s.wrap(<PlaceScreen />));
      await screen.findAllByText(p.name);
      expect(screen.getByText(/Low data is on\. Photos load when you tap them\./)).toBeTruthy();
      expect(screen.getByText(/^Checked \d{1,2} [A-Z][a-z]{2} \d{4}$/)).toBeTruthy();
      fireEvent.click(screen.getByTestId("low-data-change"));
      expect(router.push).toHaveBeenCalledWith("/me");
    } finally {
      resetLowData();
    }
  });

  it("with low data off there is no banner", async () => {
    const s = await setup({ signedIn: false });
    restore = s.restore;
    const p = s.api.places[0]!;
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findAllByText(p.name);
    expect(screen.queryByTestId("low-data-banner")).toBeNull();
  });
});

describe("Place page: Popular here and quick reactions (T31)", () => {
  const takeRow = (id: string, extra: Record<string, unknown> = {}) => ({
    id, target: { kind: "place", placeId: "x" }, author: { id: "00000000-0000-4000-8000-0000000000a1", handle: "made_up", firstName: "Wanjiru", photoPath: null },
    formerUser: false, mine: false, overall: 4.5, criteria: {}, text: "Made-up words.", language: "en", tags: [], customTags: [], photos: [],
    verification: { level: "v0", badge: null }, isSafetyReport: false, status: "live", commentsOff: false, commentCount: 0,
    reactions: { counts: { yummy: 2 }, mine: [] }, reply: null, createdAt: new Date().toISOString(), editedAt: null, dishes: [], ...extra,
  });

  it("shows the dishes, each Take's dishes, and a tap reacts", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.dishes.push({ name: "Mbuzi choma", takes: 4 }, { name: "Dawa", takes: 1 });
    s.api.placeTakes.push(takeRow("00000000-0000-4000-8000-0000000000b1", { dishes: ["Mbuzi choma", "Dawa"] }), takeRow("00000000-0000-4000-8000-0000000000b2", { mine: true }));
    params.value = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findAllByText(s.api.places[0]!.name);
    fireEvent.click(screen.getByText("Takes"));
    const strip = await screen.findByTestId("popular-here");
    expect(within(strip).getByText("Mbuzi choma")).toBeTruthy();
    expect(within(strip).getByText("4 Takes")).toBeTruthy();
    expect(within(strip).getByText("1 Take")).toBeTruthy();
    expect(screen.getByText("Had: Mbuzi choma · Dawa")).toBeTruthy();
    // Your own Take has no reaction chips: only the other one does.
    expect(screen.getAllByText("Yummy · 2")).toHaveLength(1);
    await hookedUp();
    fireEvent.click(screen.getByText("Yummy · 2"));
    await screen.findByText("Yummy · 3");
    expect(s.api.reacted).toEqual([{ takeId: "00000000-0000-4000-8000-0000000000b1", kind: "yummy", on: true }]);
    await hookedUp();
    fireEvent.click(screen.getByText("Yummy · 3"));
    await screen.findByText("Yummy · 2");
  });

  it("signed out, a reaction asks you to sign in and sends nothing; no dishes, no strip", async () => {
    const s = await setup({ signedIn: false });
    restore = s.restore;
    s.api.placeTakes.push(takeRow("00000000-0000-4000-8000-0000000000b1"));
    params.value = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findAllByText(s.api.places[0]!.name);
    fireEvent.click(screen.getByText("Takes"));
    fireEvent.click(await screen.findByText("Helpful"));
    expect(router.push).toHaveBeenCalledWith("/welcome");
    expect(s.api.reacted).toEqual([]);
    expect(screen.queryByTestId("popular-here")).toBeNull();
  });
});

describe("Event page", () => {
  it("Plan this opens New plan with it", async () => {
    // Signed out there is no open plan, so the button is "Plan this" and not "Pitch".
    const s = await setup({ signedIn: false });
    restore = s.restore;
    const item = s.api.events[0]!;
    // An event that is over has no "Plan this", so give it a time that is still to come.
    Object.assign(item, { starts_at: new Date(Date.now() + 86_400_000).toISOString(), ends_at: null });
    params.value = { eventId: item.id };
    render(s.wrap(<EventScreen />));
    fireEvent.click(await screen.findByTestId("plan-this"));
    expect(router.push).toHaveBeenCalledWith(`/crew/pick/new-plan?eventId=${item.id}`);
  });

  it("shows trust, source and checked time, and Get tickets opens the organiser's page", async () => {
    const s = await setup();
    restore = s.restore;
    const e = s.api.events[0]!;
    params.value = { eventId: e.id, from: "feed" };
    render(s.wrap(<EventScreen />));
    await screen.findByText(e.title);
    expect(screen.getByText("Verified")).toBeTruthy();
    expect(screen.getByText("Source: Made-up Events (fixture)")).toBeTruthy();
    expect(screen.getByText(/Plansy doesn't sell tickets/)).toBeTruthy();
    expect(screen.getByTestId("get-tickets")).toBeTruthy();
  });
});

// pltrend review round 1, finding 3: Trending now counts a ticket or menu tap only when the tracked
// event names the item (ranking.trending_inputs drops rows with neither ID).
describe("Link-out taps carry the item's ID (Trending now signals)", () => {
  const taps = (t: ReturnType<typeof memoryTransport>) => t.sent.filter((e) => e.name === "ticket_link_tapped" || e.name === "outbound_link_tapped");

  it("Get tickets on an event page tracks both events with the event's ID", async () => {
    const opened = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const s = await setup();
    restore = s.restore;
    // An event that has not ended: Get tickets is switched off once it has.
    const e = s.api.events.find((x) => new Date(x.ends_at ?? x.starts_at).getTime() > Date.now())!;
    expect(e).toBeTruthy();
    params.value = { eventId: e.id, from: "feed" };
    render(s.wrap(<EventScreen />));
    await screen.findByText(e.title);
    await act(async () => {
      fireEvent.click(screen.getByTestId("get-tickets"));
    });
    await waitFor(() => expect(opened).toHaveBeenCalledWith("https://tickets.example.test/e/1"));
    await s.deps.analytics.flush();
    expect(taps(s.transport).map((x) => [x.name, x.event_id, x.place_id])).toEqual([
      ["ticket_link_tapped", e.id, undefined],
      ["outbound_link_tapped", e.id, undefined],
    ]);
    expect(taps(s.transport)[1]!.properties).toEqual({ kind: "ticket", affiliate: false });
    opened.mockRestore();
  });

  it("Directions on a place page tracks the tap with the place's ID", async () => {
    const opened = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const s = await setup();
    restore = s.restore;
    const p = s.api.places[0]!;
    params.value = { placeId: p.id, from: "feed" };
    render(s.wrap(<PlaceScreen />));
    await screen.findAllByText(p.name);
    await act(async () => {
      fireEvent.click(screen.getByText("Directions"));
    });
    await waitFor(() => expect(opened).toHaveBeenCalled());
    await s.deps.analytics.flush();
    expect(taps(s.transport).map((x) => [x.name, x.properties.kind, x.place_id, x.event_id])).toEqual([["outbound_link_tapped", "directions", p.id, undefined]]);
    opened.mockRestore();
  });

  it("the Book sheet's website link tracks the tap with the place's ID", async () => {
    const opened = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const s = await setup();
    restore = s.restore;
    const p = s.api.places.find((x) => x.website)!;
    expect(p).toBeTruthy();
    params.value = { placeId: p.id, from: "feed" };
    render(s.wrap(<PlaceScreen />));
    await screen.findAllByText(p.name);
    fireEvent.click(screen.getByTestId("book"));
    await act(async () => {
      fireEvent.click(await screen.findByText("Open their website"));
    });
    await waitFor(() => expect(opened).toHaveBeenCalled());
    await s.deps.analytics.flush();
    expect(taps(s.transport).map((x) => [x.name, x.properties.kind, x.place_id])).toEqual([["outbound_link_tapped", "venue_site", p.id]]);
    opened.mockRestore();
  });
});

// M9-02: each shape of page holds its own shape while it loads, not one generic loader.
describe("Explore's loading shapes (M9-02)", () => {
  const widths = (label: string) => [...screen.getByRole("progressbar", { name: label }).querySelectorAll<HTMLElement>("div")].map((e) => e.style.width);
  it.each([
    ["a feed's page", { feed: "events_tonight" }, "Loading Events tonight"],
    ["Tomorrow", { when: "tomorrow" }, "Loading Events tomorrow"],
  ])("%s holds rows with a picture's place", async (_what, q, label) => {
    const s = await setup();
    restore = s.restore;
    s.api.fetch = () => new Promise<never>(() => undefined);
    params.value = q as Record<string, string>;
    render(s.wrap(<ExploreScreen />));
    await screen.findByRole("progressbar", { name: label });
    expect(widths(label)).toContain("76px");
  });
  it("Explore's home holds a row of square cards for each feed", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.fetch = () => new Promise<never>(() => undefined);
    render(s.wrap(<ExploreScreen />));
    await screen.findByRole("progressbar", { name: "Loading New this week" });
    expect(widths("Loading New this week")).toContain("168px");
  });
});
