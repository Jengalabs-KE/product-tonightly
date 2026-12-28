// pfp4 on the place and event pages: presses (M3-13), Takes as list rows (M5-06), the photo tag and the tab fade
// (M6-04), and page-shaped loading (M9-03). Made-up places, events and Takes (packages/fixtures).
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { MADE_UP_VENUE, TEST_NO_BOOKING } from "@tonightly/contracts";
import { MOTION } from "@tonightly/ui-native/v2";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { wired } from "@/src/shell/__tests__/wired";
import { hubFake } from "../../explore/__tests__/hubFake";

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));
const lists = vi.hoisted(() => ({ props: [] as Array<{ testID?: string; data: Array<{ id: string }> }> }));
const fades = vi.hoisted(() => ({ calls: [] as Array<[number, number]> }));

vi.mock("@shopify/flash-list", async (real) => {
  const actual = await real<typeof import("@shopify/flash-list")>();
  const React = await import("react");
  return { ...actual, FlashList: (p: (typeof lists.props)[number]) => { lists.props.push(p); return React.createElement(actual.FlashList as never, p as never); } };
});
// The tag itself is set only on a phone (ui/__tests__/sharedPhoto); here the box says which thing it is for.
vi.mock("@/src/ui/sharedPhoto", () => ({ SharedPhoto: ({ kind, id, children }: { kind: string; id: string; children: ReactNode }) => <div data-shared={`${kind}:${id}`}>{children}</div> }));
vi.mock("@/src/ui/motion", async (real) => {
  const actual = await real<typeof import("@/src/ui/motion")>();
  return { ...actual, fadeTo: (to: number, ms: number) => { fades.calls.push([to, ms]); return actual.fadeTo(to, ms); } };
});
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
const { EventScreen } = await import("../../event/EventScreen");

let restore: (() => void) | null = null;
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
  lists.props = [];
  fades.calls = [];
});

/** `held`: requests whose path matches wait until `release()`. */
async function setup() {
  const api = hubFake({ mount: { reports: true } });
  const gate = { held: null as RegExp | null, waiting: [] as Array<() => void> };
  const release = async () => act(async () => { gate.held = null; gate.waiting.splice(0).forEach((go) => go()); });
  const gated = (async (url: string, init?: RequestInit) => {
    if (gate.held?.test(new URL(String(url), "http://api.test").pathname)) await new Promise<void>((go) => gate.waiting.push(go));
    return api.fetch(url as never, init as never);
  }) as typeof fetch;
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: gated, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.phone);
  await session.verifyPhone(api.phone, "123456");
  const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string, init?: RequestInit) => gated(String(url).replace(/^\/api/, "http://api.test"), init)) as typeof fetch;
  restore = () => void (globalThis.fetch = realFetch);
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme="light" fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </AppTheme>
    </SafeAreaProvider>
  );
  return { api, wrap, gate, release };
}

const take = (i: number) => ({
  id: `7a4e0000-0000-4000-8000-${String(i).padStart(12, "0")}`, placeId: null, eventId: null, author: { id: "7a4e1000-0000-4000-8000-000000000001", firstName: "Made-up", handle: null },
  formerUser: false, overall: 4, criteria: {}, tags: [], dishes: [], text: `Made-up take number ${i}`, verification: { level: "v1" }, createdAt: new Date().toISOString(), editedAt: null,
  mine: false, reactions: { counts: {}, mine: [] }, reply: null,
});

const tap = async (el: Element) => act(async () => void fireEvent.click(el));
const tab = (name: string) => screen.getByRole("tab", { name });
const shown = () => lists.props.at(-1)!;
const shared = (container: HTMLElement) => container.querySelector("[data-shared]")?.getAttribute("data-shared");
const venueBox = () => screen.getByTestId("event-venue");

async function dims(el: HTMLElement) {
  wired();
  fireEvent.mouseDown(el, { button: 0 });
  await waitFor(() => expect(Number(el.style.opacity)).toBeCloseTo(MOTION.pressOpacity, 2));
  fireEvent.mouseUp(el, { button: 0 });
}

