/** The plan screens after the second check of the premium feel: a kept line says "wasn't saved" only when that is so. Made-up people only. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HapticsProvider, ReduceMotionProvider } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, dayOf, isoAt } from "../logic/time";
import { PlanMembersScreen } from "../screens/Members";
import { PlanPitchScreen } from "../screens/Pitch";
import { PlanScreen } from "../screens/PlanHome";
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
const LET_IN = /\/approve$/;
const UNDO = /^DELETE \//;
const PITCH = /^POST \/plans\/[^/]+\/pitches$/;
const VOTE = /\/vote$/;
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

/** Later calls get through; the ones already with the server stay there. */
const nowAnswering = (h: H) => h.api.hold(/^nothing$/);
const come = async (h: H, ui: ReactNode, t: string) => {
  cleanup();
  show(h, ui);
  await find(t);
};
/** That many calls of this kind have reached the server. */
const sent = (h: H, route: RegExp, n = 1) => waitFor(() => expect(h.api.calls.filter((c) => route.test(`${c.method} ${c.path}`))).toHaveLength(n));
const noLine = () => expect(screen.queryByTestId("plan-note")).toBeNull();
const noReason = () => expect(document.body.textContent).not.toMatch(/wasn't|couldn't check|can't reach|That didn't work|still in the plan|no such pitch|already pitched/);
const letIn = () => screen.queryAllByRole("button", { name: /^Let .+ in$/ });
const MINE = "Works for me, your answer";
const A = PLACES[0]!;
const B = PLACES[1]!;

describe("a kept line says so only when it is so", () => {
  it("time answer: an older call gives up after a newer one was saved", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    h.api.hold(TIME);
    await pastTheLimit(async () => {
      fireEvent.click(id("time-works"));
      await sent(h, TIME);
      await come(h, <PlanScreen />, "time-works");
      nowAnswering(h);
      fireEvent.click(id("time-works"));
      await waitFor(() => expect(row(h, planId).availability.get(ME)?.answer).toBe("works"));
    });
    await rest();
    expect(label("time-works")).toBe(MINE);
    noLine();
    await come(h, <PlanMembersScreen />, "plan-members");
    noReason();
  });

  it("let in: an older call gives up after a newer one was saved", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    member(h, planId, WANJIRU).joinApproved = false;
    show(h, <PlanMembersScreen />);
    await waitFor(() => expect(letIn()).toHaveLength(1));
    h.api.hold(LET_IN);
    await pastTheLimit(async () => {
      fireEvent.click(letIn()[0]!);
      await sent(h, LET_IN);
      await come(h, <PlanMembersScreen />, "open-plan");
      nowAnswering(h);
      fireEvent.click(letIn()[0]!);
      await waitFor(() => expect(member(h, planId, WANJIRU).joinApproved).toBe(true));
    });
    await rest();
    expect(letIn()).toHaveLength(0);
    noLine();
    await come(h, <PlanScreen />, "time-works");
    noReason();
  });

  async function refusedVote() {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const a = h.api.as(WANJIRU).pitch(planId, A.id);
    const b = h.api.as(WANJIRU).pitch(planId, B.id);
    show(h, <PlanVoteScreen />);
    await find(`vote-card-${a}`);
    const radio = (n: number) => screen.getAllByRole("radio", { name: "In" })[n]!;
    h.api.refuse(VOTE, NO);
    const release = h.api.hold(VOTE);
    fireEvent.click(radio(0));
    cleanup();
    release();
    await rest();
    show(h, <PlanVoteScreen />);
    expect((await find("plan-note")).textContent).toMatch(/^Your vote.* wasn't saved\. That didn't work just now\.$/);
    await rest();
    h.api.refuse(/^nothing$/, NO);
    return { h, planId, a, b, radio };
  }

  it("vote: refused, then given again and saved", async () => {
    const { h, planId, a, radio } = await refusedVote();
    fireEvent.click(radio(0));
    noLine();
    await waitFor(() => expect(row(h, planId).votes.get(ME)?.get(a)).toBe("in"));
    await rest();
    noLine();
    await come(h, <PlanVoteScreen />, `vote-card-${a}`);
    await rest();
    noReason();
  });

  it("vote: a vote for another place does not lose what was refused", async () => {
    const { h, planId, b, radio } = await refusedVote();
    fireEvent.click(radio(1));
    await waitFor(() => expect(row(h, planId).votes.get(ME)?.get(b)).toBe("in"));
    await rest();
    expect(id("plan-note").textContent).toBe(`Your vote for ${A.name} wasn't saved. ${NO}`);
  });

  it("undo: two calls for one pitch, the first lands and the second is refused", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const p = h.api.as(ME).pitch(planId, B.id);
    const undo = () => screen.getByRole("button", { name: `Take back ${B.name}` });
    show(h, <PlanPitchScreen />);
    await find(`pitch-${p}`);
    const first = h.api.hold(UNDO);
    fireEvent.click(undo());
    await sent(h, UNDO);
    await come(h, <PlanPitchScreen />, `pitch-${p}`);
    const second = h.api.hold(UNDO);
    fireEvent.click(undo());
    await sent(h, UNDO, 2);
    cleanup();
    first();
    await rest();
    second();
    await rest();
    show(h, <PlanVoteScreen />);
    await find("plan-vote");
    await rest();
    expect(screen.queryByTestId(`vote-card-${p}`)).toBeNull();
    noReason();
  });

  it.each(["left", "still open"])("lost answer: saved, but the answer never came (page %s)", async (page) => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    h.api.loseAnswers(TIME);
    await pastTheLimit(() => {
      fireEvent.click(id("time-works"));
      if (page === "left") cleanup();
    });
    if (page === "left") show(h, <PlanScreen />);
    await waitFor(() => expect(label("time-works")).toBe(MINE));
    await rest();
    expect(label("time-works")).toBe(MINE);
    noReason();
  });

  it("saved only after we said no, and the answer lost: the next read takes the line away", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    h.api.hold(TIME);
    await pastTheLimit(() => {
      fireEvent.click(id("time-works"));
      cleanup();
    });
    await rest();
    row(h, planId).availability.set(ME, { answer: "works", ranges: [] });
    show(h, <PlanScreen />);
    await waitFor(() => expect(label("time-works")).toBe(MINE));
    noLine();
  });
});

