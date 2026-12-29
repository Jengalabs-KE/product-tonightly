/** The plan page never says an answer is saved when it is not, nor keeps a line that is no longer true. Made-up people only. */
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePlan } from "../data/usePlan";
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

describe("an answer saved after its page was left", () => {
  /** Taps an answer, leaves the page before the reply, opens the plan again, and only then lets the reply come. */
  async function leaveAndReturn(h: H, tap: string) {
    const page = show(h, <PlanScreen />);
    await find("time-works");
    await rest();
    const release = h.api.hold(TIME);
    const before = answers(h);
    fireEvent.click(id(tap));
    await waitFor(() => expect(answers(h)).toBe(before + 1));
    page.unmount();
    show(h, <PlanScreen />);
    await find("time-works");
    await rest();
    release();
    await rest();
  }

  it("shows a first answer on the page opened again", async () => {
    const h = await planHarness();
    await seedPlan(h);
    await leaveAndReturn(h, "time-works");
    await waitFor(() => expect(label("time-works")).toBe(MINE));
  });

  it("shows a changed answer on the page opened again", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(ME).works(planId);
    await leaveAndReturn(h, "time-cant");
    await waitFor(() => expect(label("time-cant")).toBe("Can't make it, your answer"));
    expect(label("time-works")).not.toBe(MINE);
  });
});

/** The plan's data alone, as a page has it. */
async function hookOn(h: H, planId: string) {
  const hook = renderHook(() => usePlan(planId, { realtime: null }), { wrapper: ({ children }) => h.wrap(children) });
  await waitFor(() => expect(hook.result.current.data).not.toBeNull());
  await rest();
  return hook;
}
const reads = (h: H) => h.api.calls.filter((c) => c.method === "GET" && ANSWERS.test(`${c.method} ${c.path}`)).length;

it("an answer whose reply is lost is not told as unsaved because another change was saved meanwhile", async () => {
  const h = await planHarness();
  const planId = await seedPlan(h);
  const hook = await hookOn(h, planId);
  const release = h.api.holdReply(ANSWERS);
  const before = reads(h);
  const { plan } = hook.result.current.data!;
  let out: Promise<{ ok: boolean }>;
  act(() => {
    out = hook.result.current.ask(
      { about: "time", lost: LOST, unsure: UNSURE, held: (b) => b.availability?.answers.some((a) => a.userId === ME) },
      // The server takes it; the reply never gets here.
      () => h.client.call("putAvailability", { params: { planId: plan.id }, body: { answer: "works" } }).then(() => Promise.reject(new Error("The reply was lost."))),
    );
  });
  // The look after the lost reply has set out; another change is saved before it lands.
  await waitFor(() => expect(reads(h)).toBe(before + 1));
  await rest();
  act(() => hook.result.current.patch((b) => ({ ...b })));
  release();
  await act(async () => expect((await out).ok).toBe(true));
  expect(hook.result.current.data!.availability!.answers.map((a) => a.userId)).toContain(ME);
});

it("a plan that keeps being changed while it is read is not read without end, and shows what was saved", async () => {
  const h = await planHarness();
  const planId = await seedPlan(h);
  const hook = await hookOn(h, planId);
  const before = reads(h);
  let release = h.api.holdReply(ANSWERS);
  let done = false;
  let out: Promise<unknown>;
  act(() => {
    out = hook.result.current.refresh().finally(() => (done = true));
  });
  let saves = 0;
  while (!done && saves < 8) {
    await rest();
    act(() => hook.result.current.patch((b) => ({ ...b, plan: { ...b.plan, title: `saved ${++saves}` } })));
    const landing = release;
    release = h.api.holdReply(ANSWERS);
    landing();
    await rest();
  }
  // The last read is handed back, so a change can be judged by it; the page keeps the newer copy.
  await act(async () => expect(await out).not.toBeNull());
  expect(reads(h) - before).toBe(3);
  expect(hook.result.current.data!.plan.title).toBe(`saved ${saves}`);
});

