/** Premium feel on the plan screens (M3-14, M5-07, M6-06, M7-04, M8-03, M8-04, M9-04). Made-up people only. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HapticsProvider, ReduceMotionProvider } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hookedUp, listening } from "@/src/shell/__tests__/listening";
import { forgetPerson } from "@/src/shell/personMemory";
import { localBookings } from "../data/booking";
import { isJustBooked, markJustBooked } from "../data/justBooked";
import { rememberPlanRow, tappedPlanRow } from "../ui/sharedTitle";
import { isoAt, dayOf, addDays } from "../logic/time";
import { PlanBookingScreen } from "../screens/Booking";
import { PlanPitchScreen } from "../screens/Pitch";
import { PlanMembersScreen } from "../screens/Members";
import { NewPlanScreen } from "../screens/NewPlan";
import { PlanScreen } from "../screens/PlanHome";
import { PlansScreen } from "../screens/Plans";
import { PlanVoteScreen } from "../screens/Vote";
import { PlanResultScreen } from "../screens/Result";
import { agreedPitch } from "../logic/agreed";
import { drawn } from "../../explore/__tests__/stubs/flash-list";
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

/** The screen with the haptics caught, and Reduce Motion on when asked. */
const show = (h: H, ui: ReactNode, reduced = false) =>
  render(h.wrap(<HapticsProvider engine={felt}><ReduceMotionProvider on={reduced}>{ui}</ReduceMotionProvider></HapticsProvider>));

const down = (el: Element) => fireEvent.mouseDown(el, { button: 0 });
const up = (el: Element) => fireEvent.mouseUp(el, { button: 0 });
const opacity = (el: Element) => (el as HTMLElement).style.opacity || "1";
const scale = (el: Element) => /scale\(([\d.]+)\)/.exec((el as HTMLElement).style.transform)?.[1];

async function seedPlan(h: H, o: { mode?: "open" | "simple" } = {}) {
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", ...o, crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(r.plan.id);
  h.api.as(OTIENO).join(r.plan.id);
  return r.plan.id;
}

beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => cleanup());

describe("M3-14: every tappable box on the plan screens answers the finger", () => {
  it("a plan row shrinks and dims while held, without a buzz (it only opens)", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    show(h, <PlansScreen />);
    const row = await find(`plan-row-${planId}`);
    await listening(row);
    down(row);
    await waitFor(() => expect(Number(scale(row))).toBeLessThan(1));
    expect(Number(opacity(row))).toBeLessThan(1);
    up(row);
    fireEvent.click(row);
    expect(felt).not.toHaveBeenCalled();
  });

  it("Reduce Motion keeps the dim and drops the shrink", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    show(h, <PlansScreen />, true);
    const row = await find(`plan-row-${planId}`);
    await listening(row);
    down(row);
    await waitFor(() => expect(Number(opacity(row))).toBeLessThan(1));
    expect(scale(row) ?? "1").toBe("1");
  });

  it("an occasion tile and the crew card answer, and picking an occasion ticks once", async () => {
    const h = await planHarness();
    env.params = { crewId: CREW_ID };
    show(h, <NewPlanScreen now={new Date("2027-02-05T06:00:00Z")} />);
    const tile = await find("occasion-lunch");
    for (const el of [tile, id("pick-crew")]) {
      await listening(el);
      down(el);
      await waitFor(() => expect(Number(opacity(el))).toBeLessThan(1));
      up(el);
    }
    fireEvent.click(tile);
    expect(felt.mock.calls).toEqual([["selection"]]);
  });

  it("who's coming and call off answer; call off warns", async () => {
    const h = await planHarness();
    env.params = { planId: await seedPlan(h) };
    show(h, <PlanScreen />);
    const who = await find("who");
    await listening(who);
    down(who);
    await waitFor(() => expect(Number(opacity(who))).toBeLessThan(1));
    up(who);
    fireEvent.click(id("call-off"));
    // The press warns; the sheet then opens with its own tap.
    expect(felt.mock.calls[0]).toEqual(["warning"]);
  });

  it("a person to add is a row that answers and ticks", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 7);
    // A plan without the other two, so they are there to add.
    const { plan } = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60), end: isoAt(day, 22 * 60) } } });
    env.params = { planId: plan.id };
    show(h, <PlanMembersScreen />);
    fireEvent.click(await find("add-people"));
    const row = await find(`cand-${WANJIRU}`);
    const before = row.style.backgroundColor;
    await listening(row);
    down(row);
    await waitFor(() => expect(row.style.backgroundColor).not.toBe(before));
    up(row);
    fireEvent.click(row);
    expect(felt).toHaveBeenCalledWith("selection");
    expect(row.getAttribute("aria-checked")).toBe("true");
  });
});