describe("when the plan can't be read after a refusal", () => {
  async function unread(route: RegExp) {
    const h = await planHarness();
    const planId = await seedPlan(h);
    show(h, <PlanScreen />);
    await find("time-works");
    await rest();
    return { h, planId, go: async () => {
      h.api.loseAnswers(TIME);
      await pastTheLimit(() => {
        fireEvent.click(id("time-works"));
        h.api.refuse(route, NO);
        cleanup();
      });
      await rest();
      show(h, <PlanMembersScreen />);
    } };
  }

  it.each([["the plan", READ], ["only the time answers", /^GET \/plans\/[^/]+\/availability$/]])("%s: says what is known, and a later read that shows it saved takes it away", async (_what, route) => {
    const { h, go } = await unread(route);
    await go();
    expect((await find("plan-note")).textContent).toBe(`We couldn't check if your time answer was saved. ${UNREACHED}`);
    h.api.refuse(/^nothing$/, NO);
    await come(h, <PlanScreen />, "time-works");
    await waitFor(() => expect(label("time-works")).toBe(MINE));
    noLine();
  });

  it("a later read that shows it was not saved says so", async () => {
    const { h, planId, go } = await unread(READ);
    await go();
    await find("plan-note");
    row(h, planId).availability.delete(ME);
    h.api.refuse(/^nothing$/, NO);
    await come(h, <PlanScreen />, "time-works");
    await waitFor(() => expect(id("plan-note").textContent).toBe(`Your time answer wasn't saved. ${UNREACHED}`));
  });
});