it("the second of two quick yeses is told also when the page was left", async () => {
  const h = await planHarness();
  const planId = await seedPlan(h, "open");
  const p = row(h, planId);
  p.iDecide = {
    phase: "asking", rev: 5, place: { name: PLACES[0]!.name, area: null, kind: "place" }, ...p.proposedWindow, timeZone: "Africa/Nairobi", timeFixed: false,
    wallpaper: "night-dinner", inCount: 1, inBeforeChange: 0, changed: null, showName: true, people: null, suggestions: null,
  };
  const page = show(h, <PlanScreen />);
  await find("time-works");
  await rest();
  const first = h.api.hold(TIME);
  fireEvent.click(id("time-works"));
  await waitFor(() => expect(answers(h)).toBe(1));
  fireEvent.click(id("time-works"));
  page.unmount();
  const second = h.api.hold(TIME);
  first();
  await waitFor(() => expect(answers(h)).toBe(2));
  p.iDecide = { ...p.iDecide!, rev: p.iDecide!.rev + 1, changed: "time" };
  second();
  await rest();
  show(h, <PlanScreen />);
  await find("time-works");
  await waitFor(() => expect(text()).toContain(CHANGED));
});

it("the same answer tapped again with no connection leaves no line once the plan is read", async () => {
  const h = await planHarness();
  const planId = await seedPlan(h);
  h.api.as(ME).works(planId);
  show(h, <PlanScreen />);
  await find("time-works");
  await waitFor(() => expect(label("time-works")).toBe(MINE));
  await rest();
  h.api.setOffline(true);
  fireEvent.click(id("time-works"));
  await waitFor(() => expect(text()).toContain(UNSURE));
  h.api.setOffline(false);
  await readAgain(h);
  expect(text()).not.toContain(UNSURE);
  expect(text()).not.toContain(LOST);
});

it("a read that set out before a vote was saved does not take it off the page", async () => {
  const h = await planHarness();
  const planId = await seedPlan(h);
  h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
  show(h, <PlanVoteScreen />);
  const group = await screen.findByRole("radiogroup");
  const mine = () => within(screen.getByRole("radiogroup")).getAllByRole("radio")[0]!;
  await rest();
  // An old read: it has my votes already (none), and lands late.
  const release = h.api.holdReply(/^GET \/plans\/[^/]+\/votes/);
  act(() => void reread(`${ME}:${planId}`));
  await rest();
  h.api.holdReply(/^nothing$/);
  fireEvent.click(within(group).getAllByRole("radio")[0]!);
  await rest();
  expect(mine().getAttribute("aria-checked")).toBe("true");
  release();
  await rest(120);
  expect(mine().getAttribute("aria-checked")).toBe("true");
});

