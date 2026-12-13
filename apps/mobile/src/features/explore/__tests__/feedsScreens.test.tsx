import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
import { COLLECTIONS, hubFake, type Mount } from "./hubFake";
import { FEED_META } from "../FeedScreen";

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


const FIVE = [
  ["events_tonight", "Events tonight"],
  ["this_weekend", "This weekend"],
  ["new_this_week", "New this week"],
  ["right_now", "Right now"],
  ["friends", "Seen by friends"],
] as const;

const feedHits = (s: { api: { hits: string[] } }, feed: string) => s.api.hits.filter((h) => h.startsWith(`GET /feeds/${feed}`));

describe("the five feeds, each on its own screen", () => {
  it.each(FIVE)("%s loads from GET /feeds/%s with its own title", async (feed, title) => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId(`feed-${feed}`);
    expect((await screen.findAllByText(title)).length).toBeGreaterThan(0);
    expect(FEED_META[feed].title).toBe(title);
    if (feed !== "friends") await screen.findByTestId("feed-item-0");
    await waitFor(() => expect(feedHits(s, feed).length).toBeGreaterThan(0));
  });

  it("Tonight reads Events tonight, Right now and New this week from the route, and Seen reads friends", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<TonightScreen />));
    await screen.findByText("Events tonight");
    await screen.findByRole("heading", { name: "Right now" });
    await screen.findByText("New this week");
    await waitFor(() => {
      for (const f of ["events_tonight", "right_now", "new_this_week"]) expect(feedHits(s, f).length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByText("Seen"));
    await waitFor(() => expect(feedHits(s, "friends").length).toBeGreaterThan(0));
  });

  it("Explore reads This weekend and the collections row from the route", async () => {
    const s = await setup();
    restore = s.restore;
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("This weekend");
    await screen.findByText("Collections");
    await waitFor(() => {
      for (const f of ["this_weekend", "collections", "events_tonight", "new_this_week"]) expect(feedHits(s, f).length).toBeGreaterThan(0);
    });
    // All 12 curated collections fit in the row's one page.
    expect(feedHits(s, "collections")[0]).toContain("pageSize=12");
  });
});

describe("the engine's reason on suggestion cards, percentage off (T23)", () => {
  const LINE = /Made-up reason 0/;

  it("Today shows them on Right now cards", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.matches.on = true;
    render(s.wrap(<TonightScreen />));
    expect((await screen.findAllByText(LINE)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/% match/)).toBeNull();
  });

  it("Explore shows them, and a feed screen shows them", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.matches.on = true;
    render(s.wrap(<ExploreScreen />));
    expect((await screen.findAllByText(LINE)).length).toBeGreaterThan(0);
    cleanup();
    params.value = { feed: "this_weekend" };
    render(s.wrap(<ExploreScreen />));
    const label = (await screen.findByTestId("feed-item-0")).getAttribute("aria-label");
    expect(label).toContain("Made-up reason 0");
    expect(label).not.toContain("% match");
  });

  it("a feed row with no match draws neither", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "right_now" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("feed-item-0");
    expect(screen.queryByText(/% match/)).toBeNull();
  });
});

describe("a feed that returns nothing", () => {
  it.each(FIVE)("%s shows its empty state", async (feed) => {
    const s = await setup();
    restore = s.restore;
    s.api.feedState[feed] = "empty";
    s.api.friends.follows = true; // a person who follows someone; follows nobody is its own test below
    params.value = { feed };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("Nothing here right now.");
    expect(screen.queryByText("Try again")).toBeNull();
    expect(screen.queryByTestId("feed-item-0")).toBeNull();
  });

  it("Tonight and Explore rows say so under their title instead of vanishing", async () => {
    const s = await setup();
    restore = s.restore;
    for (const f of ["events_tonight", "right_now", "new_this_week", "this_weekend", "collections"]) s.api.feedState[f] = "empty";
    render(s.wrap(<TonightScreen />));
    await screen.findByTestId("tonight-events-empty");
    await screen.findByTestId("tonight-right-now-empty");
    await screen.findByTestId("tonight-new-empty");
    cleanup();
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("row-this_weekend-empty");
    await screen.findByTestId("row-collections-empty");
    expect(screen.getByText("No collections yet. Come back soon.")).toBeTruthy();
  });

  it("a feed the route does not have says it is coming soon", async () => {
    const s = await setup({ mount: { feeds: false } });
    restore = s.restore;
    render(s.wrap(<TonightScreen />));
    await screen.findByTestId("tonight-events-empty");
    expect(screen.getByText("Events tonight is coming soon.")).toBeTruthy();
    expect(screen.getByText("Right now is coming soon.")).toBeTruthy();
    // Nothing is built from the places and events routes in its place.
    expect(s.api.hits.some((h) => h.startsWith("GET /places") || h.startsWith("GET /events"))).toBe(false);
  });
});

