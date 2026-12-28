/** The plan screens after the first check of the premium feel: words the totals prove, limits, and refusals nobody loses. Made-up people only. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HapticsProvider } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetPerson } from "@/src/shell/personMemory";
import { localBookings } from "../data/booking";
import { addDays, dayOf, isoAt } from "../logic/time";
import { PlanBookingScreen } from "../screens/Booking";
import { PlanMembersScreen } from "../screens/Members";
import { NewPlanScreen } from "../screens/NewPlan";
import { PlanPitchScreen } from "../screens/Pitch";
import { PlanScreen } from "../screens/PlanHome";
import { PlanResultScreen } from "../screens/Result";
import { PlanVoteScreen } from "../screens/Vote";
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
const felt = vi.fn();
const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);
const label = (t: string) => id(t).getAttribute("aria-label");
const show = (h: H, ui: ReactNode) => render(h.wrap(<HapticsProvider engine={felt}>{ui}</HapticsProvider>));
const buzzed = (kind: string) => felt.mock.calls.filter((c) => c[0] === kind).length;
const rest = (ms = 60) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
/** The limit the votes have (data/outbox.ts), passed at once. */
const pastTheLimit = async (go: () => unknown) => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true });
  try {
    await go();
    await act(async () => { await vi.advanceTimersByTimeAsync(15_100); });
  } finally {
    vi.useRealTimers();
  }
};

const NO = "That didn't work just now.";
const UNREACHED = "We can't reach Plansy right now. Check your connection and try again.";
const TIME = /^PUT \/plans\/[^/]+\/availability$/;
const WINDOW = /\/window$/;
const LET_IN = /\/approve$/;
const UNDO = /^DELETE \//;
const PITCH = /^POST \/plans\/[^/]+\/pitches$/;
const READ = /^GET \/plans\/[^/]+$/;

async function seedPlan(h: H) {
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(r.plan.id);
  h.api.as(OTIENO).join(r.plan.id);
  env.params = { planId: r.plan.id };
  return r.plan.id;
}
const row = (h: H, planId: string) => h.api.plans.get(planId)!;
const member = (h: H, planId: string, who: string) => row(h, planId).members.find((m) => m.userId === who)!;

beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => cleanup());

describe("the moment says only what the totals prove", () => {
  /** I vote last, and somebody has not voted at all. */
  async function lastVote(h: H, planId: string, before?: () => void) {
    const p = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    return async (voters: string[]) => {
      for (const v of voters) h.api.as(v).vote(planId, p, "in");
      show(h, <PlanVoteScreen />);
      await find(`vote-card-${p}`);
      before?.();
      fireEvent.click(screen.getByRole("radio", { name: "In" }));
      expect((await find("everyone-in")).textContent).toBe(`Everyone who voted is in for ${PLACES[0]!.name}.`);
      expect(screen.queryByText(/Everyone's in/)).toBeNull();
    };
  }

  it("someone voted, then said they can't make it; another person has not voted", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const vote = await lastVote(h, planId);
    member(h, planId, OTIENO).state = "out";
    await vote([OTIENO]);
  });

  it("someone joined while the page was open, and has not voted", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    row(h, planId).members = row(h, planId).members.filter((m) => m.userId !== OTIENO);
    const vote = await lastVote(h, planId, () => h.api.as(OTIENO).join(planId));
    await vote([WANJIRU]);
  });

  it("a guest who said maybe has not voted", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    row(h, planId).coming = { count: 3, maybe: 1, setByHand: false, names: [] };
    const vote = await lastVote(h, planId);
    await vote([WANJIRU, OTIENO]);
  });
});

