// pf22 on the phone: "Report a problem", "Claim this page" and "Get tickets" on the place and event
// pages. Made-up places and events (packages/fixtures); nothing is sent anywhere real.
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { VENUE_TERMS } from "@tonightly/contracts";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { hubFake, type Mount } from "../../explore/__tests__/hubFake";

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
const { EventScreen } = await import("../../event/EventScreen");

let restore: (() => void) | null = null;
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
  vi.restoreAllMocks();
});

async function setup(o: { signedIn?: boolean; mount?: Mount; theme?: "light" | "dark" } = {}) {
  const api = hubFake({ mount: { reports: true, ...o.mount } });
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  if (o.signedIn !== false) {
    await session.startPhone(api.phone);
    await session.verifyPhone(api.phone, "123456");
  }
  const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string, init?: RequestInit) => api.fetch(String(url).replace(/^\/api/, "http://api.test"), init)) as typeof fetch;
  restore = () => void (globalThis.fetch = realFetch);
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme={o.theme ?? "light"} fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </AppTheme>
    </SafeAreaProvider>
  );
  return { api, wrap };
}

type Setup = Awaited<ReturnType<typeof setup>>;

async function openPlace(s: Setup, i = 1, claimed = false) {
  const p = s.api.places[i]!;
  Object.assign(p, { claimed_by: claimed ? "00000000-0000-4000-8000-0000000000c1" : null });
  params.value = { placeId: p.id };
  render(s.wrap(<PlaceScreen />));
  await screen.findByTestId("report-problem");
  return p;
}

const tap = async (el: Element) => act(async () => void fireEvent.click(el));
const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });
const disabled = (testId: string) => screen.getByTestId(testId).getAttribute("aria-disabled") === "true";

describe.each(["light", "dark"] as const)("report a problem (%s)", (theme) => {
  it("sends the reason and note for this place, and a second time says we have it", async () => {
    const s = await setup({ theme });
    const p = await openPlace(s);
    await tap(screen.getByTestId("report-problem"));
    expect(disabled("report-send")).toBe(true);
    await tap(screen.getByText("Wrong opening hours"));
    type("report-note", "Shut on Mondays");
    await tap(screen.getByTestId("report-send"));
    await screen.findByText("Thanks. A person on our team checks every report.");
    expect(s.api.listingSent).toEqual([{ path: "/listing-reports", body: { kind: "place", id: p.id, reason: "wrong_hours", note: "Shut on Mondays" } }]);
  });
});

