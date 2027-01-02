/**
 * The night's ways to help, on the night page and on Home safe: in every state of a night each one is there, and they
 * stand in their order, above what is about the crew. Where they stand in points is measured in the browser build;
 * here the order holds, so nothing comes in between.
 */
import { ThemeProvider } from "@tonightly/ui-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShellProvider } from "@/src/shell/Shell";
import { LinesAbove } from "@/src/shell/LinesAbove";
import { router } from "@/src/shell/__tests__/setup";
import { ME, OTIENO, PLACES, WANJIRU } from "../../plan/__tests__/fakePlanApi";
import { planHarness } from "../../plan/__tests__/harness";
import { localBookings } from "../../plan/data/booking";
import { BookingPortProvider } from "../../plan/data/bookingPort";
import { forgetPlanMemory } from "../../plan/data/usePlan";
import { addDays, dayOf, isoAt } from "../../plan/logic/time";
import { rememberPlanRow } from "../../plan/ui/sharedTitle";
import { PlanScreen } from "../../plan/screens/PlanHome";
import { PlanResultScreen } from "../../plan/screens/Result";
import { fakeDevice } from "../data/device";
import { stopHomeSafeRetries } from "../data/homeSafeTell";
import { NightPortsProvider } from "../data/ports";
import { nightKeys, saveContact } from "../data/store";
import { forgetNightSends } from "../data/useNightMarks";
import { HomeSafeScreen } from "../screens/HomeSafe";
import { PlanDirectionsScreen } from "../screens/Night";
import { fakeNightApi } from "./fakeNightApi";

const env = vi.hoisted(() => ({ params: {} as Record<string, string>, net: { isConnected: true, isInternetReachable: true } }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => env.params, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]), usePathname: () => "/", Stack: Object.assign(() => null, { Screen: () => null }) };
});
vi.mock("expo-network", () => ({ useNetworkState: () => env.net }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("expo-notifications", () => ({
  requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getPermissionsAsync: vi.fn(async () => ({ granted: true })),
  getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }), scheduleNotificationAsync: vi.fn(), cancelScheduledNotificationAsync: vi.fn(),
  SchedulableTriggerInputTypes: { DATE: "date" },
}));
vi.setConfig({ testTimeout: 20_000 });

const H = 3600_000;
const id = (t: string) => screen.getByTestId(t);
const has = (t: string) => screen.queryByTestId(t) !== null;
const find = (t: string) => screen.findByTestId(t);
/** The part takes a tap now: nothing above it holds taps back. */
const takes = (t: string) => {
  for (let e: HTMLElement | null = id(t); e; e = e.parentElement) if (getComputedStyle(e).pointerEvents === "none") return false;
  return true;
};
/** Each is there, and each stands after the one before it. */
function inOrder(ids: string[]) {
  const at = ids.map((t) => {
    const e = screen.queryByTestId(t);
    expect(e, `${t} is there`).not.toBeNull();
    return e!;
  });
  at.slice(1).forEach((e, i) => expect(!!(at[i]!.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING), `${ids[i]} before ${ids[i + 1]}`).toBe(true));
}