describe("the last of the small rows", () => {
  const VOTES = /^GET \/plans\/[^/]+\/votes/;
  const VOTE = /^(PUT|POST|DELETE) \/plans\/[^/]+\/.*vote/;

  async function pitched() {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    const hook = await hookOn(h, planId);
    await waitFor(() => expect(hook.result.current.data!.pitches).toHaveLength(1));
    return { h, planId, hook, pitchId: hook.result.current.data!.pitches[0]!.id };
  }

  it("a refused vote is told plainly when other changes are saved during every read after it", async () => {
    const { h, hook, pitchId } = await pitched();
    h.api.refuse(VOTE, "Voting is paused for a moment.", 1);
    let release = h.api.holdReply(ANSWERS);
    let done = false;
    let out: Promise<{ ok: boolean; message?: string }>;
    act(() => {
      out = hook.result.current.vote(pitchId, "in").finally(() => (done = true));
    });
    for (let saves = 0; !done && saves < 8; saves++) {
      await rest();
      act(() => hook.result.current.patch((b) => ({ ...b })));
      const landing = release;
      release = h.api.holdReply(ANSWERS);
      landing();
      await rest();
    }
    await act(async () => expect(await out).toMatchObject({ ok: false, message: "Voting is paused for a moment." }));
  });

  it("a vote that waited for a connection stays on the page when an old read lands after it was sent", async () => {
    const { h, hook, pitchId } = await pitched();
    h.api.setOffline(true);
    await act(async () => void (await hook.result.current.vote(pitchId, "in")));
    h.api.setOffline(false);
    // An old read: it has my votes already (none), and lands late.
    const release = h.api.holdReply(VOTES);
    act(() => void hook.result.current.refresh());
    await rest();
    // The read that follows the sending never lands here, so only the old one does.
    const later = h.api.holdReply(ANSWERS);
    act(() => void hook.result.current.flush());
    await rest();
    release();
    await rest(120);
    expect(hook.result.current.data!.votes.get(pitchId)).toBe("in");
    later();
    await rest();
  });

  it("time answers that cannot be read do not take a saved answer off the page", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(ME).works(planId);
    const hook = await hookOn(h, planId);
    expect(hook.result.current.data!.availability!.answers.map((a) => a.userId)).toContain(ME);
    h.api.refuse(ANSWERS, "That didn't work.", 1);
    await act(async () => void (await hook.result.current.refresh()));
    expect(hook.result.current.data!.availability?.answers.map((a) => a.userId)).toContain(ME);
  });

  it("nor do they show an old answer for a time that has moved since", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(ME).works(planId);
    const hook = await hookOn(h, planId);
    expect(hook.result.current.data!.availability!.answers).not.toHaveLength(0);
    const p = row(h, planId);
    const later = (t: string) => new Date(Date.parse(t) + 3_600_000).toISOString();
    p.proposedWindow = { start: later(p.proposedWindow!.start), end: later(p.proposedWindow!.end) };
    h.api.refuse(ANSWERS, "That didn't work.", 1);
    await act(async () => void (await hook.result.current.refresh()));
    expect(hook.result.current.data!.plan.proposedWindow).toEqual(p.proposedWindow);
    expect(hook.result.current.data!.availability).toBeNull();
    // Read again, the answers are there.
    await act(async () => void (await hook.result.current.refresh()));
    expect(hook.result.current.data!.availability).not.toBeNull();
  });

  it("a vote refused after its page was left is not shown as given when the plan is opened again with no connection", async () => {
    const { h, planId, hook, pitchId } = await pitched();
    h.api.refuse(VOTE, "Voting is paused for a moment.", 1);
    const release = h.api.hold(VOTE);
    let out: Promise<unknown>;
    act(() => {
      out = hook.result.current.vote(pitchId, "in");
    });
    await rest();
    hook.unmount();
    h.api.setOffline(true);
    release();
    await act(async () => void (await out));
    const again = renderHook(() => usePlan(planId, { realtime: null }), { wrapper: ({ children }) => h.wrap(children) });
    await rest();
    expect(again.result.current.data!.votes.get(pitchId)).toBeUndefined();
  });

  it("a person taken off a plan no longer sees the copy they had", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const hook = await hookOn(h, planId);
    const p = row(h, planId);
    p.members = p.members.filter((m) => m.userId !== ME);
    await act(async () => void (await hook.result.current.refresh()));
    expect(hook.result.current.notFound).toBe(true);
    expect(hook.result.current.data).toBeNull();
    // Nor when the plan is opened again with no connection.
    hook.unmount();
    h.api.setOffline(true);
    const again = renderHook(() => usePlan(planId, { realtime: null }), { wrapper: ({ children }) => h.wrap(children) });
    await rest();
    expect(again.result.current.data).toBeNull();
  });

  /** Taken off the plan, with what the page holds from before. */
  async function takenOff() {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const hook = await hookOn(h, planId);
    const off = () => {
      const p = row(h, planId);
      p.members = p.members.filter((m) => m.userId !== ME);
    };
    const reopened = async () => {
      h.api.setOffline(true);
      const again = renderHook(() => usePlan(planId, { realtime: null }), { wrapper: ({ children }) => h.wrap(children) });
      await rest();
      return again.result.current.data;
    };
    return { h, hook, off, reopened };
  }

  it("the copy does not come back with a read that set out before the refusal and lands after it", async () => {
    const { h, hook, off, reopened } = await takenOff();
    const late = h.api.holdReply(ANSWERS);
    let old: Promise<unknown>;
    act(() => void (old = hook.result.current.refresh()));
    await rest();
    off();
    await act(async () => void (await hook.result.current.refresh()));
    expect(hook.result.current.data).toBeNull();
    late();
    await act(async () => void (await old));
    expect(hook.result.current.data).toBeNull();
    expect(hook.result.current.notFound).toBe(true);
    hook.unmount();
    expect(await reopened()).toBeNull();
  });

  it("the copy goes too when the page was left before the refusal came", async () => {
    const { h, hook, off, reopened } = await takenOff();
    off();
    // Every part of the read waits: the first refusal ends it.
    const release = h.api.hold(/^GET \/plans\//);
    let out: Promise<unknown>;
    act(() => void (out = hook.result.current.refresh()));
    await rest();
    hook.unmount();
    release();
    await act(async () => void (await out));
    expect(await reopened()).toBeNull();
  });
});