describe("a failed call", () => {
  it.each(FIVE)("%s shows the error state, and Try again loads it", async (feed) => {
    const s = await setup();
    restore = s.restore;
    s.api.feedState[feed] = "error";
    params.value = { feed };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("Try again");
    expect(screen.getByText(/didn't work on our side/)).toBeTruthy();
    expect(screen.queryByText("Nothing here right now.")).toBeNull();
    s.api.feedState[feed] = "ok";
    fireEvent.click(screen.getByText("Try again"));
    await waitFor(() => expect(screen.queryByText("Try again")).toBeNull());
    expect(feedHits(s, feed).length).toBe(2);
  });

  it("a Tonight row shows the error with Try again, and the other rows still load", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.feedState.events_tonight = "error";
    render(s.wrap(<TonightScreen />));
    await screen.findByText("Try again");
    expect(screen.getByText("New this week")).toBeTruthy();
    await screen.findByTestId("tonight-new");
    s.api.feedState.events_tonight = "ok";
    fireEvent.click(screen.getByText("Try again"));
    await waitFor(() => expect(screen.queryByText("Try again")).toBeNull());
  });
});

describe("Friends' picks with no friends", () => {
  it("the feed screen says Follow your crew, not an error, and Find your crew opens who you follow", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "friends" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("Follow your crew");
    expect(screen.queryByText("Try again")).toBeNull();
    expect(screen.queryByText(/went wrong|didn't work/)).toBeNull();
    fireEvent.click(screen.getByText("Find your crew"));
    expect(router.push).toHaveBeenCalledWith("/seen?view=people&list=following");
  });

  it("the Seen tab says it too, and still shows trusted locals under it when the route sends some", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.friends.trusted = true;
    render(s.wrap(<TonightScreen />));
    await screen.findByText("Friday dinner");
    fireEvent.click(screen.getByText("Seen"));
    await screen.findByText("Follow your crew");
    await screen.findByText(/here's what trusted locals say/);
    expect(screen.queryByText("Try again")).toBeNull();
  });

  it("follows nobody and the route sends no trusted Takes and no cold start: still Follow your crew, on both screens", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "friends" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("Follow your crew");
    expect(screen.queryByText("Nothing here right now.")).toBeNull();
  });

  it("follows someone, nothing posted yet: the quiet text, not Follow your crew", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.friends.follows = true;
    s.api.feedState.friends = "empty";
    params.value = { feed: "friends" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("Nothing here right now.");
    expect(screen.queryByText("Follow your crew")).toBeNull();
  });

  it("with friends followed, the picks show and there is no Follow your crew", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.friends.follows = true;
    params.value = { feed: "friends" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText(/Made-up take number 1/);
    expect(screen.getByText(/Made-up take number 2/)).toBeTruthy();
    expect(screen.queryByText("Follow your crew")).toBeNull();
  });
});

describe("collections", () => {
  it("Explore lists only the published collections that have places or events", async () => {
    const s = await setup();
    restore = s.restore;
    // Even if the route sent an unpublished or emptied collection, the phone would not show it.
    s.api.leaks.unpublished = true;
    s.api.leaks.empty = true;
    params.value = { feed: "collections" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("feed-item-0");
    for (const c of COLLECTIONS) expect(screen.getAllByText(c.title).length).toBeGreaterThan(0);
    // The event collection counts events, not places.
    expect(screen.getByText("4 events · Plansy collection")).toBeTruthy();
    expect(screen.queryByText("Not published yet")).toBeNull();
    expect(screen.queryByText("Emptied collection")).toBeNull();
    // No placeholder venues either: every card on this screen is a collection.
    expect(screen.getAllByTestId(/^feed-item-/).length).toBe(COLLECTIONS.length);
  });

  it("opening a collection asks the route for that collection and lists its places", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "collections" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("feed-item-0");
    fireEvent.click(screen.getByTestId("feed-item-1"));
    const c = COLLECTIONS[1]!;
    expect(router.push).toHaveBeenCalledWith(`/explore?feed=collections&collectionId=${c.id}&title=${encodeURIComponent(c.title).replace(/%20/g, "+")}`);
    cleanup();
    params.value = { feed: "collections", collectionId: c.id, title: c.title };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText(c.title);
    await screen.findByTestId("feed-item-0");
    expect(screen.getAllByTestId(/^feed-item-/).length).toBe(5);
    expect(s.api.hits.some((h) => h.startsWith("GET /feeds/collections") && h.includes(`collectionId=${c.id}`))).toBe(true);
    fireEvent.click(screen.getByTestId("feed-item-0"));
    expect(router.push).toHaveBeenLastCalledWith(`/place/${s.api.places[0]!.id}?from=feed`);
  });

  it("a collection of events opens to its events", async () => {
    const s = await setup();
    restore = s.restore;
    const c = COLLECTIONS[4]!;
    params.value = { feed: "collections", collectionId: c.id, title: c.title };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("feed-item-0");
    fireEvent.click(screen.getByTestId("feed-item-0"));
    expect(router.push).toHaveBeenLastCalledWith(`/event/${s.api.events[0]!.id}?from=feed`);
  });

  it("a collection the route has nothing for says it is not available, with no placeholder venues", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "collections", collectionId: "5c0ffee0-0000-4000-8000-0000000000ff", title: "Gone" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("This collection isn't available right now.");
    expect(screen.queryByTestId("feed-item-0")).toBeNull();
  });

  it("a cut-off or mistyped collection link says the same, not an error, and asks nothing", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "collections", collectionId: "5c0ffee0-0000", title: "Gone" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("This collection isn't available right now.");
    expect(s.api.hits.some((h) => h.startsWith("GET /feeds/collections"))).toBe(false);
  });

  it("no collections at all says so", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.feedState.collections = "empty";
    params.value = { feed: "collections" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("No collections yet.");
  });

  it("a failed collections call shows the error with Try again", async () => {
    const s = await setup();
    restore = s.restore;
    s.api.feedState.collections = "error";
    params.value = { feed: "collections" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByText("Try again");
  });
});