/** A plan of three, 8pm to 11pm in a week. The organiser is on this phone, or a friend. */
async function night(o: { role?: "organiser" | "friend"; status?: string } = {}) {
  const bookings = localBookings({ seenAfterMs: 10 });
  const h = await planHarness({ bookings });
  const day = addDays(dayOf(new Date()), 7);
  const { plan } = await h.client.call("createPlan", { body: { occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 20 * 60), end: isoAt(day, 23 * 60) }, memberIds: [WANJIRU, OTIENO] } as never });
  h.api.as(WANJIRU).join(plan.id);
  h.api.as(OTIENO).join(plan.id);
  await h.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: PLACES[0]!.id, source: "search" } });
  h.api.lock(plan.id);
  if (o.role === "friend") h.api.asFriendOf(plan.id, WANJIRU);
  h.api.plans.get(plan.id)!.status = (o.status ?? "happened") as never;
  const start = Date.parse(isoAt(day, 20 * 60));
  const marks = fakeNightApi({ members: [ME, WANJIRU, OTIENO] });
  env.params = { planId: plan.id };
  let base = h.client;
  /** Shows one page at an hour counted from the start. */
  const show = (hour: number, ui: ReactNode, device = fakeDevice()) => {
    const deps = { ...h.deps, api: marks.routed(base, ME) };
    return render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider theme="light" fonts="system">
          <ShellProvider deps={deps}>
            <BookingPortProvider port={h.bookings}>
              <NightPortsProvider ports={{ device, now: () => start + hour * H }}>{ui}</NightPortsProvider>
            </BookingPortProvider>
          </ShellProvider>
        </ThemeProvider>
      </SafeAreaProvider>,
    );
  };
  /** The card is on the phone, as after an earlier look at the night page. Then the app was closed. */
  const copy = async (hour: number) => {
    show(hour, <PlanDirectionsScreen />);
    await waitFor(async () => expect(await h.kv.get(nightKeys.card(ME, plan.id))).toBeTruthy());
    cleanup();
    forgetPlanMemory();
  };
  /** From now on the plan's own calls never answer, or fail. */
  const cut = (how: "slow" | "failed" | "offline") => {
    if (how === "offline") {
      h.api.setOffline(true);
      env.net = { isConnected: false, isInternetReachable: false };
    } else base = { ...h.client, call: (() => (how === "slow" ? new Promise<never>(() => undefined) : Promise.reject(new Error("no answer")))) as typeof h.client.call };
  };
  return { h, planId: plan.id, start, show, copy, cut, marks };
}

