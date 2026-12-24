import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isoAt, dayOf, addDays } from "../logic/time";
import { PlanMembersScreen } from "../screens/Members";
import { NewPlanScreen } from "../screens/NewPlan";
import { PlanPitchScreen } from "../screens/Pitch";
import { PlanResultScreen } from "../screens/Result";
import { PlanVoteScreen } from "../screens/Vote";
import { CREW_ID, ME, OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";
import * as Contacts from "expo-contacts";
import { router } from "@/src/shell/__tests__/setup";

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
vi.mock("expo-contacts", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getContactsAsync: vi.fn(async () => ({ data: [] })), Fields: { PhoneNumbers: "phoneNumbers" } }));
vi.mock("expo-network", () => ({ useNetworkState: () => env.net }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));

vi.setConfig({ testTimeout: 20_000 });
const find = (t: string) => screen.findByTestId(t);

async function mk(h: Awaited<ReturnType<typeof planHarness>>, mode: "simple" | "open", until?: number) {
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, mode, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(r.plan.id);
  h.api.as(OTIENO).join(r.plan.id);
  if (until) h.api.setPitchUntil(r.plan.id, until);
  env.params = { planId: r.plan.id };
  return r.plan.id;
}

beforeEach(() => { vi.clearAllMocks(); env.params = {}; });
afterEach(() => cleanup());

describe("join and pitch, then the vote", () => {
  it("offers no votes while people join and pitch, and the organiser can open the vote now", async () => {
    const h = await planHarness();
    const planId = await mk(h, "open", Date.now() + 3600_000);
    h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    render(h.wrap(<PlanVoteScreen />));
    expect((await find("join-pitch-add")).textContent).toContain("Add a place");
    expect(screen.queryByTestId("lock-now")).toBeNull();
    fireEvent.click(await find("open-vote-now"));
    await waitFor(() => expect(screen.queryByTestId("open-vote-now")).toBeNull());
  });

  it("does not decide until all have voted: waiting line, and no confirm", async () => {
    const h = await planHarness();
    const planId = await mk(h, "open");
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    render(h.wrap(<PlanVoteScreen />));
    await find("flow-panel");
    expect(screen.queryByTestId("flow-confirm")).toBeNull();
    expect(screen.queryByTestId("suggestion")).toBeNull();
  });

  it("decides once all have voted: the organiser can confirm", async () => {
    const h = await planHarness();
    const planId = await mk(h, "open");
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    for (const u of [ME, WANJIRU, OTIENO]) h.api.as(u).vote(planId, a, "in");
    render(h.wrap(<PlanVoteScreen />));
    expect((await find("flow-confirm")).textContent).toContain("Confirm");
  });
});

describe("voting closes near the start (DECISIONS #58)", () => {
  async function closing(minutesBefore: number, mode: "simple" | "open") {
    const h = await planHarness();
    const planId = await mk(h, mode);
    h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    const p = h.api.plans.get(planId)!;
    p.deadline = new Date(Date.parse(p.proposedWindow!.start) - minutesBefore * 60_000).toISOString();
    return { h, p };
  }

  it.each(["simple", "open"] as const)("%s: the organiser is told they won't be asked to confirm", async (mode) => {
    const { h } = await closing(10, mode);
    render(h.wrap(<PlanVoteScreen />));
    expect((await find("decides-at-close")).textContent).toContain("You won't be asked to confirm.");
  });

  it("a new plan says so when the chosen closing time is that near", async () => {
    const h = await planHarness();
    render(h.wrap(<NewPlanScreen now={new Date("2027-02-05T15:20:00Z")} />)); // 6:20pm, dinner tonight at 7:30pm
    await find("new-plan");
    expect(screen.queryByTestId("decides-at-close")).toBeNull();
    fireEvent.click(await screen.findByText("In 1 hour"));
    expect((await find("decides-at-close")).textContent).toContain("decided straight away");
  });

  it("with time to spare it is not said, and a friend never sees it", async () => {
    const a = await closing(60, "open");
    render(a.h.wrap(<PlanVoteScreen />));
    await find("flow-panel");
    expect(screen.queryByTestId("decides-at-close")).toBeNull();
    cleanup();
    const b = await closing(10, "open");
    b.p.members[0]!.role = "member";
    b.p.members[1]!.role = "organiser";
    render(b.h.wrap(<PlanVoteScreen />));
    await find("flow-panel");
    expect(screen.queryByTestId("decides-at-close")).toBeNull();
  });
});