describe("M5-07: the vote list is the kit list", () => {
  it("gives the list one row per pitch, and no rows while swiping", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const ids = [0, 1, 2].map((i) => h.api.as(WANJIRU).pitch(planId, PLACES[i]!.id));
    env.params = { planId };
    drawn.length = 0;
    show(h, <PlanVoteScreen />);
    for (const p of ids) await find(`vote-card-${p}`);
    expect(drawn.at(-1)).toEqual({ testID: "vote-list", horizontal: false, count: 3 });
    fireEvent.click(screen.getByRole("button", { name: "Swipe through" }));
    await find("swipe");
    expect(drawn.at(-1)).toEqual({ testID: "vote-list", horizontal: false, count: 0 });
    // The header, the swipe card and "Can't make it" are all still on the one page.
    expect(id("cant-make-it")).toBeTruthy();
  });

  it("a vote on a row still lands on that row's pitch", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    const second = h.api.as(WANJIRU).pitch(planId, PLACES[1]!.id);
    env.params = { planId };
    show(h, <PlanVoteScreen />);
    await find(`vote-card-${second}`);
    fireEvent.click(screen.getAllByRole("radio", { name: "In" })[1]!);
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/pitches/${second}/vote`)).toHaveLength(1));
  });
});

describe("M7-04: the deck, and the moment everyone picks one place", () => {
  it("shows the next card behind the one in hand, and none behind the last", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).pitch(planId, PLACES[1]!.id);
    env.params = { planId, mode: "swipe" };
    show(h, <PlanVoteScreen />);
    expect((await find("next-card")).textContent).toBe(`Next: ${PLACES[1]!.name}`);
    fireEvent.click(screen.getByRole("button", { name: `In for ${PLACES[0]!.name}` }));
    await waitFor(() => expect(screen.queryByTestId("next-card")).toBeNull());
    expect(id("swipe").textContent).toContain(PLACES[1]!.name);
  });

  it("says everyone's in, with one success buzz, when the last vote makes it so", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const p = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, p, "in");
    h.api.as(OTIENO).vote(planId, p, "in");
    env.params = { planId };
    show(h, <PlanVoteScreen />);
    await find(`vote-card-${p}`);
    expect(screen.queryByTestId("everyone-in")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "In" }));
    expect((await find("everyone-in")).textContent).toBe(`Everyone who voted is in for ${PLACES[0]!.name}.`);
    await waitFor(() => expect(felt.mock.calls.filter((c) => c[0] === "success")).toHaveLength(1));
  });

  it("does not buzz when everyone had already picked before the screen opened", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const p = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, p, "in");
    h.api.as(OTIENO).vote(planId, p, "in");
    h.api.as(ME).vote(planId, p, "in");
    env.params = { planId };
    show(h, <PlanVoteScreen />);
    await find("everyone-in");
    expect(felt).not.toHaveBeenCalledWith("success");
  });

  it("needs every person the plan waits for, at least two, and my own yes", () => {
    const totals = [{ pitchId: "a", love: 1, in: 2, maybe: 0, pass: 0, total: 3 }];
    const base = { totals, voters: 3, expected: 3, mine: new Map([["a", "in"]]), votable: ["a"] };
    expect(agreedPitch(base)).toBe("a");
    expect(agreedPitch({ ...base, expected: 4 })).toBeNull();
    expect(agreedPitch({ ...base, mine: new Map([["a", "maybe"]]) })).toBeNull();
    expect(agreedPitch({ ...base, votable: [] })).toBeNull();
    expect(agreedPitch({ ...base, totals: [{ ...totals[0]!, in: 0, love: 1, total: 1 }], voters: 1, expected: 1 })).toBeNull();
  });
});

describe("M8-03: the result shows as soon as it is known", () => {
  /** A plan the organiser locked, everyone having voted for one place. */
  async function locked(h: H) {
    const planId = await seedPlan(h);
    const p = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    for (const who of [WANJIRU, OTIENO, ME]) h.api.as(who).vote(planId, p, "in");
    await h.client.call("lockPlan", { params: { planId } });
    return planId;
  }

  it("shows the winner with no forced wait, one success tap and no loop", async () => {
    const h = await planHarness();
    env.params = { planId: await locked(h), deciding: "1" };
    const started = Date.now();
    show(h, <PlanResultScreen />);
    expect((await find("winner")).textContent).toBe(PLACES[0]!.name);
    // The old screen held the result back for 1600 ms.
    expect(Date.now() - started).toBeLessThan(1500);
    expect(id("reveal")).toBeTruthy();
    expect(screen.queryByTestId("deciding")).toBeNull();
    // The tap follows the winner in an effect: one turn for that, no longer, since nothing is held back.
    // Then give a second tap the chance to show.
    await hookedUp();
    expect(felt).toHaveBeenCalledWith("success");
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(felt.mock.calls.filter((c) => c[0] === "success")).toHaveLength(1);
  });

  it("says when everyone picked the same place, also for those the lock took past the vote screen", async () => {
    const h = await planHarness();
    const planId = await locked(h);
    h.api.plans.get(planId)!.result!.lockedHow = "all_voted";
    env.params = { planId };
    show(h, <PlanResultScreen />);
    expect((await find("all-picked")).textContent).toBe(`Everyone who voted is in for ${PLACES[0]!.name}.`);
  });

  it("an old result opened later is just there: no settle, no buzz", async () => {
    const h = await planHarness();
    env.params = { planId: await locked(h) };
    show(h, <PlanResultScreen />);
    await find("winner");
    expect(screen.queryByTestId("reveal")).toBeNull();
    expect(felt).not.toHaveBeenCalled();
  });
});

describe("M8-04: the tap shows at once, and is put back, with why, when the server says no", () => {
  const buzzed = (kind: string) => felt.mock.calls.filter((c) => c[0] === kind).length;
  const NO = "That didn't work just now.";

  async function pitching(h: H) {
    const planId = await seedPlan(h);
    env.params = { planId };
    show(h, <PlanPitchScreen />);
    fireEvent.change(await find("pitch-search"), { target: { value: PLACES[1]!.name.slice(0, 5) } });
    return { planId, button: await screen.findByRole("button", { name: `Pitch ${PLACES[1]!.name}` }) };
  }

  it("a pitch is in the list before the server answers, then settles with a light tap", async () => {
    const h = await planHarness();
    const { button } = await pitching(h);
    const release = h.api.hold(/^POST \/plans\/[^/]+\/pitches$/);
    fireEvent.click(button);
    expect(id(`adding-${PLACES[1]!.id}`).textContent).toContain("Adding…");
    expect(buzzed("light")).toBe(0);
    release();
    await find("pitch-landed");
    await waitFor(() => expect(screen.queryByTestId(`adding-${PLACES[1]!.id}`)).toBeNull());
    expect(screen.getAllByTestId(/^pitch-[0-9a-f-]{36}$/)).toHaveLength(1);
    expect(buzzed("light")).toBe(1);
  });

  it("a refused pitch leaves the list again and says why", async () => {
    const h = await planHarness();
    const { button } = await pitching(h);
    h.api.refuse(/^POST \/plans\/[^/]+\/pitches$/, NO);
    fireEvent.click(button);
    expect(id(`adding-${PLACES[1]!.id}`)).toBeTruthy();
    expect(await screen.findByText(NO)).toBeTruthy();
    expect(screen.queryByTestId(`adding-${PLACES[1]!.id}`)).toBeNull();
    expect(screen.getByRole("button", { name: `Pitch ${PLACES[1]!.name}` })).toBeTruthy();
    expect(buzzed("error")).toBe(1);
  });

  it("Undo takes the pitch away at once, and puts it back when refused", async () => {
    const h = await planHarness();
    const { button } = await pitching(h);
    fireEvent.click(button);
    const undo = await screen.findByRole("button", { name: `Take back ${PLACES[1]!.name}` });
    h.api.refuse(/^DELETE \//, NO);
    const release = h.api.hold(/^DELETE \//);
    fireEvent.click(undo);
    expect(screen.queryByTestId(/^pitch-[0-9a-f-]{36}$/)).toBeNull();
    release();
    expect(await screen.findByText(NO)).toBeTruthy();
    expect(screen.getByTestId(/^pitch-[0-9a-f-]{36}$/)).toBeTruthy();
  });

  it("a time answer is marked at once, and unmarked when refused", async () => {
    const h = await planHarness();
    env.params = { planId: await seedPlan(h) };
    show(h, <PlanScreen />);
    const works = await find("time-works");
    h.api.refuse(/^PUT \/plans\/[^/]+\/availability$/, NO);
    const release = h.api.hold(/^PUT \/plans\/[^/]+\/availability$/);
    fireEvent.click(works);
    expect(id("time-works").getAttribute("aria-label")).toBe("Works for me, your answer");
    release();
    expect(await screen.findByText(NO)).toBeTruthy();
    await waitFor(() => expect(id("time-works").getAttribute("aria-label")).not.toBe("Works for me, your answer"));
    expect(buzzed("error")).toBe(1);
  });

  it("letting someone in shows at once, and is put back when refused", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.plans.get(planId)!.members.find((m) => m.userId === WANJIRU)!.joinApproved = false;
    env.params = { planId };
    show(h, <PlanMembersScreen />);
    const letIn = await screen.findByRole("button", { name: /^Let .+ in$/ });
    h.api.refuse(/\/approve$/, NO);
    const release = h.api.hold(/\/approve$/);
    fireEvent.click(letIn);
    expect(screen.queryByRole("button", { name: /^Let .+ in$/ })).toBeNull();
    release();
    expect(await screen.findByText(NO)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Let .+ in$/ })).toBeTruthy();
    expect(buzzed("error")).toBe(1);
  });

  it("a saved table is never shown as booked before the server says so, then settles with one success tap", async () => {
    const port = localBookings({ optedIn: () => false });
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const record = port.recordOwn.bind(port);
    port.recordOwn = async (...args) => {
      await gate;
      return record(...args);
    };
    const h = await planHarness({ bookings: port });
    const planId = await seedPlan(h);
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    h.api.lock(planId);
    env.params = { planId };
    show(h, <PlanBookingScreen />);
    fireEvent.click(await find("message-venue"));
    fireEvent.click(await find("they-said-yes"));
    expect((await find("booking-sending")).textContent).toBe("Saving what they said…");
    expect(screen.queryByTestId("booked")).toBeNull();
    expect(buzzed("success")).toBe(0);
    release();
    await find("booked");
    await waitFor(() => expect(buzzed("success")).toBe(1));
  });

  it("a table booked earlier is just there, with no tap", async () => {
    const port = localBookings({ optedIn: () => false });
    const h = await planHarness({ bookings: port });
    const planId = await seedPlan(h);
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    h.api.lock(planId);
    await port.recordOwn(planId, a, { venue: PLACES[0]!.name, planDate: dayOf(new Date()), time: 20 * 60, window: null, partySize: 3, name: "Amani", notes: "" }, "call_self", "yes");
    env.params = { planId };
    show(h, <PlanBookingScreen />);
    await find("booked");
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(buzzed("success")).toBe(0);
  });
});

describe("M6-06: a changed block fades in, and the plan's title goes with you to its page", () => {
  it("calling a plan off fades the new blocks in; opening the page moves nothing", async () => {
    const h = await planHarness();
    env.params = { planId: await seedPlan(h) };
    show(h, <PlanScreen />);
    await find("who");
    expect(screen.queryByTestId("swapped")).toBeNull();
    fireEvent.click(id("call-off"));
    fireEvent.click(await find("call-off-confirm"));
    const notice = await find("undo-call-off");
    expect(screen.getAllByTestId("swapped").some((el) => el.contains(notice))).toBe(true);
  });

  it("the page shows the row's title and date while the plan is still on its way", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    show(h, <PlansScreen />);
    const row = await find(`plan-row-${planId}`);
    const title = row.getAttribute("aria-label")!.split(". ")[0]!;
    fireEvent.click(row);
    cleanup();
    const release = h.api.hold(new RegExp(`^GET /plans/${planId}$`));
    env.params = { planId };
    show(h, <PlanScreen />);
    expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.queryByTestId("who")).toBeNull();
    release();
    await find("who");
  });
});

describe("M9-04: shapes while loading, not spinners or words, and notices keep one place", () => {
  const bar = (name: string) => screen.getByRole("progressbar", { name });
  const noBar = (name: string) => expect(screen.queryByRole("progressbar", { name })).toBeNull();

  it("the plans list, then a plan page", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    let release = h.api.hold(/^GET /);
    show(h, <PlansScreen />);
    expect(bar("Loading your plans")).toBeTruthy();
    release();
    await find(`plan-row-${planId}`);
    noBar("Loading your plans");
    cleanup();
    release = h.api.hold(/^GET /);
    env.params = { planId };
    show(h, <PlanScreen />);
    expect(bar("Loading")).toBeTruthy();
    release();
    await find("who");
    noBar("Loading");
  });

  it("private needs and the chat", async () => {
    const h = await planHarness();
    env.params = { planId: await seedPlan(h) };
    const messages = h.api.hold(/\/messages$/);
    show(h, <PlanScreen />);
    await find("who");
    expect(bar("Loading the chat")).toBeTruthy();
    messages();
    await waitFor(() => noBar("Loading the chat"));
    const needs = h.api.hold(/\/needs$/);
    fireEvent.click(id("needs"));
    expect(bar("Loading your needs")).toBeTruthy();
    expect(screen.queryByText("Loading…")).toBeNull();
    needs();
    await find("needs-form");
    noBar("Loading your needs");
  });

  it("a search holds its rows, then keeps the last ones while the next word is looked up", async () => {
    const h = await planHarness();
    env.params = { planId: await seedPlan(h) };
    show(h, <PlanPitchScreen />);
    const box = await find("pitch-search");
    fireEvent.change(box, { target: { value: PLACES[1]!.name.slice(0, 5) } });
    expect(bar("Searching")).toBeTruthy();
    expect(screen.queryByText("Searching…")).toBeNull();
    await find(`result-${PLACES[1]!.id}`);
    noBar("Searching");
    fireEvent.change(box, { target: { value: PLACES[1]!.name.slice(0, 6) } });
    expect(id(`result-${PLACES[1]!.id}`)).toBeTruthy();
    expect(id("results").style.opacity).toBe("0.5");
    noBar("Searching");
  });

  it("people to add", async () => {
    const h = await planHarness();
    env.params = { planId: await seedPlan(h) };
    show(h, <PlanMembersScreen />);
    fireEvent.click(await find("add-people"));
    expect(bar("Looking for people")).toBeTruthy();
    await waitFor(() => noBar("Looking for people"));
  });

  it("the crew and the event's time on a new plan", async () => {
    const h = await planHarness();
    env.params = { crewId: CREW_ID };
    show(h, <NewPlanScreen />);
    expect(bar("Loading your crew")).toBeTruthy();
    await waitFor(() => expect(id("pick-crew").textContent).toContain("Friday crew"));
    noBar("Loading your crew");
  });

  it("a refusal is said beside the button, not between the results", async () => {
    const h = await planHarness();
    env.params = { planId: await seedPlan(h) };
    show(h, <PlanPitchScreen />);
    fireEvent.change(await find("pitch-search"), { target: { value: PLACES[1]!.name.slice(0, 5) } });
    h.api.refuse(/^POST \/plans\/[^/]+\/pitches$/, "Not just now.");
    fireEvent.click(await screen.findByRole("button", { name: `Pitch ${PLACES[1]!.name}` }));
    const said = await screen.findByText("Not just now.");
    let near: HTMLElement | null = id("pitch-to-huddle");
    while (near && !near.contains(said)) near = near.parentElement;
    expect(near?.contains(id("pitch-search"))).toBe(false);
  });
});

it("what is kept for a moment belongs to the person: it goes when they leave", () => {
  markJustBooked("p1");
  rememberPlanRow("amani", { planId: "p1", title: "Made-up dinner", sub: null });
  expect(tappedPlanRow("someone-else", "p1")).toBeNull();
  forgetPerson();
  expect(isJustBooked("p1")).toBe(false);
  expect(tappedPlanRow("amani", "p1")).toBeNull();
});