beforeEach(() => {
  vi.clearAllMocks();
  forgetPlanMemory();
  forgetNightSends();
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => {
  cleanup();
  stopHomeSafeRetries();
  vi.restoreAllMocks();
});

const WAYS = ["go-home-safe", "act-directions", "act-ride", "act-call", "going-home-ride-uber", "share-trip"];
const HOME_WAYS = ["call-999", "call-112", "contact", "home-ride-uber"];
const CONTACT = { name: "Zawadi", phone: "+254700000222" };
const ON = [["the start", 0.1, "locked"], ["somebody is there", 0.6, "happened"], ["the planned end", 3.5, "happened"], ["1am", 5, "happened"]] as const;
const ROLES = ["organiser", "friend"] as const;

describe("the night page while the night is on", () => {
  for (const role of ROLES) for (const [name, hour, status] of ON)
    it(`${name}, ${role}: "I'm home safe", the way to Home safe, Directions, Ride, Call, the way home, "Share my trip", then the crew`, async () => {
      const { show, h } = await night({ role, status });
      await saveContact(h.kv, ME, CONTACT);
      show(hour, <PlanDirectionsScreen />);
      await find("night-im-home");
      await find("trip-contact-whatsapp");
      inOrder(["were-here", "night-im-home", ...WAYS, "trip-contact-whatsapp", "on-the-night", "night-card"]);
    });

  for (const role of ROLES) it(`${role}: all of it stays once somebody has said that they are home, here or elsewhere`, async () => {
    const { show } = await night({ role });
    show(3.5, <PlanDirectionsScreen />);
    await waitFor(() => expect(takes("night-im-home")).toBe(true));
    fireEvent.click(id("night-im-home"));
    await find("night-home-done");
    inOrder(["night-home-done", ...WAYS, "on-the-night"]);
    cleanup();
    // Said on the website: this phone keeps nothing of its own.
    const other = await night({ role });
    await other.marks.routed(other.h.client, ME).call("nightHomeSafe", { params: { planId: other.planId } });
    other.show(3.5, <PlanDirectionsScreen />);
    await find("night-home-done");
    inOrder(["night-home-done", ...WAYS, "on-the-night"]);
  });

  it("before the first answer of the crew's part, and after it, the ways stand in the same place in the page", async () => {
    const { show } = await night();
    show(3.5, <PlanDirectionsScreen />);
    await find("night-card");
    // Whatever comes late comes under them.
    inOrder([...WAYS, "on-the-night"]);
    await find("ask-crew-go");
    inOrder([...WAYS, "ask-crew-go"]);
  });

  it("a button that tells the crew takes no press in the second after it came; the ways home need less", async () => {
    const { show } = await night();
    show(3.5, <PlanDirectionsScreen />);
    await find("ask-crew-go");
    const t0 = Date.now();
    expect(takes("ask-crew-go")).toBe(false);
    await waitFor(() => expect(takes("go-home-safe")).toBe(true), { timeout: 3000 });
    await waitFor(() => expect(takes("ask-crew-go")).toBe(true), { timeout: 3000 });
    expect(Date.now() - t0).toBeGreaterThan(900);
  });

  for (const role of ROLES) for (const [name, hour, status] of [["the day before", -24, "locked"], ["an hour to go", -1, "locked"], ["the morning after", 14, "happened"]] as const) it(`${name}, ${role}: the tiles, the way to Home safe, then the rest`, async () => {
    const { show } = await night({ role, status });
    show(hour, <PlanDirectionsScreen />);
    await find("night-card");
    inOrder(["night-card", "act-directions", "act-ride", "act-call", "go-home-safe", "address", `person-${ME}`]);
    if (hour === -1) inOrder(["go-home-safe", "were-here", "address"]);
    expect(id("go-home-safe").textContent).toContain("999 and 112");
  });

  for (const role of ROLES) for (const hour of [-3, 1, 5]) it(`called off, ${role}, hour ${hour}: the way to Home safe is there and works`, async () => {
    const { show, planId } = await night({ role, status: "cancelled" });
    show(hour, <PlanDirectionsScreen />);
    await find("night-card");
    fireEvent.click(id("go-home-safe"));
    expect(router.push).toHaveBeenCalledWith(`/plan/${planId}/home-safe`);
    inOrder(["go-home-safe", "night-card"]);
  });
});

describe("Home safe", () => {
  for (const role of ROLES) for (const [name, hour, status] of ON) for (const contact of [true, false])
    it(`${name}, ${role}, ${contact ? "a" : "no"} contact saved: the numbers, the contact, the rides, then the check`, async () => {
      const { show, h } = await night({ role, status });
      if (contact) await saveContact(h.kv, ME, CONTACT);
      show(hour, <HomeSafeScreen />);
      await find("im-home");
      await find(contact ? "contact" : "contact-form");
      inOrder([...HOME_WAYS.map((t) => (t === "contact" && !contact ? "contact-form" : t)), "im-home"]);
    });

  it("after \"I'm home\" the contact and the rides stay where they are, under the numbers", async () => {
    const { show, h } = await night();
    await saveContact(h.kv, ME, CONTACT);
    show(3.5, <HomeSafeScreen />);
    await find("contact");
    await waitFor(() => expect(takes("im-home")).toBe(true), { timeout: 3000 });
    fireEvent.click(id("im-home"));
    await find("home-done");
    inOrder([...HOME_WAYS, "home-done"]);
  });

  it("called off: all of it", async () => {
    const { show, h } = await night({ status: "cancelled" });
    await saveContact(h.kv, ME, CONTACT);
    show(1, <HomeSafeScreen />);
    await find("contact");
    inOrder(HOME_WAYS);
  });
});

describe("no answer, with a copy on the phone", () => {
  for (const role of ROLES) for (const how of ["slow", "failed", "offline"] as const) it(`${how}, ${role}: the copy within about a second, marked as one, with every way`, async () => {
    const { show, copy, cut, h } = await night({ role });
    await saveContact(h.kv, ME, CONTACT);
    await copy(3.5);
    cut(how);
    show(3.6, <PlanDirectionsScreen />);
    // At once, while nothing else is known.
    await find("go-home-safe");
    await screen.findByText(/^A copy\. Saved /, {}, { timeout: 2000 });
    inOrder([...WAYS, "on-the-night"]);
    expect(id("saved-copy")).toBeTruthy();
    cleanup();
    forgetPlanMemory();
    show(3.6, <HomeSafeScreen />);
    await screen.findByText(/^A copy\. Saved /, {}, { timeout: 2000 });
    await find("contact");
    inOrder(HOME_WAYS);
  });

  it("an answer that comes later takes the copy's place, and its mark goes", async () => {
    const { show, copy, h } = await night();
    await copy(3.5);
    // Every read of the plan waits until it is let go.
    let go!: () => void;
    const gate = new Promise<void>((r) => (go = r));
    const real = h.client.call.bind(h.client) as (...a: unknown[]) => Promise<unknown>;
    h.client.call = (async (...a: unknown[]) => { await gate; return real(...a); }) as typeof h.client.call;
    show(3.6, <PlanDirectionsScreen />);
    await screen.findByText(/^A copy\. Saved /, {}, { timeout: 2000 });
    go();
    await waitFor(() => expect(screen.queryByText(/^A copy\. Saved /)).toBeNull());
    inOrder([...WAYS, "on-the-night"]);
  });
});

describe("no answer, and no copy", () => {
  for (const how of ["slow", "failed", "offline"] as const) it(`${how}: the way to Home safe and "Try again" at once; Home safe has the numbers, the contact and the rides`, async () => {
    const { show, cut, h, planId } = await night();
    await saveContact(h.kv, ME, CONTACT);
    cut(how);
    show(3.6, <PlanDirectionsScreen />);
    // In the room of the two buttons, so the way to Home safe is where it will be once there is an answer.
    await find("try-load-again");
    inOrder(["try-load-again", "go-home-safe"]);
    fireEvent.click(id("go-home-safe"));
    expect(router.push).toHaveBeenCalledWith(`/plan/${planId}/home-safe`);
    cleanup();
    show(3.6, <HomeSafeScreen />);
    await find("contact");
    inOrder(HOME_WAYS);
  });

  it("after ten seconds it says that it is slow, in the website's words", async () => {
    const { show, cut } = await night();
    cut("slow");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true, advanceTimeDelta: 200 });
    try {
      show(3.6, <PlanDirectionsScreen />);
      expect(document.body.textContent).not.toContain("Still opening your night");
      await vi.advanceTimersByTimeAsync(10_500);
      await waitFor(() => expect(document.body.textContent).toContain("Still opening your night"));
      expect(document.body.textContent).toContain("Your connection may be weak. We keep trying.");
      inOrder(["try-load-again", "go-home-safe"]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the plan page and the result lead to a night that is on, also with no answer", () => {
  const at = (ms: number) => vi.useFakeTimers({ toFake: ["Date"], now: ms });
  afterEach(() => { vi.useRealTimers(); });
  for (const [page, Page] of [["the plan", PlanScreen], ["the result", PlanResultScreen]] as const) for (const how of ["slow", "failed", "offline"] as const) it(`${page}, ${how}: from the saved copy`, async () => {
    const { show, copy, cut, planId, start } = await night();
    await copy(3.5);
    cut(how);
    at(start + 3.6 * H);
    show(3.6, <Page />);
    if (how !== "slow") await find("load-failed");
    fireEvent.click(await find("open-night"));
    expect(router.push).toHaveBeenCalledWith(`/plan/${planId}/directions`);
  });

  it("from the tapped row, with no copy; and neither for a night that is over nor for one still to come", async () => {
    const { show, cut, start, planId } = await night();
    cut("slow");
    at(start + 3.6 * H);
    rememberPlanRow(ME, { planId, title: "Dinner", sub: null, on: true });
    show(3.6, <PlanScreen />);
    await find("open-night");
    cleanup();
    rememberPlanRow(ME, { planId, title: "Dinner", sub: null, on: false });
    show(3.6, <PlanScreen />);
    await find("plan-skeleton");
    expect(has("open-night")).toBe(false);
    cleanup();
    vi.useRealTimers();
    const later = await night({ status: "locked" });
    await later.copy(-48);
    later.cut("slow");
    for (const h of [-48, 14]) {
      at(later.start + h * H);
      later.show(h, <PlanScreen />);
      await find("plan-skeleton");
      await new Promise((r) => setTimeout(r, 50));
      expect(has("open-night"), `${h}`).toBe(false);
      cleanup();
    }
  });

  it("when the answer comes, nothing on the page takes a tap that was on its way to the bar", async () => {
    const { show, copy, h, start } = await night();
    await copy(3.5);
    let go!: () => void;
    const gate = new Promise<void>((r) => (go = r));
    const real = h.client.call.bind(h.client) as (...a: unknown[]) => Promise<unknown>;
    h.client.call = (async (...a: unknown[]) => { await gate; return real(...a); }) as typeof h.client.call;
    at(start + 3.6 * H);
    show(3.6, <PlanScreen />);
    await find("open-night");
    go();
    await find("go-result");
    expect(takes("go-result")).toBe(false);
    await waitFor(() => expect(takes("go-result") && takes("open-night")).toBe(true), { timeout: 3000 });
  });
});

/**
 * jsdom draws nothing, so each part gets a height here: 100, and more when it holds something that is in `taller`.
 * Where things land in a real drawing, and what a press then hits, is measured in the browser (e2e/aim.mjs).
 */
describe("a way to help that moved takes no press for a second, and one that did not always answers", () => {
  let taller: Record<string, number> = {};
  beforeEach(() => {
    taller = {};
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const more = Object.entries(taller).reduce((a, [t, by]) => a + (this.dataset.testid === t || this.querySelector(`[data-testid="${t}"]`) ? by : 0), 0);
      return { x: 0, y: 0, top: 0, left: 0, right: 300, bottom: 100 + more, width: 300, height: 100 + more, toJSON: () => ({}) } as DOMRect;
    });
  });
  const NIGHT_WAYS = ["go-home-safe", "act-directions", "act-ride", "act-call", "going-home-ride-uber"];
  const all = (ids: string[]) => ids.map((t) => [t, takes(t)]);
  const each = (ids: string[], v: boolean) => ids.map((t) => [t, v]);
  const calm = (ids: string[]) => waitFor(() => expect(all(ids)).toEqual(each(ids, true)), { timeout: 3000 });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it("\"I'm home safe\" that did not go makes its part higher: every way under it waits a second, then answers", async () => {
    const { show, marks } = await night();
    marks.failNext("nightHomeSafe");
    taller = { "night-tell-again": 40 };
    show(3.5, <PlanDirectionsScreen />);
    await calm([...NIGHT_WAYS, "night-im-home"]);
    fireEvent.click(id("night-im-home"));
    await find("night-tell-again");
    expect(all(NIGHT_WAYS)).toEqual(each(NIGHT_WAYS, false));
    await wait(800);
    expect(all(NIGHT_WAYS)).toEqual(each(NIGHT_WAYS, false));
    await calm(NIGHT_WAYS);
  });

  it("the same tap when its words fit in the room kept for them: nothing moves, so every way answers all the time", async () => {
    const { show, marks } = await night();
    marks.failNext("nightHomeSafe");
    show(3.5, <PlanDirectionsScreen />);
    await calm([...NIGHT_WAYS, "night-im-home"]);
    fireEvent.click(id("night-im-home"));
    await find("night-tell-again");
    expect(all(NIGHT_WAYS)).toEqual(each(NIGHT_WAYS, true));
    expect(getComputedStyle(id("night-now")).minHeight).toBe("140px");
    // Its own part does wait: another button stands there.
    expect(takes("night-tell-again")).toBe(false);
  });

  it("the way to Home safe grows by its own words: it answers, its new strip and what stands under it wait", async () => {
    const { show } = await night();
    taller = { "night-home-done": 0, "go-home-safe": 0 };
    show(3.5, <PlanDirectionsScreen />);
    await calm([...NIGHT_WAYS, "night-im-home"]);
    expect(has("grown")).toBe(false);
    taller = { "go-home-safe": 20 };
    fireEvent.click(id("night-im-home"));
    await find("night-home-done");
    const strip = await find("grown");
    expect(strip.style.top || getComputedStyle(strip).top).toBe("100px");
    expect(takes("go-home-safe")).toBe(true);
    expect(takes("act-directions")).toBe(false);
    await waitFor(() => expect(has("grown")).toBe(false), { timeout: 3000 });
    await calm(NIGHT_WAYS);
  });

  it("no answer, then it says so in more lines: \"Try again\" and the way to Home safe wait a second", async () => {
    const { show, cut } = await night();
    cut("failed");
    taller = { "load-failed": 30 };
    show(3.5, <PlanDirectionsScreen />);
    await find("load-failed");
    expect(takes("try-load-again")).toBe(false);
    expect(takes("go-home-safe")).toBe(false);
    await calm(["try-load-again", "go-home-safe"]);
  });

  it("no answer, in the room kept for it: both answer at once", async () => {
    const { show, cut } = await night();
    cut("failed");
    show(3.5, <PlanDirectionsScreen />);
    await find("load-failed");
    expect(takes("try-load-again")).toBe(true);
    expect(takes("go-home-safe")).toBe(true);
  });

  it("the answer comes late and the way to Home safe stands where it stood: it answers at once", async () => {
    const { show } = await night();
    show(3.5, <PlanDirectionsScreen />);
    expect(has("try-load-again")).toBe(true);
    await find("act-directions");
    expect(takes("go-home-safe")).toBe(true);
    await calm(NIGHT_WAYS);
  });

  it("Home safe: the contact's part changes its height, and the rides under it wait; the contact's own do not", async () => {
    const { show, h } = await night();
    await saveContact(h.kv, ME, CONTACT);
    taller = { "home-done": 0 };
    const keep = ["call-999", "call-112"];
    show(3.5, <HomeSafeScreen />);
    expect(all(keep)).toEqual(each(keep, true));
    await find("im-home");
    await calm(["contact-whatsapp", "contact-sms", "home-ride-uber", "im-home"]);
    // "Tell them I'm home" is longer than "Send my plan".
    taller = { contact: 24 };
    fireEvent.click(id("im-home"));
    await find("home-done");
    await waitFor(() => expect(takes("home-ride-uber")).toBe(false));
    expect(all([...keep, "contact-whatsapp", "contact-sms"])).toEqual(each([...keep, "contact-whatsapp", "contact-sms"], true));
    await calm(["home-ride-uber"]);
  });

  it("a line above every page moves all of it: 999, 112, the contact and the rides wait only where another button stood; and not at all when they stand still", async () => {
    const { show, h } = await night();
    const ui = (room: number) => <LinesAbove value={room}><HomeSafeScreen /></LinesAbove>;
    await saveContact(h.kv, ME, CONTACT);
    const PLACE: Record<string, number> = { "call-999": 100, "call-112": 160, "contact-whatsapp": 300, "home-ride-uber": 360 };
    const SHOWN = Object.keys(PLACE);
    // They stand under each other, as with large letters, 8 apart; the line is 44 high.
    let down = 0;
    const real = vi.mocked(HTMLElement.prototype.getBoundingClientRect).getMockImplementation()!;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const place = PLACE[this.dataset.testid ?? ""];
      if (place === undefined) return { ...real.call(this), left: 0, top: down, width: 300, height: 600 } as DOMRect;
      const top = place + down;
      return { left: 400, top, width: 100, height: 52, x: 400, y: top, right: 500, bottom: top + 52, toJSON: () => ({}) } as DOMRect;
    });
    let setRoom!: (n: number) => void;
    const Page = () => { const [r, set] = useState(0); setRoom = set; return ui(r); };
    show(3.5, <Page />);
    await find("im-home");
    await calm(SHOWN);
    await wait(1200);
    /** What is held over them, counted from the top of the page. */
    const over = () => screen.queryAllByTestId("steady-wait").map((e) => getComputedStyle(e)).filter((c) => parseFloat(c.left) > 300).map((c) => [c.top, c.height]);
    expect(over()).toEqual([]);
    down = 44;
    act(() => setRoom(44));
    expect(all(SHOWN)).toEqual(each(SHOWN, true));
    // 999 stands at 144 to 196 now: it stood at 144 to 152 itself, nothing at 152 to 160, and 112 at 160 to 196.
    // The contact and the ride under it likewise, and each of those two takes a press 3 above and under itself.
    await waitFor(() => expect(over()).toEqual([["116px", "36px"], ["313px", "42px"]]));
    await waitFor(() => expect(over()).toEqual([]), { timeout: 3000 });
    // The line goes while the page is at its end: nothing moves, so all of them answer.
    act(() => setRoom(0));
    expect(all(SHOWN)).toEqual(each(SHOWN, true));
    await wait(200);
    expect([all(SHOWN), over()]).toEqual([each(SHOWN, true), []]);
  });
});

