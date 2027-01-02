import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { localBookings } from "../data/booking";
import { isoAt, dayOf, addDays } from "../logic/time";
import { PlanBookingScreen } from "../screens/Booking";
import { PlanMembersScreen } from "../screens/Members";
import { NewPlanScreen } from "../screens/NewPlan";
import { PlanPitchScreen } from "../screens/Pitch";
import { PlanScreen } from "../screens/PlanHome";
import { PlansScreen } from "../screens/Plans";
import { ApiCallError } from "@tonightly/contracts";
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
vi.mock("expo-contacts", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getContactsAsync: vi.fn(async () => ({ data: [{ name: "Not sent", phoneNumbers: [{ number: "0712 345 678" }, { number: "+254700000001" }] }] })), Fields: { PhoneNumbers: "phoneNumbers" } }));
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), getCurrentPositionAsync: vi.fn(), Accuracy: { Balanced: 3 } }));
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));

// Whole flows with three members run past 5 s when the suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);

/** A Plan for tonight-ish: Friday a week ahead, 7:30 to 10pm, with the crew of three. */
async function seedPlan(h: Awaited<ReturnType<typeof planHarness>>) {
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(r.plan.id);
  h.api.as(OTIENO).join(r.plan.id);
  return r.plan.id;
}

/** An open group-loop plan marked as an "I decide" one, at version 5. */
async function seedIDecide(h: Awaited<ReturnType<typeof planHarness>>) {
  const day = addDays(dayOf(new Date()), 7);
  const window = { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) };
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", mode: "open", crewId: CREW_ID, planDate: day, proposedWindow: window, memberIds: [WANJIRU] } });
  h.api.as(WANJIRU).join(r.plan.id);
  const pitch = h.api.as(WANJIRU).pitch(r.plan.id, PLACES[0]!.id);
  h.api.plans.get(r.plan.id)!.iDecide = {
    phase: "asking", rev: 5, place: { name: PLACES[0]!.name, area: null, kind: "place" }, ...window, timeZone: "Africa/Nairobi", timeFixed: false,
    wallpaper: "night-dinner", inCount: 1, inBeforeChange: 0, changed: null, showName: true, people: null, suggestions: null,
  };
  return { planId: r.plan.id, pitch };
}

beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => cleanup());