describe("a true refusal is still told", () => {
  it("the time answer refused because the plan has just closed: its block goes, the reason stays", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const p = h.api.as(WANJIRU).pitch(planId, A.id);
    h.api.as(WANJIRU).vote(planId, p, "in");
    show(h, <PlanScreen />);
    await find("time-works");
    h.api.refuse(TIME, "Voting has closed.");
    h.api.lock(planId);
    fireEvent.click(id("time-works"));
    await waitFor(() => expect(screen.queryByTestId("time-answer")).toBeNull());
    expect((await find("plan-note")).textContent).toBe("Your time answer wasn't saved. Voting has closed.");
  });

  it("two different refusals: both, and a reason they share is said once", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    member(h, planId, WANJIRU).joinApproved = false;
    show(h, <PlanMembersScreen />);
    await waitFor(() => expect(letIn()).toHaveLength(1));
    h.api.hold(LET_IN);
    await pastTheLimit(async () => {
      fireEvent.click(letIn()[0]!);
      await sent(h, LET_IN);
      cleanup();
      h.api.hold(TIME);
      show(h, <PlanScreen />);
      fireEvent.click(await find("time-works"));
      cleanup();
    });
    await rest();
    show(h, <PlanVoteScreen />);
    const said = (await find("plan-note")).textContent!;
    expect(said).toContain(`${member(h, planId, WANJIRU).firstName} wasn't let in.`);
    expect(said).toContain("Your time answer wasn't saved.");
    expect(said.split(UNREACHED)).toHaveLength(2);
  });
});

describe("the same thing tapped twice, on a page that stays open", () => {
  it("two people let in, both past the limit, then a late yes for one: the reason for the other stays", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    for (const w of [WANJIRU, OTIENO]) member(h, planId, w).joinApproved = false;
    show(h, <PlanMembersScreen />);
    await waitFor(() => expect(letIn()).toHaveLength(2));
    const releases: Array<() => void> = [];
    await pastTheLimit(async () => {
      for (const b of letIn()) {
        releases.push(h.api.hold(LET_IN));
        fireEvent.click(b);
        await sent(h, LET_IN, releases.length);
      }
    });
    expect(await screen.findByText(UNREACHED)).toBeTruthy();
    releases[0]!();
    await waitFor(() => expect(letIn()).toHaveLength(1));
    await rest();
    expect(screen.getByText(UNREACHED)).toBeTruthy();
    releases[1]!();
    await waitFor(() => expect(letIn()).toHaveLength(0));
    await rest();
    noReason();
  });

  it("Undo past the limit, tapped again, both land: the pitch goes, and nothing stays in red", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const p = h.api.as(ME).pitch(planId, B.id);
    show(h, <PlanPitchScreen />);
    await find(`pitch-${p}`);
    const undo = () => screen.getByRole("button", { name: `Take back ${B.name}` });
    const first = h.api.hold(UNDO);
    await pastTheLimit(() => fireEvent.click(undo()));
    await screen.findByText(UNREACHED);
    const second = h.api.hold(UNDO);
    fireEvent.click(undo());
    await sent(h, UNDO, 2);
    first();
    await rest();
    second();
    await waitFor(() => expect(screen.queryByTestId(`pitch-${p}`)).toBeNull());
    await rest();
    expect(screen.queryByText(/no such pitch/)).toBeNull();
    noReason();
  });

  it.each(["left", "still open"])("the same place pitched again from a page opened again: it was this person's, so nothing is said (page %s)", async (page) => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const tap = async () => {
      fireEvent.change(await find("pitch-search"), { target: { value: B.name.slice(0, 5) } });
      fireEvent.click(await screen.findByRole("button", { name: `Pitch ${B.name}` }));
    };
    show(h, <PlanPitchScreen />);
    const first = h.api.hold(PITCH);
    await tap();
    await sent(h, PITCH);
    cleanup();
    show(h, <PlanPitchScreen />);
    const second = h.api.hold(PITCH);
    await tap();
    await sent(h, PITCH, 2);
    if (page === "left") cleanup();
    first();
    await rest();
    second();
    await rest();
    if (page === "left") show(h, <PlanPitchScreen />);
    await waitFor(() => expect(screen.getAllByText(B.name).length).toBeGreaterThan(0));
    expect(row(h, planId).pitches.filter((x) => x.status === "active")).toHaveLength(1);
    expect(screen.queryByText(/already pitched/)).toBeNull();
    noReason();
  });
});