describe("Confirm this time", () => {
  async function asking(h: H) {
    const planId = await seedPlan(h);
    h.api.as(WANJIRU).works(planId);
    show(h, <PlanScreen />);
    return { planId, button: await find("confirm-time") };
  }

  it("shows as agreed at the tap, and asks again with the reason when refused", async () => {
    const h = await planHarness();
    const { button } = await asking(h);
    h.api.refuse(WINDOW, NO);
    const release = h.api.hold(WINDOW);
    fireEvent.click(button);
    expect(screen.getByText(/^Time agreed:/)).toBeTruthy();
    expect(id("time-question").textContent).toBe("The time is set");
    release();
    expect(await screen.findByText(NO)).toBeTruthy();
    expect(screen.queryByText(/^Time agreed:/)).toBeNull();
    expect(id("confirm-time")).toBeTruthy();
    expect(buzzed("error")).toBe(1);
  });

  it("refused after the page was left: the next page never says agreed, with no internet either, and says why", async () => {
    const h = await planHarness();
    const { button } = await asking(h);
    h.api.refuse(WINDOW, NO);
    const release = h.api.hold(WINDOW);
    fireEvent.click(button);
    cleanup();
    release();
    await rest();
    h.api.setOffline(true);
    env.net = { isConnected: false, isInternetReachable: false };
    show(h, <PlanScreen />);
    await find("confirm-time");
    expect(screen.queryByText(/^Time agreed:/)).toBeNull();
    expect(id("plan-note").textContent).toBe(`The time wasn't confirmed. ${NO}`);
  });

  it("no other page reads it as agreed before the server has said so", async () => {
    const h = await planHarness();
    const { button } = await asking(h);
    h.api.hold(WINDOW);
    fireEvent.click(button);
    cleanup();
    // At once, from the copy the pages share, before any read of its own.
    show(h, <PlanScreen />);
    expect(id("confirm-time")).toBeTruthy();
    expect(screen.queryByText(/^Time agreed:/)).toBeNull();
  });

  it("a read that lands before the answer does not show the question again", async () => {
    const h = await planHarness();
    // The page reads the whole plan again every 15 seconds.
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      const { planId, button } = await asking(h);
      const release = h.api.hold(WINDOW);
      const reads = () => h.api.calls.filter((c) => c.method === "GET" && c.path === `/plans/${planId}`).length;
      fireEvent.click(button);
      const before = reads();
      act(() => { vi.advanceTimersByTime(15_000); });
      await rest();
      expect(reads()).toBeGreaterThan(before);
      expect(screen.getByText(/^Time agreed:/)).toBeTruthy();
      release();
      await rest();
      expect(screen.getByText(/^Time agreed:/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("never answered: after the limit it asks again and says why; a late yes takes that back", async () => {
    const h = await planHarness();
    const { button } = await asking(h);
    const release = h.api.hold(WINDOW);
    await pastTheLimit(() => fireEvent.click(button));
    expect(await screen.findByText(UNREACHED)).toBeTruthy();
    expect(id("confirm-time")).toBeTruthy();
    release();
    expect(await screen.findByText(/^Time agreed:/)).toBeTruthy();
    expect(screen.queryByText(UNREACHED)).toBeNull();
  });
});

describe("the time answer", () => {
  const MINE = "Works for me, your answer";

  it("never answered: the next answer goes after the limit, and is the one that stands", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    h.api.hold(TIME);
    const sent = () => h.api.calls.filter((c) => TIME.test(`${c.method} ${c.path}`)).length;
    await pastTheLimit(async () => {
      fireEvent.click(id("time-works"));
      // The first is with the server, which never answers; only later calls get through.
      await waitFor(() => expect(sent()).toBe(1));
      h.api.hold(/^nothing$/);
      fireEvent.click(id("time-cant"));
    });
    await waitFor(() => expect(h.api.calls.filter((c) => TIME.test(`${c.method} ${c.path}`)).map((c) => (c.body as { answer: string }).answer)).toEqual(["works", "cant"]));
    await waitFor(() => expect(row(h, planId).availability.get(ME)?.answer).toBe("cant"));
    await rest();
    expect(label("time-cant")).toBe("Can't make it, your answer");
    // The first one's failure is not said under the second, which was saved.
    expect(screen.queryByText(UNREACHED)).toBeNull();
  });

  it("never answered: the mark goes, with the reason; a late yes brings it back and takes the reason away", async () => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    const release = h.api.hold(TIME);
    await pastTheLimit(() => fireEvent.click(id("time-works")));
    expect(await screen.findByText(UNREACHED)).toBeTruthy();
    expect(label("time-works")).not.toBe(MINE);
    release();
    await waitFor(() => expect(label("time-works")).toBe(MINE));
    expect(screen.queryByText(UNREACHED)).toBeNull();
  });

  it("refused after the page was left: the next page of the plan says why, until it is tapped away", async () => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    h.api.refuse(TIME, NO);
    const release = h.api.hold(TIME);
    fireEvent.click(id("time-works"));
    cleanup();
    release();
    await rest();
    expect(buzzed("error")).toBe(0);
    show(h, <PlanMembersScreen />);
    expect((await find("plan-note")).textContent).toBe(`Your time answer wasn't saved. ${NO}`);
    cleanup();
    show(h, <PlanScreen />);
    fireEvent.click(await find("plan-note"));
    expect(screen.queryByTestId("plan-note")).toBeNull();
    cleanup();
    show(h, <PlanScreen />);
    await find("time-works");
    expect(screen.queryByTestId("plan-note")).toBeNull();
  });

  it("a page already open when the refusal comes says it at once; the same answer, given again, takes it away", async () => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    h.api.refuse(TIME, NO);
    const release = h.api.hold(TIME);
    fireEvent.click(id("time-works"));
    cleanup();
    show(h, <PlanScreen />);
    await find("time-works");
    expect(screen.queryByTestId("plan-note")).toBeNull();
    release();
    await find("plan-note");
    h.api.refuse(/^nothing$/, NO);
    fireEvent.click(id("time-works"));
    await waitFor(() => expect(screen.queryByTestId("plan-note")).toBeNull());
    await waitFor(() => expect(label("time-works")).toBe(MINE));
  });

  it("no answer in time, after the page was left: said on the next page, and taken back by a late yes", async () => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    const release = h.api.hold(TIME);
    await pastTheLimit(() => {
      fireEvent.click(id("time-works"));
      cleanup();
    });
    show(h, <PlanScreen />);
    expect((await find("plan-note")).textContent).toBe(`Your time answer wasn't saved. ${UNREACHED}`);
    release();
    await waitFor(() => expect(label("time-works")).toBe(MINE));
    expect(screen.queryByTestId("plan-note")).toBeNull();
  });

  it("what was refused goes when the person leaves the app", async () => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    h.api.refuse(TIME, NO);
    const release = h.api.hold(TIME);
    fireEvent.click(id("time-works"));
    cleanup();
    release();
    await rest();
    forgetPerson();
    show(h, <PlanScreen />);
    await find("time-works");
    expect(screen.queryByTestId("plan-note")).toBeNull();
  });

  it("saved, but the read after it fails: the answer stays", async () => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    h.api.refuse(READ, NO);
    fireEvent.click(id("time-works"));
    await rest(150);
    expect(label("time-works")).toBe(MINE);
  });

  it("an answer that fails, then one that is saved: the first one's error does not stay", async () => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    h.api.refuse(TIME, NO, 1);
    const release = h.api.hold(TIME);
    fireEvent.click(id("time-works"));
    fireEvent.click(id("time-cant"));
    release();
    await waitFor(() => expect(h.api.calls.filter((c) => TIME.test(`${c.method} ${c.path}`))).toHaveLength(2));
    await waitFor(() => expect(label("time-cant")).toBe("Can't make it, your answer"));
    await rest();
    expect(screen.queryByText(NO)).toBeNull();
  });
});