describe("F-4: group plan with three members", () => {
  it("starts a plan with the crew and opens the invite with the C-NOT ask", async () => {
    const h = await planHarness();
    env.params = { crewId: CREW_ID };
    render(h.wrap(<NewPlanScreen now={new Date("2027-02-05T06:00:00Z")} />));
    await waitFor(() => expect(id("pick-crew").textContent).toContain("Friday crew"));
    expect(id("pitch-rule").textContent).toContain("Everyone can suggest one");
    fireEvent.click(screen.getByText("More occasions")); // drinks and a night out come after food and days out
    fireEvent.click(id("occasion-drinks"));
    fireEvent.click(id("new-plan-next"));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    const body = h.api.writes("/plans")[0]!.body as Record<string, unknown>;
    // The same keys apps/api/test/guests/phone-plan.test.ts sends to the real API.
    expect(body).toMatchObject({ mode: "open", occasion: "drinks", crewId: CREW_ID, planDate: "2027-02-05", proposedWindow: { start: "2027-02-05T18:30:00+03:00", end: "2027-02-05T21:00:00+03:00" }, settings: { tillyPicks: false } });
    expect(body.memberIds).toEqual([WANJIRU, OTIENO]);
    const planId = [...h.api.plans.keys()][0]!;
    expect(router.replace).toHaveBeenCalledWith(`/plan/${planId}/members?new=1`);

    // Invite: WhatsApp words, keycode, and the notifications ask (ours first, then the phone's).
    env.params = { planId, new: "1" };
    render(h.wrap(<PlanMembersScreen />));
    expect((await find("invite-text")).textContent).toContain("Amani started a plan: Drinks");
    // The link preview's icon is read out as Plansy, never the old name (B36).
    expect(screen.getByRole("img", { name: "Plansy app icon" })).toBeTruthy();
    expect(screen.queryByRole("img", { name: /Tonightly/ })).toBeNull();
    expect(id("keycode").textContent).toContain("K P T R W Z");
    fireEvent.click(await find("consent-notifications-yes"));
    await waitFor(() => expect(h.api.consents.get("notifications")).toMatchObject({ granted: true, wordingVersion: "c-not-1", surface: expect.stringMatching(/^(ios|android|web)\.plan_create$/) }));
    expect(await screen.findByText(/hasn't allowed notifications yet/)).toBeTruthy();
  });

  it("answers the time, pitches with a private warning, votes, sees totals after their own vote, then It's on", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    env.params = { planId };
    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("time-works"));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/availability`)[0]!.body).toEqual({ answer: "works" }));
    expect(id("cant-make-it")).toBeTruthy();
    cleanup();

    // Pitch: search, pitch, and the warning only the pitcher sees.
    render(h.wrap(<PlanPitchScreen />));
    fireEvent.change(await find("pitch-search"), { target: { value: PLACES[1]!.name.slice(0, 5) } });
    fireEvent.click(await screen.findByRole("button", { name: `Pitch ${PLACES[1]!.name}` }));
    expect((await find("pitch-warning")).textContent).toContain("Only you see this");
    cleanup();

    // The others pitch too; Tilly adds a pick.
    const plan = h.api.plans.get(planId)!;
    const p2 = h.api.as(WANJIRU).pitch(planId, PLACES[2]!.id);
    h.api.tillyPick(planId, PLACES[3]!.id, "Fits everyone's budget, 20 min max for all");
    const mine = plan.pitches[0]!.id;

    // Huddle: someone else voted, I have not: no totals yet, only the small-Plan note.
    h.api.as(OTIENO).vote(planId, p2, "pass");
    render(h.wrap(<PlanVoteScreen />));
    await find(`vote-card-${mine}`);
    expect(await find("small-plan-notice")).toBeTruthy();
    expect(screen.queryByTestId("tally")).toBeNull();
    expect(screen.queryByRole("radio", { name: "Love" })).toBeNull();

    // My own vote shows the totals, however few have voted.
    fireEvent.click(screen.getAllByRole("radio", { name: "In" })[0]!);
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/pitches/${mine}/vote`)[0]!.body).toEqual({ value: "in", via: "list" }));
    await waitFor(() => expect(screen.getAllByTestId("tally")[0]!.textContent).toBe("1 In · 0 Maybe · 0 Pass"));
    cleanup();

    h.api.as(WANJIRU).vote(planId, mine, "in");
    render(h.wrap(<PlanVoteScreen />));
    await waitFor(() => expect(screen.getAllByTestId("tally")[0]!.textContent).toBe("2 In · 0 Maybe · 0 Pass"));
    cleanup();
    env.params = { planId, mode: "swipe" };
    render(h.wrap(<PlanVoteScreen />));
    await find("swipe");
    fireEvent.click(screen.getByRole("button", { name: /^In for / }));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/pitches/${p2}/vote`).some((c) => (c.body as { via: string }).via === "swipe")).toBe(true));
    cleanup();

    // The organiser locks; the deciding moment, then It's on.
    env.params = { planId };
    render(h.wrap(<PlanVoteScreen />));
    fireEvent.click(await find("lock-now"));
    fireEvent.click(await find("lock-confirm"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/plan/${planId}/result?deciding=1`));
    cleanup();
    env.params = { planId, deciding: "1" };
    render(h.wrap(<PlanResultScreen />));
    expect(await find("deciding")).toBeTruthy();
    expect((await screen.findByTestId("winner", {}, { timeout: 10000 })).textContent).toBe(PLACES[1]!.name);
    expect(id("headline").textContent).toBe("It's on.");
    expect(id("reasons").textContent).toContain("Most liked, nobody said no");
    expect(await find("book-tilly")).toBeTruthy();
    expect(id("cant-make-it")).toBeTruthy();
  });

  it("says the totals are loading after your vote, and never a row of zeros, until they arrive", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const p = h.api.as(OTIENO).pitch(planId, PLACES[2]!.id);
    h.api.as(OTIENO).vote(planId, p, "pass");
    env.params = { planId };
    render(h.wrap(<PlanVoteScreen />));
    await find(`vote-card-${p}`);
    const arrive = h.api.holdTotals();
    fireEvent.click(screen.getAllByRole("radio", { name: "In" })[0]!);
    expect((await find("tally-loading")).textContent).toBe("Loading the totals…");
    expect(screen.queryByTestId("tally")).toBeNull();
    arrive();
    await waitFor(() => expect(screen.getAllByTestId("tally")[0]!.textContent).toBe("1 In · 0 Maybe · 1 Pass"));
    expect(screen.queryByTestId("tally-loading")).toBeNull();
  });

  it("says most of you are free only when more than half are", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 7);
    const range = { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) };
    const { plan } = await h.client.call("createPlan", { body: { occasion: "dinner", mode: "open", crewId: CREW_ID, planDate: day, proposedWindow: range, memberIds: [WANJIRU, OTIENO] } });
    h.api.as(WANJIRU).join(plan.id);
    h.api.as(OTIENO).join(plan.id);
    env.params = { planId: plan.id };
    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("time-works"));
    expect(await screen.findByText(/^Best time so far:/)).toBeTruthy();
    expect(screen.queryByText(/Most of you are free/)).toBeNull();
    cleanup();
    await h.client.call("putAvailability", { params: { planId: plan.id }, body: { answer: "works" } });
    h.api.plans.get(plan.id)!.availability.set(WANJIRU, { answer: "works", ranges: [range] });
    render(h.wrap(<PlanScreen />));
    expect(await screen.findByText(/^Most of you are free /)).toBeTruthy();
  });

  it("works with a group-loop plan, the kind the phone makes: home, pitch, vote, result, booking", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 7);
    const r = await h.client.call("createPlan", { body: { occasion: "dinner", mode: "open", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
    const planId = r.plan.id;
    expect(r.plan.loop?.mode).toBe("open");
    env.params = { planId };

    render(h.wrap(<PlanScreen />));
    expect(await find("time-works")).toBeTruthy();
    expect(id("go-pitch")).toBeTruthy();
    cleanup();

    render(h.wrap(<PlanPitchScreen />));
    expect((await find("pitch-left")).textContent).toContain("6 pitches leftThe list takes 6 spots.");
    fireEvent.change(id("pitch-search"), { target: { value: PLACES[1]!.name.slice(0, 5) } });
    fireEvent.click(await screen.findByRole("button", { name: `Pitch ${PLACES[1]!.name}` }));
    await waitFor(() => expect(id("pitch-left").textContent).toContain("5 pitches left"));
    cleanup();

    const mine = h.api.plans.get(planId)!.pitches[0]!.id;
    h.api.as(WANJIRU).join(planId);
    h.api.as(WANJIRU).vote(planId, mine, "in");
    render(h.wrap(<PlanVoteScreen />));
    await find(`vote-card-${mine}`);
    fireEvent.click(screen.getByRole("radio", { name: "In" }));
    await waitFor(() => expect(id("voters").textContent).toBe("2 voted"));
    fireEvent.click(id("lock-now"));
    expect(screen.getByText(/^2 have voted\./)).toBeTruthy();
    fireEvent.click(await find("lock-confirm"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/plan/${planId}/result?deciding=1`));
    cleanup();

    render(h.wrap(<PlanResultScreen />));
    expect((await find("winner")).textContent).toBe(PLACES[1]!.name);
    expect(screen.getByText("Locked by the organiser")).toBeTruthy();
    expect(id("win-tally").textContent).toBe("2 In · 0 Maybe · 0 Pass");
    expect(await find("book-tilly")).toBeTruthy();
    cleanup();

    render(h.wrap(<PlanBookingScreen />));
    expect((await find("plan-booking")).textContent).toContain(PLACES[1]!.name);
  });

  it("T37: the organiser pins a note; it reads on the plan; a friend sees it with no way to change it", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 7);
    const r = await h.client.call("createPlan", { body: { occasion: "dinner", mode: "simple", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
    const planId = r.plan.id;
    h.api.as(WANJIRU).join(planId);
    env.params = { planId };

    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("note-edit"));
    fireEvent.change(id("note-input"), { target: { value: "Budget around 1,500 each. Meet at the gate." } });
    fireEvent.click(id("note-save"));
    await waitFor(() => expect(id("pinned-note-text").textContent).toBe("Budget around 1,500 each. Meet at the gate."));
    expect(id("pinned-note").textContent).toContain("Note pinned. 1 person who is Going or Maybe was told.");
    expect(h.api.writes(`/plans/${planId}/note`).at(-1)!.body).toEqual({ text: "Budget around 1,500 each. Meet at the gate." });

    fireEvent.click(id("note-remove"));
    await waitFor(() => expect(screen.queryByTestId("pinned-note-text")).toBeNull());
    expect(h.api.writes(`/plans/${planId}/note`).at(-1)!.body).toEqual({ text: null });
    cleanup();

    // Seen by a friend: Wanjiru organises this one, so the phone (Amani) is a member.
    const p = h.api.plans.get(planId)!;
    p.note = { text: "Dress code: smart casual.", at: new Date().toISOString() };
    const amani = p.members.find((m) => m.userId === ME)!;
    const wanjiru = p.members.find((m) => m.userId === WANJIRU)!;
    amani.role = "member";
    wanjiru.role = "organiser";
    p.members = [wanjiru, ...p.members.filter((m) => m !== wanjiru)];
    render(h.wrap(<PlanScreen />));
    expect((await find("pinned-note-text")).textContent).toBe("Dress code: smart casual.");
    expect(id("pinned-note").textContent).toMatch(/^Note from /);
    expect(screen.queryByTestId("note-edit")).toBeNull();
  });

  it("joins with a code from the Plan tab", async () => {
    const h = await planHarness();
    await seedPlan(h);
    render(h.wrap(<PlansScreen />));
    fireEvent.click(await find("join-code"));
    // Someone who answered in a browser is told how not to be counted twice; the app cannot see that place.
    expect(id("join-code-link-note").textContent).toContain("sign in to Plansy in that browser, open the link again and tap \"That's me\"");
    fireEvent.change(id("join-code-input"), { target: { value: "kptrwz" } });
    fireEvent.click(id("join-code-go"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/plan\/.+\?joined=1$/)));
  });

  it("a code for a plan that was called off says who called it off", async () => {
    const h = await planHarness();
    const p = h.api.plans.get(await seedPlan(h))!;
    p.status = "cancelled";
    p.members = p.members.filter((m) => m.userId === WANJIRU);
    render(h.wrap(<PlansScreen />));
    fireEvent.click(await find("join-code"));
    fireEvent.change(id("join-code-input"), { target: { value: "kptrwz" } });
    fireEvent.click(id("join-code-go"));
    expect(await screen.findByText(`${p.members[0]!.firstName} called this plan off.`)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("the Plan tab when plans could not load", () => {
  it("shows the error and Try again, never that there is nothing on", async () => {
    const h = await planHarness();
    await seedPlan(h);
    const real = h.deps.api.call.bind(h.deps.api);
    let down = true;
    vi.spyOn(h.deps.api, "call").mockImplementation(((route: string, opts: unknown) =>
      down && route === "listPlans" ? Promise.reject(new ApiCallError(0, "network", "failed")) : real(route as never, opts as never)) as never);
    render(h.wrap(<PlansScreen />));
    const again = await find("try-load-again");
    // What happened, then what is safe (F19).
    expect(document.body.textContent).toContain("We couldn't load your plans");
    expect(document.body.textContent).toContain("Your votes and plans are safe.");
    expect(document.body.textContent).not.toContain("Nothing planned");
    down = false;
    fireEvent.click(again);
    await waitFor(() => expect(document.querySelector('[data-testid^="plan-row-"]')).toBeTruthy());
    expect(screen.queryByTestId("try-load-again")).toBeNull();
  });
});

describe("F-5: booking by the organiser", () => {
  async function lockedPlan() {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    const b = h.api.as(OTIENO).pitch(planId, PLACES[2]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    h.api.as(OTIENO).vote(planId, a, "in");
    h.api.as(OTIENO).vote(planId, b, "maybe");
    h.api.lock(planId);
    env.params = { planId };
    return { h, planId, a, b };
  }

  it("says why it won once when the line is stored as both the summary and the only reason (journey fault F9)", async () => {
    const { h, planId } = await lockedPlan();
    const line = "Made-up Grill won. 2 of 3 said In, nobody passed.";
    Object.assign(h.api.plans.get(planId)!.result!, { summary: line, reasons: [line] });
    render(h.wrap(<PlanResultScreen />));
    await find("reasons");
    expect(screen.getAllByText(line)).toHaveLength(1);
  });

  it("shows every detail, sends on one tap, tracks, and confirms", async () => {
    const { h, planId } = await lockedPlan();
    render(h.wrap(<PlanBookingScreen />));
    const text = await find("request-text");
    expect(text.textContent).toContain(`table for 3`);
    expect(text.textContent).toContain("Plansy's booking assistant (AI)");
    expect(screen.getByText("Test mode: nothing is sent")).toBeTruthy();
    fireEvent.click(id("send-request"));
    await find("preview-links");
    expect(h.bookings.approvals[0]!.details).toMatchObject({ venue: PLACES[0]!.name, partySize: 3, name: "Amani", time: 19 * 60 + 30 });
    await act(async () => h.bookings.preview(planId, "confirmed"));
    expect((await find("booked")).textContent).toBe("You're booked.");
    expect(screen.getByText(/^PLS-/)).toBeTruthy();
  });

  // pf25: after a hand-off, the server's own words; a port that adds them to the stand-in's booking.
  for (const theme of ["light", "dark"] as const) {
    it(`says a person on the desk has the request, and never calls it booked (${theme})`, async () => {
      const port = localBookings({ seenAfterMs: 60_000 });
      const get = port.get.bind(port);
      const handoff = { withDesk: true, line: "Our desk is handling this booking. Nothing is booked until the venue says yes.", nameChange: null };
      port.get = async (p) => {
        const b = await get(p);
        return b ? { ...b, handoff } : b;
      };
      const h = await planHarness({ bookings: port, theme });
      const planId = await seedPlan(h);
      const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
      h.api.as(WANJIRU).vote(planId, a, "in");
      h.api.lock(planId);
      env.params = { planId };
      await port.send(planId, a, { venue: PLACES[0]!.name, planDate: "2027-02-05", time: 1200, window: null, partySize: 3, name: "Amani", notes: "" });
      render(h.wrap(<PlanBookingScreen />));
      expect((await find("handoff")).textContent).toContain("Nothing is booked until the venue says yes.");
      expect(screen.getByText("Our desk has it")).toBeTruthy();
      expect(screen.queryByTestId("booked")).toBeNull();
      expect(screen.queryByTestId("name-told")).toBeNull();
    });
  }

  it("a new organiser gets the words for the venue and says they told them; one tap only", async () => {
    const port = localBookings({ seenAfterMs: 60_000 });
    const get = port.get.bind(port);
    const nameChange = { name: "Amani", messageToSend: "Hi, please put it under Amani now." };
    port.get = async (p) => {
      const b = await get(p);
      return b ? { ...b, handoff: { withDesk: false, line: "You run this plan now.", nameChange } } : b;
    };
    let release = () => {};
    const told = vi.fn(() => new Promise<never>((resolve) => { release = () => resolve(undefined as never); }));
    port.tellNameChange = told;
    const h = await planHarness({ bookings: port });
    const planId = await seedPlan(h);
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    h.api.lock(planId);
    env.params = { planId };
    await port.send(planId, a, { venue: PLACES[0]!.name, planDate: "2027-02-05", time: 1200, window: null, partySize: 3, name: "Zawadi", notes: "" });
    render(h.wrap(<PlanBookingScreen />));
    expect((await find("handoff")).textContent).toContain("Hi, please put it under Amani now.");
    fireEvent.click(id("name-told"));
    fireEvent.click(id("name-told"));
    expect(told).toHaveBeenCalledTimes(1);
    await act(async () => release());
    await waitFor(() => expect(screen.queryByTestId("handoff")).toBeNull());
  });

  it("the last organiser deleted their account: the new one reads whose name is on it before they send", async () => {
    const port = localBookings();
    port.newNameLine = async () => "Your name is on this now. Add a note if the place should know something.";
    const h = await planHarness({ bookings: port });
    const planId = await seedPlan(h);
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    h.api.lock(planId);
    env.params = { planId };
    render(h.wrap(<PlanBookingScreen />));
    expect((await find("new-name")).textContent).toBe("Your name is on this now. Add a note if the place should know something.");
    expect(id("send-request")).toBeTruthy();
    cleanup();
    port.newNameLine = async () => null;
    render(h.wrap(<PlanBookingScreen />));
    await find("send-request");
    expect(screen.queryByTestId("new-name")).toBeNull();
  });

  it("full: re-plan with the runner-up or a 10-minute quick re-vote", async () => {
    const { h, planId, b } = await lockedPlan();
    render(h.wrap(<PlanBookingScreen />));
    fireEvent.click(await find("send-request"));
    await find("preview-links");
    await act(async () => h.bookings.preview(planId, "declined"));
    expect((await find("replan")).textContent).toContain("You haven't been charged");
    fireEvent.click(id("quick-revote"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/plan/${planId}/vote`));
    const reopen = h.api.writes(`/plans/${planId}/reopen`)[0]!.body as { deadline: string };
    expect(Date.parse(reopen.deadline) - Date.now()).toBeGreaterThan(9 * 60_000);
    expect(h.api.plans.get(planId)!.result).toBeNull();
    expect(b).toBeTruthy();
  });

  it("after a quick re-vote the new winner can be booked (the old declined booking is history)", async () => {
    const { h, planId, a, b } = await lockedPlan();
    await h.bookings.send(planId, a, { venue: "x", planDate: "2027-02-05", time: 1200, window: null, partySize: 3, name: "Amani", notes: "" });
    h.bookings.preview(planId, "declined");
    await h.client.call("reopenPlan", { params: { planId }, body: {} });
    h.api.as(WANJIRU).vote(planId, a, "pass");
    h.api.as(OTIENO).vote(planId, a, "pass");
    h.api.as(WANJIRU).vote(planId, b, "in");
    h.api.as(OTIENO).vote(planId, b, "in");
    h.api.lock(planId);
    render(h.wrap(<PlanResultScreen />));
    expect((await find("winner")).textContent).toBe(PLACES[2]!.name);
    expect(await find("book-tilly")).toBeTruthy();
    expect(screen.queryByText(/couldn't take it/)).toBeNull();
    cleanup();
    render(h.wrap(<PlanBookingScreen />));
    expect((await find("request-text")).textContent).toContain("table for 3");
    expect(screen.getByText(new RegExp(`Before I book: .*${PLACES[2]!.name}`))).toBeTruthy();
  });

  it("a runner-up booked after the decision that also says no stays on Re-plan (not the first winner)", async () => {
    const { h, planId, a, b } = await lockedPlan();
    await h.bookings.send(planId, a, { venue: PLACES[0]!.name, planDate: "2027-02-05", time: 1200, window: null, partySize: 3, name: "Amani", notes: "" });
    h.bookings.preview(planId, "declined");
    await new Promise((r) => setTimeout(r, 5));
    await h.bookings.send(planId, b, { venue: PLACES[2]!.name, planDate: "2027-02-05", time: 1200, window: null, partySize: 3, name: "Amani", notes: "" });
    h.bookings.preview(planId, "declined");
    render(h.wrap(<PlanBookingScreen />));
    expect((await find("replan")).textContent).toContain(PLACES[2]!.name);
    cleanup();
    render(h.wrap(<PlanResultScreen />));
    expect(await screen.findByText(/couldn't take it/)).toBeTruthy();
    expect(screen.queryByTestId("book-tilly")).toBeNull();
  });

  it("a booking made directly: cancelling says to tell the venue yourself", async () => {
    const port = localBookings({ optedIn: () => false });
    const h = await planHarness({ bookings: port });
    const planId = await seedPlan(h);
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    h.api.lock(planId);
    await port.recordOwn(planId, a, { venue: PLACES[0]!.name, planDate: "2027-02-05", time: 1200, window: null, partySize: 3, name: "Amani", notes: "" }, "self_whatsapp", "yes");
    env.params = { planId };
    render(h.wrap(<PlanBookingScreen />));
    await find("booked");
    expect(screen.getByText("As you agreed with them")).toBeTruthy();
    fireEvent.click(id("cancel-booking"));
    expect(await screen.findByText(/please let .* know yourself/)).toBeTruthy();
  });

  it("a venue that hasn't joined: message them yourself, then say how it went", async () => {
    const port = localBookings({ optedIn: () => false });
    const h3 = await planHarness({ bookings: port });
    const planId = await seedPlan(h3);
    const a = h3.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h3.api.as(WANJIRU).vote(planId, a, "in");
    h3.api.lock(planId);
    env.params = { planId };
    render(h3.wrap(<PlanBookingScreen />));
    expect((await find("request-text")).textContent).toMatch(/^Hi, I'd like to book a table for 3/);
    fireEvent.click(id("message-venue"));
    fireEvent.click(await find("they-said-yes"));
    expect((await find("booked")).textContent).toBe("You're booked.");
  });

  it("It's on after a quick re-vote says voting is open again, not that nothing won", async () => {
    const { h, planId } = await lockedPlan();
    await h.client.call("reopenPlan", { params: { planId }, body: { deadline: new Date(Date.now() + 10 * 60_000).toISOString() } });
    render(h.wrap(<PlanResultScreen />));
    // Said once the plan's own messages show it was opened again.
    await waitFor(() => expect(id("headline").textContent).toBe("Back to the Huddle."));
    expect(screen.queryByText(/No winner yet|organiser can open the plan again/)).toBeNull();
    expect(screen.queryByTestId("book-tilly")).toBeNull();
    fireEvent.click(id("vote-again"));
    expect(router.replace).toHaveBeenCalledWith(`/plan/${planId}/vote`);
  });
});

describe("privacy: no private answer on a shared screen", () => {
  it("budgets, not-tonight items and other people's votes never show on Plan home, Huddle, It's on or Who's coming", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    await h.client.call("putNeeds", { params: { planId }, body: { budgetCapMinor: 250_000, currency: "KES", notTonight: ["No clubs"] } });
    h.api.as(WANJIRU).needs(planId, 120_000, ["No alcohol tonight"]);
    const p = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, p, "pass");
    env.params = { planId };
    const secret = /2,500|1,200|No clubs|No alcohol tonight|Pass on|voted Pass|Wanjiru.*Pass/;
    for (const S of [PlanScreen, PlanVoteScreen, PlanMembersScreen]) {
      render(h.wrap(<S />));
      await find("cant-make-it");
      expect(document.body.textContent).not.toMatch(secret);
      cleanup();
    }
    h.api.lock(planId);
    render(h.wrap(<PlanResultScreen />));
    await find("winner");
    expect(document.body.textContent).not.toMatch(/2,500|1,200|No clubs|No alcohol tonight|Wanjiru/);
    // Shared screens never read anyone's needs, and never ask who voted what.
    expect(h.api.reads(`/plans/${planId}/needs`)).toHaveLength(0);
    expect(h.api.reads(`/plans/${planId}/votes`)).toHaveLength(0);
  });
});

describe("offline and back", () => {
  it("a vote cast offline waits, says so, and sends when the phone is back online", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const p = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    env.params = { planId };
    const view = render(h.wrap(<PlanVoteScreen />));
    await find(`vote-card-${p}`);
    h.api.setOffline(true);
    env.net = { isConnected: false, isInternetReachable: false };
    view.rerender(h.wrap(<PlanVoteScreen />));
    fireEvent.click(screen.getAllByRole("radio", { name: "Maybe" })[0]!);
    expect((await find("queued-notice")).textContent).toContain("Your vote is saved and will send when you're back online.");
    expect(screen.getAllByRole("radio", { name: "Maybe" })[0]!.getAttribute("aria-checked")).toBe("true");
    expect(h.api.writes(`/plans/${planId}/pitches/${p}/vote`)).toHaveLength(0);
    h.api.setOffline(false);
    env.net = { isConnected: true, isInternetReachable: true };
    view.rerender(h.wrap(<PlanVoteScreen />));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/pitches/${p}/vote`)[0]!.body).toEqual({ value: "maybe", via: "list" }));
    await waitFor(() => expect(screen.queryByTestId("queued-notice")).toBeNull());
    expect(h.api.plans.get(planId)!.votes.get(ME)!.get(p)).toBe("maybe");
  });

  it("the organiser can't lock while their own votes are still waiting to send", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const p = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, p, "in");
    env.params = { planId };
    render(h.wrap(<PlanVoteScreen />));
    await find(`vote-card-${p}`);
    h.api.setVotesBusy(true);
    fireEvent.click(screen.getAllByRole("radio", { name: "Pass" })[0]!);
    await find("queued-notice");
    fireEvent.click(id("lock-now"));
    fireEvent.click(await find("lock-confirm"));
    expect(await screen.findByText("Your own votes haven't sent yet. Try again in a moment.")).toBeTruthy();
    expect(h.api.writes(`/plans/${planId}/lock`)).toHaveLength(0);
    // Once the server takes votes again, the lock sends mine first, then locks.
    h.api.setVotesBusy(false);
    fireEvent.click(id("lock-now"));
    fireEvent.click(await find("lock-confirm"));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/lock`)).toHaveLength(1));
    expect(h.api.plans.get(planId)!.votes.get(ME)!.get(p)).toBe("pass");
  });
});