describe("where the line stands", () => {
  it.each([["plan", <PlanScreen key="p" />, "go-pitch"], ["vote", <PlanVoteScreen key="v" />, "done-voting"], ["people", <PlanMembersScreen key="m" />, "open-plan"]])("on the %s page: in the part that scrolls, not beside the button, with an x of 44 by 44", async (_page, ui, button) => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(WANJIRU).pitch(planId, A.id);
    show(h, <PlanScreen />);
    await find("time-works");
    h.api.refuse(TIME, NO);
    fireEvent.click(id("time-works"));
    cleanup();
    await rest();
    show(h, ui);
    const line = await find("plan-note");
    // The bar holds the button and nothing of the line: their nearest shared parent is the page itself.
    let bar = id(button);
    while (bar.parentElement && !bar.parentElement.contains(line)) bar = bar.parentElement;
    expect(bar.parentElement!.getAttribute("data-testid")).toMatch(/^plan-/);
    const x = id("plan-note-x");
    expect([x.style.width, x.style.height]).toEqual(["44px", "44px"]);
    fireEvent.click(x);
    noLine();
  });
});

describe("the pitch search", () => {
  it("a new word typed while a pitch is on its way stays", async () => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanPitchScreen />);
    const box = (await find("pitch-search")) as HTMLInputElement;
    fireEvent.change(box, { target: { value: A.name.slice(0, 5) } });
    const button = await screen.findByRole("button", { name: `Pitch ${A.name}` });
    const release = h.api.hold(PITCH);
    fireEvent.click(button);
    fireEvent.change(box, { target: { value: "new word" } });
    release();
    await find("pitch-landed");
    expect(box.value).toBe("new word");
  });

  it("results of the last word are marked as busy while a new one is looked up", async () => {
    const h = await planHarness();
    await seedPlan(h);
    show(h, <PlanPitchScreen />);
    const box = await find("pitch-search");
    fireEvent.change(box, { target: { value: A.name.slice(0, 5) } });
    await find(`result-${A.id}`);
    expect(id("results").getAttribute("aria-busy")).not.toBe("true");
    fireEvent.change(box, { target: { value: B.name.slice(0, 5) } });
    expect(id("results").getAttribute("aria-busy")).toBe("true");
    await find(`result-${B.id}`);
    expect(id("results").getAttribute("aria-busy")).not.toBe("true");
  });
});

describe("Reduce Motion on a block that changes", () => {
  /** Whether the new block is ever seen away from its place. */
  async function seenMoving(reduced: boolean) {
    const h = await planHarness();
    await seedPlan(h);
    render(h.wrap(<ReduceMotionProvider on={reduced}><PlanScreen /></ReduceMotionProvider>));
    await find("time-works");
    expect(screen.queryByTestId("swapped")).toBeNull();
    fireEvent.click(id("call-off"));
    fireEvent.click(await find("call-off-confirm"));
    const block = (await screen.findAllByTestId("swapped"))[0]!;
    const away: boolean[] = [];
    for (let i = 0; i < 12; i++) {
      away.push(Number(block.style.opacity) > 0 && /translateY\((?!0(px)?\))/.test(block.style.transform));
      await rest(10);
    }
    await waitFor(() => expect(Number(block.style.opacity)).toBe(1));
    return away.includes(true);
  }

  it("it fades in where it is; without it, it rises into place", async () => {
    expect(await seenMoving(true)).toBe(false);
    cleanup();
    expect(await seenMoving(false)).toBe(true);
  });
});