describe("report a problem", () => {
  it("signed out: asks to sign in and sends nothing", async () => {
    const s = await setup({ signedIn: false });
    await openPlace(s);
    await tap(screen.getByTestId("report-problem"));
    expect(screen.getByText(/Sign in to report a problem/)).toBeTruthy();
    expect(screen.queryByTestId("report-send")).toBeNull();
    expect(s.api.listingSent).toEqual([]);
  });

  it("says a decided report was checked, and warns against personal details", async () => {
    const s = await setup({ mount: { reportChecked: true } });
    await openPlace(s);
    await tap(screen.getByTestId("report-problem"));
    expect(screen.getByText("Don't include phone numbers or anyone's personal details.")).toBeTruthy();
    await tap(screen.getByText("It has closed"));
    await tap(screen.getByTestId("report-send"));
    await screen.findByText(/We checked your last report on this page/);
    expect(screen.queryByText(/We already have your report/)).toBeNull();
  });

  it("says plainly when the server can't take it yet", async () => {
    const s = await setup({ mount: { reports: false } });
    await openPlace(s);
    await tap(screen.getByTestId("report-problem"));
    await tap(screen.getByText("It has closed"));
    await tap(screen.getByTestId("report-send"));
    await screen.findByText(/We couldn't send this yet/);
  });

  it("on an event, offers the event's reasons and says it is an event", async () => {
    const s = await setup();
    const e = s.api.events[0]!;
    params.value = { eventId: e.id };
    render(s.wrap(<EventScreen />));
    await tap(await screen.findByTestId("report-problem"));
    expect(screen.queryByText("Wrong opening hours")).toBeNull();
    await tap(screen.getByText("It's cancelled or postponed"));
    await tap(screen.getByTestId("report-send"));
    await screen.findByText("Thanks. A person on our team checks every report.");
    expect(s.api.listingSent).toEqual([{ path: "/listing-reports", body: { kind: "event", id: e.id, reason: "cancelled" } }]);
  });
});

describe("claim this page while the venue terms are a draft", () => {
  it("says so, offers nothing to accept and sends nothing", async () => {
    const s = await setup();
    await openPlace(s);
    await tap(screen.getByTestId("claim-page"));
    expect(screen.getByText("Our venue terms are not final yet; we will write to you")).toBeTruthy();
    expect(screen.queryByRole("switch", { name: "I accept the venue terms" })).toBeNull();
    expect(screen.queryByTestId("claim-send")).toBeNull();
    expect(s.api.listingSent).toEqual([]);
  });
});

describe.each(["light", "dark"] as const)("claim this page (%s)", (theme) => {
  // As it runs once the venue terms are final.
  beforeEach(() => void (VENUE_TERMS.final = true));
  afterEach(() => void (VENUE_TERMS.final = false));

  it("sends a request only with a real link and the terms accepted, and promises no access", async () => {
    const s = await setup({ theme });
    const p = await openPlace(s);
    await tap(screen.getByTestId("claim-page"));
    expect(screen.getByText(/you get no access until they say yes/)).toBeTruthy();
    const terms = screen.getByRole("switch", { name: "I accept the venue terms" });

    type("claim-link", "localhost");
    await tap(terms);
    expect(screen.getByText("That doesn't look like a web address.")).toBeTruthy();
    expect(disabled("claim-send")).toBe(true);
    await tap(screen.getByTestId("claim-send"));
    expect(s.api.listingSent).toEqual([]);

    type("claim-link", "saffron.example.com/about");
    await tap(screen.getByText("Manager"));
    await tap(screen.getByTestId("claim-send"));
    await screen.findByText("Request received. A person checks it before anything changes.");
    expect(s.api.listingSent).toEqual([{ path: `/places/${p.id}/claim-requests`, body: { role: "manager", link: "https://saffron.example.com/about", termsVersion: "VT-1" } }]);
  });
});

describe("claim this page", () => {
  it("signed out: asks to sign in and sends nothing", async () => {
    const s = await setup({ signedIn: false });
    await openPlace(s);
    await tap(screen.getByTestId("claim-page"));
    expect(screen.getByText(/Sign in with your own phone number/)).toBeTruthy();
    expect(screen.queryByTestId("claim-send")).toBeNull();
    expect(s.api.listingSent).toEqual([]);
  });

  it("is not offered on a claimed page", async () => {
    const s = await setup();
    await openPlace(s, 1, true);
    expect(screen.queryByTestId("claim-page")).toBeNull();
  });
});

describe("the ticket link", () => {
  async function openEvent(url: string | null, signedIn = true) {
    const s = await setup({ signedIn });
    s.api.ticket.url = url;
    const e = s.api.events.find((x) => new Date(x.ends_at ?? x.starts_at).getTime() > Date.now())!;
    params.value = { eventId: e.id };
    render(s.wrap(<EventScreen />));
    await screen.findByText(e.title);
  }

  it("opens the organiser's own page", async () => {
    const opened = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await openEvent("https://tickets.example.com/night");
    await tap(screen.getByTestId("get-tickets"));
    await waitFor(() => expect(opened).toHaveBeenCalledWith("https://tickets.example.com/night"));
  });

  it("is there for someone signed out too", async () => {
    const opened = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await openEvent("https://tickets.example.com/night", false);
    await tap(screen.getByTestId("get-tickets"));
    await waitFor(() => expect(opened).toHaveBeenCalledWith("https://tickets.example.com/night"));
  });

  it("has no button without a real link, and says why", async () => {
    for (const bad of [null, "https://user:pw@example.com", "http://localhost/x", "http://10.0.0.1/x"]) {
      await openEvent(bad);
      expect(screen.queryByTestId("get-tickets"), String(bad)).toBeNull();
      expect(screen.queryByText("Get tickets")).toBeNull();
      expect(screen.getByText("No ticket link yet. Check with the organiser.")).toBeTruthy();
      // "Plan this" until the person's open plans load, then "Pitch": either way the bar is still there.
      expect(screen.queryByTestId("plan-this") ?? screen.queryByTestId("pitch")).toBeTruthy();
      cleanup();
      restore?.();
    }
  });
});