describe("called off: Undo, then Bring it back (F17)", () => {
  it("the organiser gets Undo right after calling it off; Undo brings it back through the API", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    env.params = { planId };
    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("call-off"));
    fireEvent.click(await find("call-off-confirm"));
    expect((await find("undo-call-off")).textContent).toContain("You called the plan off.");
    expect(screen.queryByTestId("bring-back")).toBeNull();
    fireEvent.click(id("undo"));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/restore`)).toHaveLength(1));
    expect((await find("back-on")).textContent).toContain("It's back on. Everyone in the plan was told.");
    // Back to the stage it was in when called off (nobody had pitched yet).
    expect(h.api.plans.get(planId)!.status).toBe("gathering");
  });

  it("later: Bring it back; a booked plan comes back decided, not booked, and says so", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.lock(planId);
    h.api.plans.get(planId)!.status = "booked";
    await h.client.call("cancelPlan", { params: { planId } });
    env.params = { planId };
    render(h.wrap(<PlanScreen />));
    expect((await find("bring-back-card")).textContent).toContain("A cancelled booking stays cancelled.");
    expect(screen.queryByTestId("undo")).toBeNull();
    fireEvent.click(id("bring-back"));
    expect((await find("back-on")).textContent).toContain("The venue booking stays cancelled");
    expect(h.api.plans.get(planId)!.status).toBe("locked");
  });

  it("a friend, or a plan whose time has passed, gets no way back", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    await h.client.call("cancelPlan", { params: { planId } });
    const p = h.api.plans.get(planId)!;
    // Wanjiru organises; the phone's user is a friend.
    const me = p.members.find((m) => m.userId === ME)!;
    const w = p.members.find((m) => m.userId === WANJIRU)!;
    me.role = "member";
    w.role = "organiser";
    p.members = [w, ...p.members.filter((m) => m !== w)];
    env.params = { planId };
    render(h.wrap(<PlanScreen />));
    expect(await screen.findByText("The organiser called this plan off.")).toBeTruthy();
    expect(screen.queryByTestId("bring-back")).toBeNull();
    expect(screen.queryByTestId("undo")).toBeNull();
    cleanup();

    const h2 = await planHarness();
    const past = await seedPlan(h2);
    await h2.client.call("cancelPlan", { params: { planId: past } });
    h2.api.plans.get(past)!.proposedWindow = { start: new Date(Date.now() - 3600_000).toISOString(), end: new Date(Date.now() + 3600_000).toISOString() };
    env.params = { planId: past };
    render(h2.wrap(<PlanScreen />));
    expect(await screen.findByText("You called this plan off.")).toBeTruthy();
    expect(screen.queryByTestId("bring-back")).toBeNull();
  });
});

describe("a table asked for or booked (D7)", () => {
  it.each(["locked", "booking", "booked"] as const)("the organiser can still call it off and gets the words for the venue (%s)", async (status) => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.lock(planId);
    h.api.plans.get(planId)!.status = status;
    h.api.plans.get(planId)!.toSend = ["Hi, we have to cancel our table."];
    env.params = { planId };
    render(h.wrap(<PlanScreen />));
    await find("cant-make-it");
    fireEvent.click(await find("call-off"));
    fireEvent.click(await find("call-off-confirm"));
    const words = await find("venue-words");
    expect(words.textContent).toContain("Plansy has not told the venue");
    expect(words.textContent).toContain("Hi, we have to cancel our table.");
  });

  it("nothing to call off once the night has happened", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.lock(planId);
    h.api.plans.get(planId)!.status = "happened";
    env.params = { planId };
    render(h.wrap(<PlanScreen />));
    await find("who");
    expect(screen.queryByTestId("call-off")).toBeNull();
  });

  it("the booking screen says when fewer are coming than the table is for", async () => {
    const port = localBookings({ optedIn: () => false });
    const h = await planHarness({ bookings: port });
    const planId = await seedPlan(h);
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    h.api.lock(planId);
    await port.recordOwn(planId, a, { venue: PLACES[0]!.name, planDate: "2027-02-05", time: 1200, window: null, partySize: 3, name: "Amani", notes: "" }, "self_whatsapp", "yes");
    env.params = { planId };
    render(h.wrap(<PlanBookingScreen />));
    await find("booked");
    expect(screen.queryByTestId("resize")).toBeNull();
    cleanup();
    h.api.plans.get(planId)!.members.find((m) => m.userId === WANJIRU)!.state = "out";
    render(h.wrap(<PlanBookingScreen />));
    expect((await find("resize")).textContent).toContain("2 people are coming now, and the table is for 3. Tell them.");
  });
});

describe("an organiser alone (F19)", () => {
  it("is told what to do when there is no place yet; not once a friend is in", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 7);
    const r = await h.client.call("createPlan", { body: { occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) } } });
    env.params = { planId: r.plan.id };
    render(h.wrap(<PlanScreen />));
    expect((await find("alone-hint")).textContent).toContain("It's just you so far. Pitch a place, then lock it.");
    cleanup();
    const planId = await seedPlan(h);
    env.params = { planId };
    render(h.wrap(<PlanScreen />));
    await find("cant-make-it");
    expect(screen.queryByTestId("alone-hint")).toBeNull();
  });
});

describe("can't make it, on every Plan screen", () => {
  it("is on Plan home, Pitch, Huddle, Who's coming, It's on and Booking, and asks once", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    const p = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, p, "in");
    env.params = { planId };
    for (const S of [PlanScreen, PlanPitchScreen, PlanVoteScreen, PlanMembersScreen]) {
      render(h.wrap(<S />));
      expect(await find("cant-make-it")).toBeTruthy();
      cleanup();
    }
    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("cant-make-it"));
    fireEvent.click(await find("cant-make-it-confirm"));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/me/state`)[0]!.body).toEqual({ state: "out" }));
    expect(await find("rejoin")).toBeTruthy();
    cleanup();
    h.api.lock(planId);
    for (const S of [PlanResultScreen, PlanBookingScreen]) {
      render(h.wrap(<S />));
      expect(await find("rejoin")).toBeTruthy();
      cleanup();
    }
  });
});