describe("Let in, and Undo on a pitch", () => {
  async function waiting(h: H) {
    const planId = await seedPlan(h);
    member(h, planId, WANJIRU).joinApproved = false;
    show(h, <PlanMembersScreen />);
    return { planId, button: await screen.findByRole("button", { name: /^Let .+ in$/ }) };
  }
  const letIn = () => screen.queryByRole("button", { name: /^Let .+ in$/ });

  it("Let in, never answered: put back after the limit with the reason; a late yes lets them in", async () => {
    const h = await planHarness();
    const { button } = await waiting(h);
    const release = h.api.hold(LET_IN);
    await pastTheLimit(() => fireEvent.click(button));
    expect(await screen.findByText(UNREACHED)).toBeTruthy();
    expect(letIn()).toBeTruthy();
    release();
    await waitFor(() => expect(letIn()).toBeNull());
    expect(screen.queryByText(UNREACHED)).toBeNull();
  });

  it("Let in, refused after the page was left: the next page says who and why", async () => {
    const h = await planHarness();
    const { planId, button } = await waiting(h);
    h.api.refuse(LET_IN, NO);
    const release = h.api.hold(LET_IN);
    fireEvent.click(button);
    cleanup();
    release();
    await rest();
    show(h, <PlanMembersScreen />);
    expect((await find("plan-note")).textContent).toBe(`${member(h, planId, WANJIRU).firstName} wasn't let in. ${NO}`);
    expect(letIn()).toBeTruthy();
  });

  async function pitched(h: H) {
    const planId = await seedPlan(h);
    const p = h.api.as(ME).pitch(planId, PLACES[1]!.id);
    show(h, <PlanPitchScreen />);
    await find(`pitch-${p}`);
    return { p, undo: screen.getByRole("button", { name: `Take back ${PLACES[1]!.name}` }) };
  }

  it("Undo, never answered: the pitch is back after the limit with the reason; a late yes takes it away", async () => {
    const h = await planHarness();
    const { p, undo } = await pitched(h);
    const release = h.api.hold(UNDO);
    await pastTheLimit(() => fireEvent.click(undo));
    expect(await screen.findByText(UNREACHED)).toBeTruthy();
    expect(id(`pitch-${p}`)).toBeTruthy();
    release();
    await waitFor(() => expect(screen.queryByTestId(`pitch-${p}`)).toBeNull());
    expect(screen.queryByText(UNREACHED)).toBeNull();
  });

  it("Undo, refused after the page was left: the next page says so", async () => {
    const h = await planHarness();
    const { undo } = await pitched(h);
    h.api.refuse(UNDO, NO);
    const release = h.api.hold(UNDO);
    fireEvent.click(undo);
    cleanup();
    release();
    await rest();
    show(h, <PlanVoteScreen />);
    expect((await find("plan-note")).textContent).toBe(`${PLACES[1]!.name} is still in the plan. ${NO}`);
  });

  it("a pitch refused after the page was left is told too", async () => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanPitchScreen />);
    fireEvent.change(await find("pitch-search"), { target: { value: PLACES[1]!.name.slice(0, 5) } });
    const button = await screen.findByRole("button", { name: `Pitch ${PLACES[1]!.name}` });
    h.api.refuse(PITCH, NO);
    const release = h.api.hold(PITCH);
    fireEvent.click(button);
    cleanup();
    release();
    await rest();
    show(h, <PlanScreen />);
    expect((await find("plan-note")).textContent).toBe(`${PLACES[1]!.name} wasn't pitched. ${NO}`);
  });

  it("while an Undo is on its way the same place can't be pitched", async () => {
    const h = await planHarness();
    const { undo } = await pitched(h);
    fireEvent.change(id("pitch-search"), { target: { value: PLACES[1]!.name.slice(0, 5) } });
    await find(`result-${PLACES[1]!.id}`);
    const release = h.api.hold(UNDO);
    fireEvent.click(undo);
    const again = () => screen.getByRole("button", { name: `Pitch ${PLACES[1]!.name}` }) as HTMLButtonElement;
    expect(again().disabled || again().getAttribute("aria-disabled") === "true").toBe(true);
    fireEvent.click(again());
    expect(h.api.calls.filter((c) => PITCH.test(`${c.method} ${c.path}`))).toHaveLength(0);
    release();
    await waitFor(() => expect(again().disabled || again().getAttribute("aria-disabled") === "true").toBe(false));
  });
});