describe("Simply decide", () => {
  it("shows the pick with its second best; Not this one brings the second best up", async () => {
    const h = await planHarness();
    const planId = await mk(h, "simple");
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    const b = h.api.as(OTIENO).pitch(planId, PLACES[1]!.id);
    h.api.as(WANJIRU).vote(planId, a, "love");
    h.api.as(OTIENO).vote(planId, b, "in");
    render(h.wrap(<PlanVoteScreen />));
    const first = (await find("suggestion-name")).textContent;
    expect(screen.getByTestId("suggestion-second").textContent).toContain("Second best");
    fireEvent.click(screen.getByTestId("suggestion-reject"));
    await waitFor(() => expect(screen.getByTestId("suggestion-name").textContent).not.toBe(first));
  });

  it("with no second best the organiser still has a way on", async () => {
    const h = await planHarness();
    const planId = await mk(h, "simple");
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "love");
    render(h.wrap(<PlanVoteScreen />));
    await find("suggestion");
    h.api.plans.get(planId)!.rejects = new Set([a]);
    cleanup();
    render(h.wrap(<PlanVoteScreen />));
    await find("no-second-best");
    expect(screen.getByTestId("new-options-pitch")).toBeTruthy();
    expect(screen.getByTestId("new-options-vote")).toBeTruthy();
    fireEvent.click(screen.getByTestId("new-options-pick"));
    expect(await screen.findByTestId(`just-pick-${a}`)).toBeTruthy();
  });

  it("only the organiser can confirm: a member sees the suggestion but no Go with this", async () => {
    const h = await planHarness();
    const planId = await mk(h, "simple");
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "love");
    const org = h.api.plans.get(planId)!.members[0]!;
    org.role = "member";
    h.api.plans.get(planId)!.members[1]!.role = "organiser";
    render(h.wrap(<PlanVoteScreen />));
    await find("suggestion");
    expect(screen.queryByTestId("suggestion-confirm")).toBeNull();
    expect(screen.getByText("Only the organiser decides.")).toBeTruthy();
  });
});

describe("pitching", () => {
  it("refuses the fourth pitch with a clear message", async () => {
    const h = await planHarness();
    const planId = await mk(h, "open");
    const day = h.api.plans.get(planId)!;
    day.mode = undefined; // an older plan: three pitches each
    for (const pl of PLACES.slice(0, 3)) h.api.as(ME).pitch(planId, pl.id);
    render(h.wrap(<PlanPitchScreen />));
    expect((await find("pitch-full")).textContent).toMatch(/used your 3 pitches|used all your pitches|pitch/i);
    expect(screen.queryByTestId(`result-${PLACES[3]!.id}`)).toBeNull();
  });
});

describe("Make a plan", () => {
  const NOW = new Date("2027-02-05T06:00:00Z");
  it("Simply decide: no join-and-pitch time is offered or sent (the API refuses it); Not tonight is sent; no contacts read", async () => {
    const h = await planHarness();
    render(h.wrap(<NewPlanScreen now={NOW} />));
    await find("new-plan");
    fireEvent.click(await screen.findByText("Simply decide"));
    expect(screen.queryByTestId("join-pitch-until")).toBeNull();
    fireEvent.change(await find("not-tonight-input"), { target: { value: "loud bars" } });
    fireEvent.click(await find("not-tonight-add"));
    fireEvent.click(screen.getByTestId("new-plan-next"));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(h.api.writes("/plans")[0]!.body).toMatchObject({ mode: "simple" });
    const planId = [...h.api.plans.keys()][0]!;
    expect(h.api.writes(`/plans/${planId}`)).toHaveLength(0);
    expect(h.api.writes(`/plans/${planId}/needs`)[0]!.body).toMatchObject({ notTonight: ["loud bars"] });
    expect(Contacts.getContactsAsync).not.toHaveBeenCalled();
  });
  it("Vote together: the join-and-pitch time is sent once it fits before the cutoff", async () => {
    const h = await planHarness();
    render(h.wrap(<NewPlanScreen now={NOW} />));
    await find("new-plan");
    fireEvent.click(await screen.findByText("For 1 hour"));
    fireEvent.click(screen.getByTestId("new-plan-next"));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(h.api.writes("/plans")[0]!.body).toMatchObject({ mode: "open" });
    const planId = [...h.api.plans.keys()][0]!;
    expect(h.api.writes(`/plans/${planId}`)[0]!.body).toHaveProperty("pitchUntil");
  });
});