describe("every option is no longer listed", () => {
  // The fake API gives a pitch of a place it does not know no target, as the real one does for a removed place.
  const GONE = "99999999-9999-4999-8999-999999999999";

  it("says so on Plan home, Vote and Pitch, offers a new pitch, and no lock", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(WANJIRU).pitch(planId, GONE);
    env.params = { planId };
    for (const S of [PlanScreen, PlanPitchScreen]) {
      render(h.wrap(<S />));
      expect((await find("all-gone")).textContent).toContain("These options are no longer listed. Pitch another spot.");
      cleanup();
    }
    render(h.wrap(<PlanVoteScreen />));
    expect((await find("all-gone")).textContent).toContain("These options are no longer listed.");
    expect(screen.queryByText("Lock it now")).toBeNull();
    expect(id("done-voting")).toBeTruthy();
    fireEvent.click(id("all-gone-pitch"));
    expect(router.push).toHaveBeenCalled();
  });

  it("says nothing while one option is still listed", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.as(WANJIRU).pitch(planId, GONE);
    h.api.as(OTIENO).pitch(planId, PLACES[0]!.id);
    env.params = { planId };
    render(h.wrap(<PlanVoteScreen />));
    await find("cant-make-it");
    expect(screen.queryByTestId("all-gone")).toBeNull();
  });
});

