// pwalk9 M6 and M7 on the place page: a venue's own Events tab names the venue and the organiser,
// and a closed place promises no alert that nothing sends. Then the walk's small ones (m22 to m24, m26): a closed
// place offers no way to go, a dead address is a way on, and "Write a Take" opens
// the composer. Made-up places and events.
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
const { router } = await import("@/src/shell/__tests__/setup");

// Whole-screen flows on a shared, busy machine can run past vitest's default 5 s.
vi.setConfig({ testTimeout: 20_000 });

let restore: (() => void) | null = null;
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
  saveStore.reset();
});

type Fetch = ReturnType<typeof hubFake>["fetch"];
async function setup(answer: (fake: Fetch) => Fetch = (f) => f) {
  const fake = hubFake({});
  const api = { ...fake, fetch: answer(fake.fetch) };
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

describe("a closed place offers no way to go (m22)", () => {
  async function overview(status: "open" | "closed_temporarily" | "closed_permanently") {
    const s = await setup();
    const p = s.api.places[1]!;
    Object.assign(p, { status, booking_method: "walk_in", group_capacity: 12, hours: null });
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    return (await screen.findByTestId("overview-tab")).textContent ?? "";
  }

  it.each(["closed_permanently", "closed_temporarily"] as const)("%s: no hours, no Call ahead, no Walk-ins only; an open place keeps them", async (status) => {
    const open = await overview("open");
    expect(screen.getByTestId("booking-way").textContent).toBe("Walk-ins only: just turn up.");
    for (const words of ["Groups up to 12", "Opening hours", "Call ahead"]) expect(open).toContain(words);
    cleanup();
    restore?.();
    const text = await overview(status);
    expect(screen.queryByTestId("booking-way")).toBeNull();
    expect(text).not.toMatch(/Walk-ins only|Groups up to|Opening hours|Usual hours|Call ahead|call ahead/);
  });
});

describe("a place page that leads nowhere (m23, m24)", () => {
  async function broken(status: number, code: string, message: string) {
    const s = await setup((inner) => (async (url: string, init?: RequestInit) => (/\/places\/nothing-here$/.test(String(url).split("?")[0]!)
      ? new Response(JSON.stringify({ error: { code, message } }), { status, headers: { "content-type": "application/json" } })
      : inner(url, init))) as Fetch);
    params.value = { placeId: "nothing-here" };
    render(s.wrap(<PlaceScreen />));
  }

  it("not listed any more: says so, and offers search", async () => {
    await broken(404, "not_found", "That place isn't listed.");
    expect(await screen.findByText(/This place isn't listed any more/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Search Plansy" }));
    expect(router.push).toHaveBeenCalledWith("/search");
    // No Take can be written about a place that is gone or was never found.
    expect(screen.queryByRole("button", { name: "Write a Take" })).toBeNull();
  });

  it("a broken address: plain words, not the server's", async () => {
    await broken(400, "bad_request", "Check the params.");
    expect(await screen.findByText("We can't find that page.")).toBeTruthy();
    expect(screen.queryByText(/params/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("button", { name: "Search Plansy" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Write a Take" })).toBeNull();
  });
});

describe("writing a Take from a place (m26)", () => {
  it.each(["open", "closed_permanently", "opening_soon"] as const)("a listed place (%s) has the button, and it opens the composer for it", async (status) => {
    const s = await setup();
    const p = s.api.places[1]!;
    Object.assign(p, { status, opens_on: null });
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    await screen.findByTestId("place");
    await act(async () => void fireEvent.click(screen.getByRole("tab", { name: "Takes" })));
    router.push.mockClear();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Write a Take" })));
    expect(router.push).toHaveBeenCalledWith(`/seen?view=write&kind=place&id=${p.id}&name=${encodeURIComponent(p.name)}`);
  });
});