describe("place page", () => {
  it("pt4: a made-up venue carries its label; a real one in the friends' test says booking isn't available, with no Book button", async () => {
    const s = await setup();
    const p = s.api.places[0]! as unknown as { id: string; name: string; bookingNote?: string };
    params.value = { placeId: p.id };
    const name = p.name;
    p.name = `${name} (demo)`;
    render(s.wrap(<PlaceScreen />));
    await screen.findByTestId("report-problem");
    expect(screen.getByText(MADE_UP_VENUE)).toBeTruthy();
    expect(screen.queryByText(TEST_NO_BOOKING)).toBeNull();
    expect(screen.getByRole("button", { name: /^Book/ })).toBeTruthy();
    cleanup();
    p.name = name;
    p.bookingNote = TEST_NO_BOOKING;
    render(s.wrap(<PlaceScreen />));
    await screen.findByTestId("report-problem");
    expect(await screen.findByText(TEST_NO_BOOKING)).toBeTruthy();
    expect(screen.queryByText(MADE_UP_VENUE)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Book/ })).toBeNull();
    delete p.bookingNote;
  });

  it("M9-03, M6-04: loads as a page shape with the photo box already there under its tag", async () => {
    const s = await setup();
    const p = s.api.places[0]!;
    params.value = { placeId: p.id };
    s.gate.held = /\/places\/[^/]+$/;
    const { container } = render(s.wrap(<PlaceScreen />));
    expect(screen.getByRole("progressbar", { name: "Loading the place" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(shared(container)).toBe(`place:${p.id}`);
    await s.release();
    await screen.findByTestId("report-problem");
    expect(screen.queryByRole("progressbar", { name: "Loading the place" })).toBeNull();
    expect(shared(container)).toBe(`place:${p.id}`);
  });

  it("M3-13: ratings, Report and Claim answer a press", async () => {
    const s = await setup();
    const p = s.api.places[0]!;
    Object.assign(p, { claimed_by: null });
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findByTestId("report-problem");
    await dims(screen.getByRole("button", { name: /^Ratings by source/ }));
    await dims(screen.getByTestId("report-problem"));
    await dims(screen.getByTestId("claim-page"));
  });

  it("M5-06: Takes are rows of the page's list, asked for only when the tab opens", async () => {
    const s = await setup();
    s.api.placeTakes.push(take(1), take(2), take(3));
    params.value = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findByTestId("report-problem");
    const asked = () => s.api.hits.filter((h) => /\/places\/[^/]+\/takes\?.*view=all/.test(h));
    expect(shown().data).toEqual([]);
    expect(asked()).toHaveLength(0);
    await tap(tab("Takes"));
    await screen.findByText("Made-up take number 3");
    expect(shown().testID).toBe("place-scroll");
    expect(shown().data.map((t) => t.id)).toEqual([take(1).id, take(2).id, take(3).id]);
    expect(asked()).toHaveLength(1);
    await tap(tab("Overview"));
    expect(shown().data).toEqual([]);
    expect(screen.queryByText("Made-up take number 1")).toBeNull();
    // Coming back shows each Take once.
    await tap(tab("Takes"));
    await waitFor(() => expect(screen.getAllByText("Made-up take number 1")).toHaveLength(1));
    expect(shown().data).toHaveLength(3);
  });

  it("M6-04: a tab swap fades for 150 ms, the first tab does not, and the tab bar stays put", async () => {
    const s = await setup();
    params.value = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findByTestId("report-problem");
    const before = fades.calls.filter(([, ms]) => ms === MOTION.reduced);
    expect(before).toEqual([]);
    await tap(tab("Menu"));
    expect(fades.calls.filter(([, ms]) => ms === MOTION.reduced)).toEqual([[1, 150]]);
    // The faded box holds the tab's content, never the bar that switches it.
    let box: HTMLElement | null = await screen.findByTestId("menu-tab");
    while (box && !box.style.opacity) box = box.parentElement;
    expect(box).not.toBeNull();
    expect(box!.contains(tab("Menu"))).toBe(false);
    await waitFor(() => expect(Number(box!.style.opacity)).toBeCloseTo(1, 2));
  });

  it("M9-03: menu, Takes and events each load as rows", async () => {
    const s = await setup();
    params.value = { placeId: s.api.places[0]!.id };
    s.gate.held = /\/(menu|takes|events)$/;
    render(s.wrap(<PlaceScreen />));
    await screen.findByTestId("report-problem");
    for (const [name, label] of [["Menu", "Loading the menu"], ["Takes", "Loading Takes"], ["Events", "Loading events"]] as const) {
      await tap(tab(name));
      expect(screen.getByRole("progressbar", { name: label })).toBeTruthy();
    }
    await s.release();
    await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull());
  });
});

describe("event page", () => {
  it("M9-03, M6-04: loads as a page shape with the poster box under its tag", async () => {
    const s = await setup();
    const e = s.api.events[0]!;
    params.value = { eventId: e.id };
    s.gate.held = /\/events\/[^/]+$/;
    const { container } = render(s.wrap(<EventScreen />));
    expect(screen.getByRole("progressbar", { name: "Loading the event" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(shared(container)).toBe(`event:${e.id}`);
    await s.release();
    await screen.findByTestId("report-problem");
    expect(shared(container)).toBe(`event:${e.id}`);
  });

  it("M9-03: the venue line has its room before the venue is read, and keeps it", async () => {
    const s = await setup();
    const e = s.api.events[0]!;
    params.value = { eventId: e.id };
    s.gate.held = /\/places\/[^/]+$/;
    render(s.wrap(<EventScreen />));
    await screen.findByTestId("report-problem");
    const held = venueBox().style.minHeight;
    expect(parseFloat(held)).toBeGreaterThan(30);
    const address = s.api.places.find((p) => p.id === e.place_id)!.address!;
    expect(venueBox().textContent).not.toContain(address);
    await s.release();
    await waitFor(() => expect(venueBox().textContent).toContain(address));
    expect(venueBox().style.minHeight).toBe(held);
  });

  it("M3-13: Report answers a press; M5-06: Takes are rows of the page's list", async () => {
    const s = await setup();
    params.value = { eventId: s.api.events[0]!.id };
    render(s.wrap(<EventScreen />));
    await dims(await screen.findByTestId("report-problem"));
    expect(shown().testID).toBe("event-scroll");
    await tap(tab("Takes"));
    await screen.findByText("No Takes yet. Be the first after you go.");
    expect(screen.queryByTestId("event-about")).toBeNull();
    expect(fades.calls.filter(([, ms]) => ms === MOTION.reduced)).toEqual([[1, 150]]);
  });
});