describe("a table booked earlier is not news", () => {
  it("whose first read failed: it shows without the settle or the tap", async () => {
    const port = localBookings({ optedIn: () => false });
    const h = await planHarness({ bookings: port });
    const planId = await seedPlan(h);
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    h.api.lock(planId);
    port.get = async () => { throw new Error("made-up failed read"); };
    show(h, <PlanBookingScreen />);
    await rest();
    // The next read works: the port tells the page.
    await act(async () => { await port.recordOwn(planId, a, { venue: PLACES[0]!.name, planDate: dayOf(new Date()), time: 20 * 60, window: null, partySize: 3, name: "Amani", notes: "" }, "call_self", "yes"); });
    const booked = await find("booked");
    await rest();
    expect(buzzed("success")).toBe(0);
    expect(screen.queryAllByTestId("swapped").some((el) => el.contains(booked))).toBe(false);
  });
});

describe("for a screen reader", () => {
  const was = Platform.OS;
  let say: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { say = vi.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined); });
  afterEach(() => {
    Platform.OS = was;
    say.mockRestore();
  });
  const said = (line: string) => say.mock.calls.filter((c: unknown[]) => c[0] === line).length;

  it("the next card is only for the eye", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).pitch(planId, PLACES[1]!.id);
    env.params = { planId, mode: "swipe" };
    show(h, <PlanVoteScreen />);
    expect((await find("next-card")).getAttribute("aria-hidden")).toBe("true");
  });

  it("the moment is announced once, and not when it was already so", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const p = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    for (const w of [WANJIRU, OTIENO]) h.api.as(w).vote(planId, p, "in");
    show(h, <PlanVoteScreen />);
    await find(`vote-card-${p}`);
    Platform.OS = "ios";
    fireEvent.click(screen.getByRole("radio", { name: "In" }));
    await find("everyone-in");
    const line = `Everyone who voted is in for ${PLACES[0]!.name}.`;
    await waitFor(() => expect(said(line)).toBe(1));
    cleanup();
    Platform.OS = was;
    show(h, <PlanVoteScreen />);
    await find("everyone-in");
    await rest();
    expect(said(line)).toBe(1);
  });

  it("booking: what is being saved, then the table, each once", async () => {
    const port = localBookings({ optedIn: () => false });
    const h = await planHarness({ bookings: port });
    const planId = await seedPlan(h);
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    h.api.lock(planId);
    show(h, <PlanBookingScreen />);
    fireEvent.click(await find("message-venue"));
    const yes = await find("they-said-yes");
    Platform.OS = "ios";
    fireEvent.click(yes);
    await find("booked");
    await waitFor(() => expect(said("You're booked.")).toBe(1));
    expect(said("Saving what they said…")).toBe(1);
  });

  it("offline while deciding: the offline line is outside the block with its own label", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const p = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, p, "in");
    show(h, <PlanVoteScreen />);
    await find(`vote-card-${p}`);
    cleanup();
    env.params = { planId, deciding: "1" };
    env.net = { isConnected: false, isInternetReachable: false };
    h.api.setOffline(true);
    show(h, <PlanResultScreen />);
    const line = await find("deciding-offline");
    expect(id("deciding").contains(line)).toBe(false);
  });

  it("a new plan says once what is loading, and the crew button says it is", async () => {
    const h = await planHarness();
    env.params = { crewId: CREW_ID };
    const release = h.api.hold(/^GET \/crews\//);
    show(h, <NewPlanScreen />);
    expect((await find("pick-crew")).getAttribute("aria-label")).toBe("Who: Loading your crew");
    release();
    await waitFor(() => expect(label("pick-crew")).toBe("Who: Friday crew. Change"));
  });

  it("the loading page keeps the room of the Ask Tilly button, and the button comes with the plan", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    env.params = { planId };
    const release = h.api.hold(new RegExp(`^GET /plans/${planId}$`));
    show(h, <PlanScreen />);
    expect((await find("tilly-room")).style.height).toBe("48px");
    // A sheet opened from the loading page would vanish as the plan lands.
    expect(screen.queryByTestId("tilly-button")).toBeNull();
    release();
    await find("tilly-button");
    expect(screen.queryByTestId("tilly-room")).toBeNull();
  });
});