describe("what is said is so", () => {
  it("home, not sent: one sentence above the ways to help, the rest of it under them; the same words as on Home safe", async () => {
    const { show, marks } = await night();
    marks.failNext("nightHomeSafe");
    show(3.5, <PlanDirectionsScreen />);
    fireEvent.click(await find("night-im-home"));
    await find("night-tell-again");
    inOrder(["night-home-done", ...WAYS, "night-home-more"]);
    expect(id("night-home-done").textContent).toBe("You're home. Your crew hasn't been told yet.Try again now");
    expect(id("night-home-more").textContent).toBe("We'll keep trying while Plansy is open, or message them yourself.");
    fireEvent.click(id("night-tell-again"));
    await waitFor(() => expect(has("night-home-more")).toBe(false));
  });

  it("before the start a friend reads who books under the ways to help, not above them", async () => {
    const { show } = await night({ role: "friend", status: "locked" });
    show(-3, <PlanDirectionsScreen />);
    await find("organiser-books");
    inOrder(["act-directions", "act-ride", "act-call", "go-home-safe", "organiser-books"]);
  });

  for (const off of [true, false]) it(`${off ? "called off: the contact gets an empty chat, not a plan that is off" : "on: the contact gets the plan"}`, async () => {
    const { show, h } = await night({ status: off ? "cancelled" : "happened" });
    await saveContact(h.kv, ME, CONTACT);
    const device = fakeDevice();
    show(1, <HomeSafeScreen />, device);
    const go = await find("contact-whatsapp");
    await waitFor(() => expect(go.textContent).toBe(off ? "WhatsApp" : "Send my plan"));
    if (off) await waitFor(() => expect(has("home-settle")).toBe(true));
    await waitFor(() => expect(takes("contact-whatsapp")).toBe(true), { timeout: 3000 });
    fireEvent.click(id("contact-whatsapp"));
    fireEvent.click(id("contact-sms"));
    await waitFor(() => expect(device.opened).toHaveLength(2));
    for (const url of device.opened) expect(/(text|body)=[^&]+/.test(url), url).toBe(!off);
  });

  it("the tapped row says the night is on: it wins over an old copy, until the next 6am", async () => {
    const { show, copy, cut, start, planId } = await night({ status: "locked" });
    // The copy is from two days before. By its hour the night is not on yet; the list knew that somebody is there.
    await copy(-48);
    cut("slow");
    vi.useFakeTimers({ toFake: ["Date"], now: start - 3 * H });
    try {
      rememberPlanRow(ME, { planId, title: "Dinner", sub: null, on: true });
      show(-3, <PlanScreen />);
      await find("open-night");
      // Also once the old copy has been read.
      await new Promise((r) => setTimeout(r, 50));
      expect(has("open-night")).toBe(true);
      cleanup();
      vi.setSystemTime(start + 34 * H);
      show(34, <PlanScreen />);
      await find("plan-skeleton");
      await new Promise((r) => setTimeout(r, 50));
      expect(has("open-night")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