describe("the plan screens say only what they know (screen claims U2, U17, U19)", () => {
  /** The same app, with one call changed. */
  function patch(h: Awaited<ReturnType<typeof planHarness>>, name: string, fn: (real: () => Promise<unknown>) => Promise<unknown>) {
    const real = h.deps.api;
    h.deps.api = { ...real, call: ((n: string, req: unknown) => (n === name ? fn(() => real.call(n as never, req as never)) : real.call(n as never, req as never))) as typeof real.call };
  }

  it("a vote count that could not be read is not 0 (U19)", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    await h.client.call("createPitch", { params: { planId }, body: { placeId: PLACES[0]!.id, source: "search" } });
    patch(h, "planTotals", async () => { throw new Error("made-up failure"); });
    env.params = { planId };
    render(h.wrap(<PlanVoteScreen />));
    expect((await find("voters")).textContent).toBe("Couldn't load the votes");
    expect(document.body.textContent).not.toMatch(/0 of \d voted|0 voted/);
  });

  it("guests who are in count towards the table (pf20-fix2)", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    await h.client.call("createPitch", { params: { planId }, body: { placeId: PLACES[0]!.id, source: "search" } });
    h.api.lock(planId);
    patch(h, "getPlan", async (real) => {
      const r = (await real()) as { plan: object };
      return { ...r, plan: { ...r.plan, coming: { count: 7, maybe: 0, setByHand: false, names: [] } } };
    });
    env.params = { planId };
    render(h.wrap(<PlanResultScreen />));
    await find("winner");
    await waitFor(() => expect(document.body.textContent).toMatch(/table for 7/));
  });

  it("a decided event that is cancelled says so, and only In counts as going", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    await h.client.call("createPitch", { params: { planId }, body: { placeId: PLACES[0]!.id, source: "search" } });
    h.api.lock(planId);
    patch(h, "listPitches", async (real) => {
      const r = (await real()) as { pitches: { target: object | null }[] };
      return { pitches: r.pitches.map((p) => ({ ...p, target: { ...p.target, eventStatus: "cancelled" } })) };
    });
    patch(h, "getPlan", async (real) => {
      const r = (await real()) as { plan: { members: { userId: string }[] } };
      return { ...r, plan: { ...r.plan, members: r.plan.members.map((m) => (m.userId === OTIENO ? { ...m, state: "maybe" } : m)) } };
    });
    env.params = { planId };
    render(h.wrap(<PlanResultScreen />));
    expect((await find("event-changed")).textContent).toContain("Cancelled. The event page says so now.");
    await waitFor(() => expect(document.body.textContent).toMatch(/table for 2/));
    expect(document.body.textContent).not.toMatch(/table for 3/);
    expect((await find("headline")).textContent).toBe("This event was cancelled");
  });

  it.each([["closed_temporarily", "closed for now"], ["closed_permanently", "closed for good"]])("a decided place that is %s says so (walk 4, M5)", async (status, word) => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    await h.client.call("createPitch", { params: { planId }, body: { placeId: PLACES[0]!.id, source: "search" } });
    h.api.lock(planId);
    patch(h, "listPitches", async (real) => {
      const r = (await real()) as { pitches: { target: object | null }[] };
      return { pitches: r.pitches.map((p) => ({ ...p, target: { ...p.target, placeStatus: status } })) };
    });
    env.params = { planId };
    const shown = render(h.wrap(<PlanResultScreen />));
    expect((await find("place-closed")).textContent).toContain(`We have ${PLACES[0]!.name} as ${word}.`);
    expect((await find("headline")).textContent).toBe(`This place is ${word}`);
    expect(screen.queryByTestId("book-tilly")).toBeNull();
    shown.unmount();
    render(h.wrap(<PlanScreen />));
    expect((await find("place-closed")).textContent).toContain(word);
  });
});

