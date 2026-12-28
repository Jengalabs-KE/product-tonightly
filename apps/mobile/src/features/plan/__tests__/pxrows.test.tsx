/** The plan page never says an answer is saved when it is not, nor keeps a line that is no longer true. Made-up people only. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reread } from "../data/told";
import { addDays, dayOf, isoAt } from "../logic/time";
import { PlanMembersScreen } from "../screens/Members";
import { PlanScreen } from "../screens/PlanHome";
import { PlanVoteScreen } from "../screens/Vote";
import { CREW_ID, ME, OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";

const env = vi.hoisted(() => ({
  params: {} as Record<string, string>,
  net: { isConnected: true, isInternetReachable: true },
  // What runs when the page is covered by another.
  cover: [] as Array<() => void>,
}));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => env.params,
    useFocusEffect: (fn: () => void | (() => void)) =>
      React.useEffect(() => {
        const blur = fn();
        if (blur) env.cover.push(blur);
        return blur;
      }, [fn]),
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
const text = () => document.body.textContent ?? "";

const TIME = /^PUT \/plans\/[^/]+\/availability$/;
const PLAN = /^GET \/plans\/[^/]+$/;
const ANSWERS = /^GET \/plans\/[^/]+\/availability$/;
const MINE = "Works for me, your answer";
const CHANGED = "The time has just changed. Have a look, then answer.";
const UNSURE = "We couldn't check if your time answer was saved.";
const LOST = "Your time answer wasn't saved.";

async function seedPlan(h: H, mode?: "open") {
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", ...(mode ? { mode } : {}), crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(r.plan.id);
  h.api.as(OTIENO).join(r.plan.id);
  env.params = { planId: r.plan.id };
  return r.plan.id;
}
const row = (h: H, planId: string) => h.api.plans.get(planId)!;
const answers = (h: H) => h.api.calls.filter((c) => TIME.test(`${c.method} ${c.path}`)).length;

/** An "I decide" plan with my yes from before, shown on the page. */
async function oldYes(mine = true) {
  const h = await planHarness();
  const planId = await seedPlan(h, "open");
  const p = row(h, planId);
  p.iDecide = {
    phase: "asking", rev: 5, place: { name: PLACES[0]!.name, area: null, kind: "place" }, ...p.proposedWindow, timeZone: "Africa/Nairobi", timeFixed: false,
    wallpaper: "night-dinner", inCount: 1, inBeforeChange: 0, changed: null, showName: true, people: null, suggestions: null,
  };
  if (mine) h.api.as(ME).works(planId);
  show(h, <PlanScreen />);
  await find("time-works");
  if (mine) await waitFor(() => expect(label("time-works")).toBe(MINE));
  await rest();
  return { h, planId, change: () => (p.iDecide = { ...p.iDecide!, rev: p.iDecide!.rev + 1, changed: "time" }) };
}
/** Reads the plan again, as another page of it would. */
async function readAgain(h: H) {
  const other = show(h, <PlanMembersScreen />);
  await find("plan-members");
  await rest();
  other.unmount();
}

beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
  env.cover.length = 0;
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => cleanup());

describe("a yes on top of a yes from before", () => {
  it("that never reached the server is not taken as saved", async () => {
    const { h, change } = await oldYes();
    change();
    h.api.setOffline(true);
    fireEvent.click(id("time-works"));
    await waitFor(() => expect(text()).toContain(UNSURE));
    h.api.setOffline(false);
    await readAgain(h);
    expect(text()).toContain(UNSURE);
  });

  it("the second of two quick yeses, refused after the time changed, is told", async () => {
    const { h, change } = await oldYes(false);
    const first = h.api.hold(TIME);
    fireEvent.click(id("time-works"));
    await waitFor(() => expect(answers(h)).toBe(1));
    fireEvent.click(id("time-works"));
    // The first is saved; the time changes before the second arrives.
    const second = h.api.hold(TIME);
    first();
    await waitFor(() => expect(answers(h)).toBe(2));
    change();
    second();
    await waitFor(() => expect(text()).toContain(CHANGED));
  });

  it("refused, with the plan unreadable after it, is told as not saved", async () => {
    const { h, change } = await oldYes();
    change();
    h.api.refuse(PLAN, "Not now.");
    fireEvent.click(id("time-works"));
    await waitFor(() => expect(text()).toContain(CHANGED));
    expect(text()).not.toContain(UNSURE);
  });
});

it("a read that set out before the answer was saved does not take it off the page", async () => {
  const h = await planHarness();
  const planId = await seedPlan(h);
  show(h, <PlanScreen />);
  await find("time-works");
  await rest();
  // An old read: it has its answers already, and lands late.
  const release = h.api.holdReply(ANSWERS);
  act(() => void reread(`${ME}:${planId}`));
  await rest();
  h.api.holdReply(/^nothing$/);
  fireEvent.click(screen.getByTestId("time-works"));
  await waitFor(() => expect(label("time-works")).toBe(MINE));
  await rest();
  release();
  await rest();
  expect(label("time-works")).toBe(MINE);
});

it("a page that is covered leaves the reason for the page on top", async () => {
  const { h, change } = await oldYes();
  change();
  const release = h.api.hold(TIME);
  fireEvent.click(id("time-works"));
  await waitFor(() => expect(answers(h)).toBe(1));
  env.cover.forEach((blur) => blur());
  show(h, <PlanMembersScreen />);
  await find("plan-members");
  release();
  // Both pages are drawn here; on a phone only the one on top is seen.
  expect((await screen.findAllByTestId("plan-note")).at(-1)!.textContent).toContain(CHANGED);
});

it("on a page that stays open, \"couldn't check\" goes once the plan was read", async () => {
  const h = await planHarness();
  await seedPlan(h);
  show(h, <PlanScreen />);
  await find("time-works");
  h.api.setOffline(true);
  fireEvent.click(id("time-works"));
  await waitFor(() => expect(text()).toContain(UNSURE));
  h.api.setOffline(false);
  await readAgain(h);
  expect(text()).not.toContain(UNSURE);
  expect(text()).toContain(LOST);
});

describe("a called-off plan, for somebody who did not vote", () => {
  it("says nothing about how many voted", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    row(h, planId).status = "cancelled";
    show(h, <PlanVoteScreen />);
    await find("plan-vote");
    await rest();
    expect(screen.queryByTestId("voters")).toBeNull();
    expect(text()).not.toMatch(/0 of \d+ voted/);
  });
});
