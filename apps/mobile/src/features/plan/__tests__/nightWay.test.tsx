/** The plan, its result, its booking and the list while the night is on, and from 6am: the way to the night, and past words. */
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Dimensions, Linking } from "react-native";
import { router } from "@/src/shell/__tests__/setup";
import { localBookings } from "../data/booking";
import { forgetPlanMemory } from "../data/usePlan";
import { isoAt } from "../logic/time";
import { PlanBookingScreen } from "../screens/Booking";
import { PlanScreen } from "../screens/PlanHome";
import { PlansScreen } from "../screens/Plans";
import { PlanResultScreen } from "../screens/Result";
import { PlanVoteScreen } from "../screens/Vote";
import { OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";

const env = vi.hoisted(() => ({ params: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => env.params, usePathname: () => "/", useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]), Stack: Object.assign(() => null, { Screen: () => null }) };
});
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));
vi.setConfig({ testTimeout: 20_000 });

const COBALT = "rgb(36, 87, 245)";
const filled = () => screen.getAllByRole("button").filter((b) => [b, b.firstElementChild].some((e) => e && getComputedStyle(e).backgroundColor === COBALT)).map((b) => b.getAttribute("data-testid"));
const DAY = "2026-12-05";
/** 7pm to 10pm on the day; the clock stands at an hour counted from its midnight. */
const clock = (hour: number) => vi.setSystemTime(new Date(isoAt(DAY, hour * 60)));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete (PLACES[0] as { contact?: unknown }).contact;
});