describe("a member who has not voted (GD-10)", () => {
  it("is not told that nobody has voted when the API sends no counts", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 7);
    const r = await h.client.call("createPlan", { body: { occasion: "dinner", mode: "open", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU] } });
    const planId = r.plan.id;
    const pitch = h.api.as(ME).pitch(planId, PLACES[1]!.id);
    env.params = { planId };
    // The fake API sends what the real one does before your own vote: nothing to count.
    render(h.wrap(<PlanVoteScreen />));
    await find(`vote-card-${pitch}`);
    expect(screen.queryByTestId("voters")).toBeNull();
    fireEvent.click(id("lock-now"));
    expect(screen.queryByText(/\d+( of \d+)? (have|has) voted/)).toBeNull();
    expect(screen.getByText(/^The votes so far decide/)).toBeTruthy();
  });
});

describe("pwfix29: the plan page and members", () => {
  it("offline with no saved plan says no vote is saved, and reads again as soon as the phone is back", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    env.params = { planId };
    h.api.setOffline(true);
    env.net = { isConnected: false, isInternetReachable: false };
    const view = render(h.wrap(<PlanScreen />));
    expect(await screen.findByText("You're offline")).toBeTruthy();
    expect(screen.queryByText(/vote is saved/i)).toBeNull();
    h.api.setOffline(false);
    env.net = { isConnected: true, isInternetReachable: true };
    view.rerender(h.wrap(<PlanScreen />));
    // Well inside the 15 second poll.
    expect(await find("who")).toBeTruthy();
  });

  it("an address that is not a plan id says the plan isn't open to you", async () => {
    const h = await planHarness();
    env.params = { planId: "not-a-plan" };
    render(h.wrap(<PlanScreen />));
    expect(await screen.findByText("This plan isn't open to you")).toBeTruthy();
    expect(h.api.calls.filter((c) => c.path.includes("not-a-plan"))).toHaveLength(0);
  });

  it("the code line names the Plans tab", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    env.params = { planId };
    render(h.wrap(<PlanMembersScreen />));
    expect((await find("keycode")).textContent).toContain("They tap Plans, then Join with a code.");
  });

  it("the organiser removes one person after a question, and turns away a waiting one", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    h.api.plans.get(planId)!.members.find((m) => m.userId === OTIENO)!.joinApproved = false;
    env.params = { planId };
    render(h.wrap(<PlanMembersScreen />));
    await find("plan-members");
    fireEvent.click(await find(`remove-${WANJIRU}`));
    expect(h.api.writes(`/plans/${planId}/members/${WANJIRU}`)).toHaveLength(0);
    expect(screen.getByText("Remove Wanjiru?")).toBeTruthy();
    fireEvent.click(id("remove-confirm"));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/members/${WANJIRU}`)[0]!.method).toBe("DELETE"));
    await waitFor(() => expect(screen.queryByTestId(`member-${WANJIRU}`)).toBeNull());
    fireEvent.click(id(`say-no-${OTIENO}`));
    expect(screen.getByText("Say no to Otieno?")).toBeTruthy();
    fireEvent.click(id("remove-confirm"));
    await waitFor(() => expect(screen.queryByTestId(`member-${OTIENO}`)).toBeNull());
    expect(screen.queryByTestId(`remove-${ME}`)).toBeNull();
  });

  it("a member who does not organise sees no remove button", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 7);
    const r = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU] } });
    const p = h.api.plans.get(r.plan.id)!;
    p.members.reverse();
    p.members[0]!.role = "organiser";
    p.members.find((m) => m.userId === ME)!.role = "member";
    env.params = { planId: r.plan.id };
    render(h.wrap(<PlanMembersScreen />));
    await find("plan-members");
    expect(screen.queryByTestId(`remove-${WANJIRU}`)).toBeNull();
  });
});

describe("an \"I decide\" plan on the phone", () => {
  it("sends the version on screen with a time answer, a vote and Can't make it", async () => {
    const h = await planHarness();
    const { planId, pitch } = await seedIDecide(h);
    env.params = { planId };
    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("time-works"));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/availability`)[0]!.body).toEqual({ answer: "works", rev: 5 }));
    cleanup();

    render(h.wrap(<PlanVoteScreen />));
    await find(`vote-card-${pitch}`);
    fireEvent.click(screen.getAllByRole("radio", { name: "In" })[0]!);
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/pitches/${pitch}/vote`)[0]!.body).toEqual({ value: "in", via: "list", rev: 5 }));
    cleanup();

    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("cant-make-it"));
    fireEvent.click(await find("cant-make-it-confirm"));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/me/state`)[0]!.body).toEqual({ state: "out", rev: 5 }));
  });

  it.each([
    ["a time answer", ["time-works"]],
    ["Can't make it", ["cant-make-it", "cant-make-it-confirm"]],
  ])("reads the plan again when %s was made on an old version", async (_what, taps) => {
    const h = await planHarness();
    const { planId } = await seedIDecide(h);
    env.params = { planId };
    render(h.wrap(<PlanScreen />));
    await find(taps[0]!);
    const row = h.api.plans.get(planId)!;
    row.iDecide = { ...row.iDecide!, rev: 6, changed: "time" };
    const read = h.api.reads(`/plans/${planId}`).length;
    for (const t of taps) fireEvent.click(await find(t));
    await waitFor(() => expect(h.api.reads(`/plans/${planId}`).length).toBeGreaterThan(read));
    expect((await screen.findAllByText("The time has just changed. Have a look, then answer.")).length).toBeGreaterThan(0);
  });
});