describe("contacts are never read without consent", () => {
  it("opening the contacts sheet asks first and reads nothing until Yes", async () => {
    const h = await planHarness();
    const planId = await mk(h, "open");
    render(h.wrap(<PlanMembersScreen />));
    fireEvent.click(await find("add-contacts"));
    await find("consent-contacts-yes");
    expect(Contacts.getContactsAsync).not.toHaveBeenCalled();
    expect(Contacts.requestPermissionsAsync).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("consent-contacts-no"));
    await new Promise((r) => setTimeout(r, 50));
    expect(Contacts.getContactsAsync).not.toHaveBeenCalled();
    void planId;
  });
});

describe("list and swipe", () => {
  it("show the same places and record the same vote", async () => {
    const h = await planHarness();
    const planId = await mk(h, "open");
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    const b = h.api.as(OTIENO).pitch(planId, PLACES[1]!.id);
    render(h.wrap(<PlanVoteScreen />));
    await find(`vote-card-${a}`);
    await find(`vote-card-${b}`);
    fireEvent.click(screen.getAllByRole("radio", { name: "In" })[0]!);
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/pitches/${a}/vote`).length).toBe(1));
    cleanup();
    env.params = { planId, mode: "swipe" };
    render(h.wrap(<PlanVoteScreen />));
    await find("swipe");
    fireEvent.click(screen.getByRole("button", { name: /^In for / }));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/pitches/${b}/vote`).length).toBe(1));
    expect((h.api.writes(`/plans/${planId}/pitches/${a}/vote`)[0]!.body as { value: string }).value).toBe((h.api.writes(`/plans/${planId}/pitches/${b}/vote`)[0]!.body as { value: string }).value);
  });
});

describe.each([1, 3, 12])("a group of %i reaches It's on", (n) => {
  const crowd = (planId: string, h: Awaited<ReturnType<typeof planHarness>>) => {
    const ids = Array.from({ length: n - 1 }, (_, i) => `aaaaaaaa-0000-4000-8000-${String(i + 1).padStart(12, "0")}`);
    for (const u of ids) h.api.as(u).join(planId);
    return ids;
  };
  const makeBare = async (h: Awaited<ReturnType<typeof planHarness>>, mode: "simple" | "open") => {
    const day = addDays(dayOf(new Date()), 7);
    const r = await h.client.call("createPlan", { body: { occasion: "dinner", mode, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) } } });
    env.params = { planId: r.plan.id };
    return r.plan.id;
  };
  it("by the vote", async () => {
    const h = await planHarness();
    const planId = await makeBare(h, "open");
    const ids = crowd(planId, h);
    const a = h.api.as(ME).pitch(planId, PLACES[0]!.id);
    for (const u of [ME, ...ids]) h.api.as(u).vote(planId, a, "in");
    render(h.wrap(<PlanVoteScreen />));
    fireEvent.click(await find("flow-confirm"));
    await waitFor(() => expect(h.api.plans.get(planId)!.status).toBe("locked"));
    cleanup();
    render(h.wrap(<PlanResultScreen />));
    expect((await find("headline")).textContent).toBe("It's on.");
  });
  it("by Simply decide", async () => {
    const h = await planHarness();
    const planId = await makeBare(h, "simple");
    crowd(planId, h);
    h.api.as(ME).pitch(planId, PLACES[0]!.id);
    render(h.wrap(<PlanVoteScreen />));
    fireEvent.click(await find("suggestion-confirm"));
    await waitFor(() => expect(h.api.plans.get(planId)!.status).toBe("locked"));
    cleanup();
    render(h.wrap(<PlanResultScreen />));
    expect((await find("headline")).textContent).toBe("It's on.");
  });
});