async function decided(o: { book?: boolean; status?: string; /** The person asks the venue, not the app. */ own?: boolean } = {}) {
  clock(10);
  const bookings = localBookings({ seenAfterMs: 10, ...(o.own ? { optedIn: () => false } : {}) });
  if (o.own) Object.assign(bookings, { testMode: false });
  const h = await planHarness({ bookings });
  const { plan } = await h.client.call("createPlan", { body: { occasion: "dinner", title: "Friday dinner", planDate: DAY, proposedWindow: { start: isoAt(DAY, 19 * 60), end: isoAt(DAY, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } as never });
  h.api.as(WANJIRU).join(plan.id);
  h.api.as(OTIENO).join(plan.id);
  const pitch = h.api.as(WANJIRU).pitch(plan.id, PLACES[0]!.id);
  h.api.lock(plan.id);
  const row = h.api.plans.get(plan.id)!;
  if (o.book) {
    await bookings.send(plan.id, pitch, { venue: PLACES[0]!.name, planDate: DAY, time: 19 * 60, window: null, partySize: 3, name: "Amani", notes: "" }, row.result!.lockedAt as string);
    bookings.preview(plan.id, "confirmed");
    row.status = "booked";
  }
  if (o.status) row.status = o.status as never;
  env.params = { planId: plan.id };
  const show = (hour: number, ui: React.ReactNode) => {
    cleanup();
    forgetPlanMemory();
    clock(hour);
    render(h.wrap(ui));
  };
  return { h, planId: plan.id, row, show, bookings, pitch };
}

describe("the plan page's way to the night", () => {
  it.each([
    ["the day before", -10, "locked", ["go-result"], false],
    ["its day", 15, "booked", ["go-result"], true],
    ["on", 20, "booked", ["open-night"], true],
    ["on, people there", 20, "happened", ["open-night"], true],
    ["there before the start", 18.5, "happened", ["open-night"], true],
    ["past the planned end", 25, "locked", ["open-night"], true],
    ["a quarter to 6", 29.75, "happened", ["open-night"], true],
    ["6am", 30, "happened", ["go-result"], true],
  ] as const)("%s", async (_n, hour, status, main, way) => {
    const { show, planId } = await decided({ status });
    show(hour, <PlanScreen />);
    await screen.findByTestId("go-result");
    expect(filled()).toEqual(main);
    expect(screen.queryByTestId("open-night") !== null).toBe(way);
    if (way) {
      fireEvent.click(screen.getByTestId("open-night"));
      expect(router.push).toHaveBeenCalledWith(`/plan/${planId}/directions`);
    }
  });

  it("an ask that waits for the venue: the filled button is See the booking, and opens it", async () => {
    const { show, planId, bookings, pitch, row } = await decided();
    await bookings.send(planId, pitch, { venue: PLACES[0]!.name, planDate: DAY, time: 19 * 60, window: null, partySize: 3, name: "Amani", notes: "" }, row.result!.lockedAt as string);
    show(12, <PlanScreen />);
    const b = await screen.findByTestId("go-booking");
    expect(b.textContent).toBe("See the booking");
    expect(filled()).toEqual(["go-booking"]);
    fireEvent.click(b);
    expect(router.push).toHaveBeenCalledWith(`/plan/${planId}/booking`);
  });

  it("the tag of a plan that is on, and its row, stay out of the past until 6am", async () => {
    const { show, planId } = await decided({ status: "happened" });
    show(25, <PlansScreen />);
    const row = await screen.findByTestId(`plan-row-${planId}`);
    expect(row.textContent).toContain("On now");
    expect(screen.queryByText("Past")).toBeNull();
    show(30, <PlansScreen />);
    expect((await screen.findByTestId(`plan-row-${planId}`)).textContent).toContain("Done");
    expect(screen.getByText("Past")).toBeTruthy();
  });
});

describe("the result and the booking", () => {
  it("on: the result leads to the night", async () => {
    const { show } = await decided({ book: true });
    show(20, <PlanResultScreen />);
    expect(await screen.findByTestId("open-night")).toBeTruthy();
    expect(screen.getByTestId("headline").textContent).toBe("It's on.");
  });
  it("from 6am: past words, and nothing to book", async () => {
    const { show, h, planId } = await decided({ book: true });
    show(30, <PlanResultScreen />);
    await waitFor(() => expect(screen.getByTestId("headline").textContent).toBe("That's a wrap."));
    expect(await screen.findByText("You had a table.")).toBeTruthy();
    expect(screen.queryByTestId("cant-make-it")).toBeNull();
    h.api.asFriendOf(planId, WANJIRU);
    show(30, <PlanBookingScreen />);
    expect((await screen.findByTestId("booked")).textContent).toBe("You had a table.");
    expect(document.body.textContent).toContain("The table was booked.");
    expect(document.body.textContent).not.toContain("See you there");
    // While it is on the words are as before.
    show(25, <PlanBookingScreen />);
    expect((await screen.findByTestId("booked")).textContent).toBe("You're booked.");
  });
  it("a day later, with no table: no Book", async () => {
    Object.assign(PLACES[0]!, { contact: { bookingMethod: "whatsapp" } });
    const { show } = await decided();
    show(40, <PlanResultScreen />);
    await waitFor(() => expect(screen.getByTestId("headline").textContent).toBe("That's a wrap."));
    expect(screen.queryByText(/^Book it/)).toBeNull();
  });
});

describe("the ways to ask a place, on the result and the booking page", () => {
  const contact = (x: object) => Object.assign(PLACES[0]!, { contact: x });
  it("from the planned end on, no booking is offered for an hour that has passed", async () => {
    const { show, h, planId } = await decided();
    show(20, <PlanResultScreen />);
    expect(await screen.findByTestId("book-self")).toBeTruthy();
    for (const hour of [22.5, 25]) {
      show(hour, <PlanResultScreen />);
      await screen.findByTestId("see-place");
      expect(screen.queryByTestId("book-self")).toBeNull();
      expect(document.body.textContent).not.toMatch(/Book a table|Book it/);
    }
    h.api.asFriendOf(planId, WANJIRU);
    show(25, <PlanResultScreen />);
    await screen.findByTestId("see-place");
    expect(screen.queryByTestId("member-booking")).toBeNull();
  });
  it("no number but a website: its button stands on both pages", async () => {
    contact({ phone: null, whatsapp: null, website: "https://ndizi.example", instagram: "ndizi.example" });
    const { show } = await decided({ own: true });
    show(12, <PlanResultScreen />);
    expect(await screen.findByTestId("reach-site")).toBeTruthy();
    expect(screen.getByTestId("reach-instagram")).toBeTruthy();
    show(12, <PlanBookingScreen />);
    expect(await screen.findByTestId("reach-site")).toBeTruthy();
  });
  it("a phone and WhatsApp: both are offered, and the one that was used is kept with the answer", async () => {
    vi.spyOn(Linking, "openURL").mockResolvedValue(true as never);
    for (const [button, way] of [["call-venue", "call_self"], ["message-venue", "self_whatsapp"]] as const) {
      const { show, bookings } = await decided({ own: true });
      const kept = vi.spyOn(bookings, "recordOwn");
      show(12, <PlanBookingScreen />);
      await screen.findByTestId("message-venue");
      expect(screen.getByTestId("call-venue")).toBeTruthy();
      fireEvent.click(screen.getByTestId(button));
      fireEvent.click(await screen.findByTestId("they-said-yes"));
      await waitFor(() => expect(kept).toHaveBeenCalled());
      expect(kept.mock.calls[0]![3]).toBe(way);
    }
    vi.mocked(Linking.openURL).mockRestore();
  });
  it("a tap that was on its way when the place's answer came falls on nothing", async () => {
    const { show, h } = await decided();
    let go!: () => void;
    const gate = new Promise<void>((r) => (go = r));
    const real = h.client.call.bind(h.client) as (...a: unknown[]) => Promise<unknown>;
    h.client.call = (async (...a: unknown[]) => { if (a[0] === "getPlace") await gate; return real(...a); }) as typeof h.client.call;
    show(20, <PlanResultScreen />);
    await screen.findByTestId("open-night");
    const held = () => getComputedStyle(screen.getByTestId("result-settle")).pointerEvents === "none";
    expect(held()).toBe(false);
    go();
    await screen.findByTestId("see-place");
    expect(held()).toBe(true);
    await waitFor(() => expect(held()).toBe(false), { timeout: 3000 });
  });
});

describe("loading and size", () => {
  it("the vote and the result load in their own shape, and Close is there at once", async () => {
    const { show } = await decided();
    show(12, <PlanResultScreen />);
    expect(screen.getByTestId("result-skeleton")).toBeTruthy();
    expect(screen.queryByTestId("plan-skeleton")).toBeNull();
    const close = screen.getByRole("button", { name: "Close" });
    expect(parseFloat(getComputedStyle(close).height)).toBe(44);
    await screen.findByTestId("winner");
    expect(parseFloat(getComputedStyle(screen.getByRole("button", { name: "Close" })).height)).toBe(44);
    show(12, <PlanVoteScreen />);
    expect(screen.getByTestId("vote-skeleton")).toBeTruthy();
    expect(screen.queryByTestId("plan-skeleton")).toBeNull();
  });
  it("Swipe through is 44 high", async () => {
    clock(10);
    const h = await planHarness();
    const { plan } = await h.client.call("createPlan", { body: { mode: "open", occasion: "dinner", planDate: DAY, proposedWindow: { start: isoAt(DAY, 19 * 60), end: isoAt(DAY, 22 * 60) }, memberIds: [WANJIRU] } });
    h.api.as(WANJIRU).join(plan.id);
    h.api.as(WANJIRU).pitch(plan.id, PLACES[0]!.id);
    env.params = { planId: plan.id };
    render(h.wrap(<PlanVoteScreen />));
    expect(parseFloat(getComputedStyle(await screen.findByRole("button", { name: "Swipe through" })).height)).toBe(44);
  });
});

describe("a narrow phone, or large letters", () => {
  const size = (width: number, fontScale: number) => vi.spyOn(Dimensions, "get").mockReturnValue({ width, height: 700, scale: 2, fontScale });
  afterEach(() => vi.restoreAllMocks());
  it.each([[320, 1, true], [393, 1, false], [393, 2, true]])("%i wide, letters %i: the tag under the name is %s", async (width, letters, under) => {
    size(width, letters);
    clock(10);
    const h = await planHarness();
    const { plan } = await h.client.call("createPlan", { body: { mode: "open", occasion: "dinner", planDate: DAY, proposedWindow: { start: isoAt(DAY, 19 * 60), end: isoAt(DAY, 22 * 60) }, memberIds: [WANJIRU] } });
    h.api.plans.get(plan.id)!.deadline = isoAt(DAY, 17 * 60) as never;
    env.params = { planId: plan.id };
    render(h.wrap(<PlanScreen />));
    await screen.findByTestId("go-pitch");
    expect(screen.queryByTestId("tag-under") !== null).toBe(under);
  });
});

describe("a plan that ends in the day: past words from its planned end, and the way to the night until 6am", () => {
  const NOT_PAST = /tonight|\bon now\b|It's on|Who's coming|See you there|You're booked/i;
  const lunch = async (status: string, book = false) => {
    const p = await decided({ status, book });
    p.row.proposedWindow = { start: isoAt(DAY, 12 * 60 + 30), end: isoAt(DAY, 14 * 60) };
    p.row.agreedWindow = null;
    return p;
  };
  it.each([[14, "locked", false], [15, "happened", false], [19, "booked", true], [25, "locked", false], [29.75, "happened", false]] as const)("%s o'clock, %s", async (hour, status, book) => {
    const { show } = await lunch(status, book);
    show(hour, <PlanScreen />);
    await screen.findByTestId("go-result");
    expect(filled()).toEqual(["open-night"]);
    expect(document.body.textContent).toContain("Who was in");
    expect(document.body.textContent).not.toMatch(NOT_PAST);
    show(hour, <PlanResultScreen />);
    await waitFor(() => expect(screen.getByTestId("headline").textContent).toBe("It was on."));
    expect(screen.getAllByTestId("open-night")).toHaveLength(1);
    expect(screen.queryByTestId("cant-make-it")).toBeNull();
    expect(document.body.textContent).not.toMatch(NOT_PAST);
    if (!book) return;
    show(hour, <PlanBookingScreen />);
    expect((await screen.findByTestId("booked")).textContent).toBe("You had a table.");
    expect(document.body.textContent).not.toMatch(NOT_PAST);
  });
  it.each([[13, "on"], [30, "over"]] as const)("%s o'clock: %s", async (hour, stage) => {
    const { show } = await lunch("happened");
    show(hour, <PlanResultScreen />);
    await waitFor(() => expect(screen.getByTestId("headline").textContent).toBe(stage === "on" ? "It's on." : "That's a wrap."));
    show(hour, <PlanScreen />);
    await screen.findByTestId("go-result");
    expect(filled()).toEqual([stage === "on" ? "open-night" : "go-result"]);
  });
});
