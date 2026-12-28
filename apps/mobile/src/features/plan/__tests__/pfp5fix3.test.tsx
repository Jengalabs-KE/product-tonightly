/** The plan screens after the third check: a refused yes to a new time is told, an older answer never replaces a newer one, and a slow save says so. Made-up people only. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, dayOf, isoAt } from "../logic/time";
import { PlanMembersScreen } from "../screens/Members";
import { PlanScreen } from "../screens/PlanHome";
import { CREW_ID, ME, OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";

const env = vi.hoisted(() => ({ params: {} as Record<string, string>, net: { isConnected: true, isInternetReachable: true } }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => env.params,
    useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]),
    usePathname: () => "/",
    Stack: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.mock("expo-network", () => ({ useNetworkState: () => env.net }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("expo-contacts", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: false })), getContactsAsync: vi.fn(async () => ({ data: [] })), Fields: { PhoneNumbers: "phoneNumbers" } }));
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), getCurrentPositionAsync: vi.fn(), Accuracy: { Balanced: 3 } }));
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: false })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));

vi.setConfig({ testTimeout: 20_000 });

type H = Awaited<ReturnType<typeof planHarness>>;
const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);
const label = (t: string) => id(t).getAttribute("aria-label");
const show = (h: H, ui: ReactNode) => render(h.wrap(ui));
const rest = (ms = 60) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

const TIME = /^PUT \/plans\/[^/]+\/availability$/;
const WINDOW = /^POST \/plans\/[^/]+\/window$/;
const LET_IN = /\/approve$/;
const MINE = "Works for me, your answer";
const CHANGED = "The time has just changed. Have a look, then answer.";

async function seedPlan(h: H, mode?: "open") {
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", ...(mode ? { mode } : {}), crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(r.plan.id);
  h.api.as(OTIENO).join(r.plan.id);
  env.params = { planId: r.plan.id };
  return r.plan.id;
}
const row = (h: H, planId: string) => h.api.plans.get(planId)!;
/** The time answers that reached the server, in order. */
const answers = (h: H) => h.api.calls.filter((c) => TIME.test(`${c.method} ${c.path}`)).map((c) => (c.body as { answer: string }).answer);

beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => cleanup());

describe("a yes to a new time, refused, when the plan still holds the yes to the old time", () => {
  /** An "I decide" plan with my yes from before; its time changes while the page still shows the old one. */
  async function oldYes() {
    const h = await planHarness();
    const planId = await seedPlan(h, "open");
    const p = row(h, planId);
    p.iDecide = {
      phase: "asking", rev: 5, place: { name: PLACES[0]!.name, area: null, kind: "place" }, ...p.proposedWindow, timeZone: "Africa/Nairobi", timeFixed: false,
      wallpaper: "night-dinner", inCount: 1, inBeforeChange: 0, changed: null, showName: true, people: null, suggestions: null,
    };
    h.api.as(ME).works(planId);
    show(h, <PlanScreen />);
    await waitFor(() => expect(label("time-works")).toBe(MINE));
    await rest();
    p.iDecide = { ...p.iDecide, rev: 6, changed: "time" };
    return h;
  }

  it("page open: the reason is told and stays after later reads", async () => {
    const h = await oldYes();
    fireEvent.click(id("time-works"));
    expect(await screen.findByText(CHANGED)).toBeTruthy();
    // Another page of the plan reads it again.
    show(h, <PlanMembersScreen />);
    await find("plan-members");
    await rest();
    expect(screen.getByText(CHANGED)).toBeTruthy();
  });

  it("page left: the next page tells it, and a later read does not take it away", async () => {
    const h = await oldYes();
    const release = h.api.hold(TIME);
    fireEvent.click(id("time-works"));
    await waitFor(() => expect(answers(h)).toHaveLength(1));
    cleanup();
    release();
    await rest();
    for (const ui of [<PlanMembersScreen key="m" />, <PlanScreen key="p" />]) {
      show(h, ui);
      await find("plan-note");
      await rest();
      expect(id("plan-note").textContent).toBe(`Your time answer wasn't saved. ${CHANGED}`);
      cleanup();
    }
  });
});

describe("a time answer that waits its turn is not sent once a newer one was made", () => {
  it("page open: only the first and the last are sent", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    const release = h.api.hold(TIME);
    fireEvent.click(id("time-works"));
    await waitFor(() => expect(answers(h)).toHaveLength(1));
    fireEvent.click(id("time-cant"));
    fireEvent.click(id("time-works"));
    release();
    await waitFor(() => expect(answers(h).length).toBeGreaterThan(1));
    await rest();
    expect(answers(h)).toEqual(["works", "works"]);
    expect(row(h, planId).availability.get(ME)?.answer).toBe("works");
    expect(label("time-works")).toBe(MINE);
    expect(document.body.textContent).not.toMatch(/wasn't|couldn't check/);
  });

  it("page left: the answer given on the page opened again stands", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    const release = h.api.hold(TIME);
    fireEvent.click(id("time-works"));
    await waitFor(() => expect(answers(h)).toHaveLength(1));
    fireEvent.click(id("time-cant"));
    cleanup();
    h.api.hold(/^nothing$/);
    show(h, <PlanScreen />);
    fireEvent.click(await find("time-works"));
    await waitFor(() => expect(row(h, planId).availability.get(ME)?.answer).toBe("works"));
    release();
    await rest();
    expect(answers(h)).toEqual(["works", "works"]);
    expect(row(h, planId).availability.get(ME)?.answer).toBe("works");
    expect(row(h, planId).members.find((m) => m.userId === ME)!.state).toBe("in");
    expect(label("time-works")).toBe(MINE);
    expect(screen.queryByTestId("plan-note")).toBeNull();
  });
});

describe("no answer from the server yet", () => {
  const STILL = "Still sending…";
  /** Nothing at first, the words after about 3 seconds, and gone with the answer. */
  async function slow(h: H, route: RegExp, tap: () => void) {
    const release = h.api.hold(route);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true });
    try {
      tap();
      await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
      expect(screen.queryByText(STILL)).toBeNull();
      await act(async () => { await vi.advanceTimersByTimeAsync(1_500); });
      expect(screen.getAllByText(STILL)).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
    release();
    await waitFor(() => expect(screen.queryByText(STILL)).toBeNull());
  }

  it("time answer: says it is still sending", async () => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    await slow(h, TIME, () => fireEvent.click(id("time-works")));
    expect(label("time-works")).toBe(MINE);
  });

  it("Time agreed: says it is still sending", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(WANJIRU).works(planId);
    show(h, <PlanScreen />);
    await find("confirm-time");
    await slow(h, WINDOW, () => fireEvent.click(id("confirm-time")));
    expect(screen.getByText(/^Time agreed:/)).toBeTruthy();
  });

  it("Let in: says it is still sending, for that person only", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    for (const m of row(h, planId).members) if (m.userId !== ME) m.joinApproved = false;
    const letIn = () => screen.queryAllByRole("button", { name: /^Let .+ in$/ });
    show(h, <PlanMembersScreen />);
    await waitFor(() => expect(letIn()).toHaveLength(2));
    await slow(h, LET_IN, () => fireEvent.click(letIn()[0]!));
    expect(letIn()).toHaveLength(1);
  });
});
