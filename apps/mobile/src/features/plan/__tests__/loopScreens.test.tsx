/**
 * G6 (B55m) on the phone, on the in-memory Plan API: Simple mode first (4 steps, at most 6 taps), More options one tap
 * away, the plan home's loop lines, the hold sheet word for word, booking words, and the night's follow-ups.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { localDesk } from "../data/deskBooking";
import { holdRef } from "../logic/copy";
import { dayOf, addDays, isoAt } from "../logic/time";
import { NewPlanScreen } from "../screens/NewPlan";
import { PlanScreen } from "../screens/PlanHome";
import { PlanResultScreen } from "../screens/Result";
import { PlanBookingScreen } from "../screens/Booking";
import { PlanMembersScreen } from "../screens/Members";
import { PlanVoteScreen } from "../screens/Vote";
import { PlanPitchScreen } from "../screens/Pitch";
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
vi.mock("expo-contacts", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getContactsAsync: vi.fn(async () => ({ data: [] })), Fields: { PhoneNumbers: "phoneNumbers" } }));
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), getCurrentPositionAsync: vi.fn(), Accuracy: { Balanced: 3 } }));
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));
vi.setConfig({ testTimeout: 20_000 });

const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);
const has = (t: string) => screen.queryByTestId(t) !== null;

beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Counts every tap a person makes, so "at most 6 taps" is a measured number. */
function taps() {
  let n = 0;
  return {
    tap(el: Element) {
      n += 1;
      fireEvent.click(el);
    },
    get count() {
      return n;
    },
  };
}

describe("Simple mode is the first screen (plan/12 1.0)", () => {
  const NOW = new Date("2027-02-05T06:00:00Z");

  it("a Simple mode plan is shared in 4 steps and at most 6 taps", async () => {
    const h = await planHarness();
    env.params = { crewId: CREW_ID };
    render(h.wrap(<NewPlanScreen now={NOW} />));
    await waitFor(() => expect(id("pick-crew").textContent).toContain("Friday crew"));
    // The four steps are on screen from the first look.
    expect(["step-1", "step-2", "step-3", "step-4"].every(has)).toBe(true);
    expect(id("step-1").textContent).toBe("What and when");
    expect(id("step-2").textContent).toBe("Options");
    expect(id("step-3").textContent).toBe("Share");
    expect(id("step-4").textContent).toBe("Book");
    const t = taps();
    t.tap(id("occasion-drinks")); // 1: what
    t.tap(id("simple-next")); // 2: next
    await find("simple-step-2");
    await waitFor(() => expect(screen.getAllByRole("checkbox")).toHaveLength(3));
    t.tap(id("use-these")); // 3: use these 3
    await find("share-whatsapp");
    expect(id("step-3").getAttribute("aria-label")).toContain("now");
    t.tap(id("share-whatsapp")); // 4: share
    expect(t.count).toBeLessThanOrEqual(6);
    expect(t.count).toBe(4);
    const body = h.api.writes("/plans")[0]!.body as Record<string, unknown>;
    expect(body).toMatchObject({ preset: "simple", occasion: "drinks", crewId: CREW_ID, planDate: "2027-02-05" });
    expect((body.options as string[]).length).toBe(3);
    expect("deadline" in body).toBe(false);
    expect(id("share-message").textContent).toContain("Pick the one that works:");
  });

  async function toStep2(h: Awaited<ReturnType<typeof planHarness>>, t: ReturnType<typeof taps>) {
    render(h.wrap(<NewPlanScreen now={NOW} />));
    await find("simple-step-1");
    t.tap(id("simple-next"));
    await find("simple-step-2");
    await waitFor(() => expect(screen.getAllByRole("checkbox")).toHaveLength(3));
  }
  const pickable = async () => {
    await waitFor(() => expect((id("let-tilly-pick") as HTMLButtonElement).getAttribute("aria-disabled")).not.toBe("true"));
  };
  const checkboxes = () => screen.getAllByRole("checkbox");

  it("\"Let Tilly pick\" names one place, asks for a confirm, then makes a one-place RSVP plan within 6 taps", async () => {
    const h = await planHarness();
    const t = taps();
    await toStep2(h, t);
    await pickable();
    t.tap(id("let-tilly-pick"));
    await find("tilly-confirm");
    expect(h.api.writes("/plans")).toHaveLength(0);
    t.tap(id("tilly-confirm"));
    await find("share-whatsapp");
    t.tap(id("share-whatsapp"));
    expect(t.count).toBe(4);
    expect(t.count).toBeLessThanOrEqual(6);
    const body = h.api.writes("/plans")[0]!.body as Record<string, unknown>;
    expect(body).toMatchObject({ shape: "rsvp" });
    expect((body.options as string[]).length).toBe(1);
  });

  it("\"Let Tilly pick\" never picks an unticked place", async () => {
    const h = await planHarness();
    const t = taps();
    await toStep2(h, t);
    const [first, second, third] = checkboxes();
    const firstName = first!.getAttribute("aria-label")!;
    t.tap(first!);
    expect(first!.getAttribute("aria-checked")).toBe("false");
    await pickable();
    t.tap(id("let-tilly-pick"));
    await find("tilly-confirm");
    const picked = id("tilly-pick-name").textContent;
    expect(picked).not.toBe(firstName);
    expect([second, third].map((e) => e!.getAttribute("aria-label"))).toContain(picked);
    t.tap(id("tilly-confirm"));
    await find("share-whatsapp");
    const body = h.api.writes("/plans")[0]!.body as Record<string, unknown>;
    expect((body.options as string[]).length).toBe(1);
    expect(id("share-message").textContent).toContain(picked!);
    expect(id("share-message").textContent).not.toContain(firstName);
  });

  it("\"Let Tilly pick\" cannot be pressed with no place ticked", async () => {
    const h = await planHarness();
    const t = taps();
    await toStep2(h, t);
    checkboxes().forEach((el) => fireEvent.click(el));
    await waitFor(() => expect(checkboxes().every((e) => e.getAttribute("aria-checked") === "false")).toBe(true));
    await waitFor(() => expect(id("let-tilly-pick").getAttribute("aria-disabled")).toBe("true"));
    fireEvent.click(id("let-tilly-pick"));
    expect(has("tilly-confirm")).toBe(false);
    expect(h.api.writes("/plans")).toHaveLength(0);
  });

  it("no plan is made until the organiser confirms, and going back makes none", async () => {
    const h = await planHarness();
    const t = taps();
    await toStep2(h, t);
    await pickable();
    t.tap(id("let-tilly-pick"));
    await find("tilly-confirm");
    expect(h.api.writes("/plans")).toHaveLength(0);
    fireEvent.click(id("tilly-back"));
    await find("simple-step-2");
    expect(has("tilly-confirm")).toBe(false);
    expect(h.api.writes("/plans")).toHaveLength(0);
  });

  it("the Tilly plan's message names the place, says it asks who is in, and never mentions a vote; the words on screen are true", async () => {
    const h = await planHarness();
    const t = taps();
    await toStep2(h, t);
    expect(id("tilly-caption").textContent).not.toMatch(/first one|vote/i);
    expect(id("tilly-caption").textContent).toContain("confirm");
    await pickable();
    t.tap(id("let-tilly-pick"));
    await find("tilly-confirm");
    expect(id("tilly-confirm-hint").textContent).not.toMatch(/vote/i);
    const name = id("tilly-pick-name").textContent!;
    t.tap(id("tilly-confirm"));
    await find("share-whatsapp");
    const msg = id("share-message").textContent!;
    expect(msg).toContain(`At ${name}.`);
    expect(msg).toContain("Say if you're in.");
    expect(msg).toMatch(/https?:\/\//);
    expect(msg).not.toMatch(/vote/i);
    expect(id("simple-step-3").textContent).not.toMatch(/vote|tap the place/i);
    expect(id("share-hint").textContent).toBe("One message. Friends say if they're in.");
  });

  it("\"More options\" is one tap away and never the first screen", async () => {
    const h = await planHarness();
    render(h.wrap(<NewPlanScreen now={NOW} />));
    await find("simple-step-1");
    // First screen: Simple mode. The open vote's set-up is not on screen.
    expect(has("pitch-limit")).toBe(false);
    expect(has("new-plan-next")).toBe(false);
    expect(has("simple-next")).toBe(true);
    // One tap away, on step 1 and on step 2.
    const t = taps();
    t.tap(id("more-options"));
    expect(t.count).toBe(1);
    await find("pitch-limit");
    expect(has("simple-next")).toBe(false);
    cleanup();

    render(h.wrap(<NewPlanScreen now={NOW} />));
    fireEvent.click(await find("simple-next"));
    await find("simple-step-2");
    expect(has("more-options")).toBe(true);
  });

  it("More options starts the open vote (mode open), with In, Maybe, Pass", async () => {
    const h = await planHarness();
    render(h.wrap(<NewPlanScreen now={NOW} />));
    fireEvent.click(await find("more-options"));
    fireEvent.click(await find("new-plan-next"));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(h.api.writes("/plans")[0]!.body).toMatchObject({ mode: "open" });
  });
});

describe("the plan home on the real plan route", () => {
  async function simplePlan(h: Awaited<ReturnType<typeof planHarness>>, o: { options?: number } = {}) {
    const day = addDays(dayOf(new Date()), 7);
    const { plan } = await h.client.call("createPlan", {
      body: { preset: "simple", occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO], options: PLACES.slice(0, o.options ?? 2).map((p) => p.id) },
    });
    h.api.as(WANJIRU).join(plan.id);
    env.params = { planId: plan.id };
    return plan.id;
  }

  it("shows who's waiting on whom, the head count line and what happens if no one picks", async () => {
    const h = await planHarness();
    const planId = await simplePlan(h);
    h.api.plans.get(planId)!.members.find((m) => m.userId === OTIENO)!.state = "invited";
    render(h.wrap(<PlanScreen />));
    expect((await find("waiting-line")).textContent).toBe("Waiting on Otieno.");
    expect(id("head-count-line").textContent).toBe("Counting 2: 2 joined here, 0 added by Amani.".replace(", 0 added by Amani", "").replace("2 joined here", "all 2 joined here"));
    expect(id("no-vote-line").textContent).toMatch(/^If nobody picks by .+, .+ stands and Amani confirms it\.$/);
    // Simple mode leaves out the time question and private needs.
    expect(has("time-answer")).toBe(false);
    expect(has("needs")).toBe(false);
  });

  it("a friend's one tap is the pick, and says the say counted", async () => {
    const h = await planHarness();
    const planId = await simplePlan(h);
    render(h.wrap(<PlanScreen />));
    const opts = await find("simple-options");
    const pitchId = h.api.plans.get(planId)!.pitches[0]!.id;
    expect(opts.textContent).toContain(`I'm in, ${PLACES[0]!.name} works`);
    const t = taps();
    t.tap(id(`pick-${pitchId}`));
    expect(t.count).toBe(1);
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/pitches/${pitchId}/vote`)[0]!.body).toMatchObject({ value: "in" }));
    expect((await find("your-say")).textContent).toContain("Your pick is in.");
    expect(id(`pick-${pitchId}`).textContent).toBe(`You picked ${PLACES[0]!.name}`);
  });

  it("a pick made offline stays on screen and queued, and sends when the phone is back", async () => {
    const h = await planHarness();
    const planId = await simplePlan(h);
    const view = render(h.wrap(<PlanScreen />));
    const pitchId = h.api.plans.get(planId)!.pitches[0]!.id;
    await find("simple-options");
    h.api.setOffline(true);
    env.net = { isConnected: false, isInternetReachable: false };
    view.rerender(h.wrap(<PlanScreen />));
    fireEvent.click(id(`pick-${pitchId}`));
    expect((await find("queued-notice")).textContent).toContain("saved and will send when you're back online");
    expect(id(`pick-${pitchId}`).textContent).toContain("You picked");
    h.api.setOffline(false);
    env.net = { isConnected: true, isInternetReachable: true };
    view.rerender(h.wrap(<PlanScreen />));
    await waitFor(() => expect(h.api.plans.get(planId)!.votes.get(ME)!.get(pitchId)).toBe("in"));
  });

  it("\"Just pick\" asks first when it goes against the vote, then locks on that place", async () => {
    const h = await planHarness();
    const planId = await simplePlan(h);
    const [a, b] = h.api.plans.get(planId)!.pitches;
    h.api.as(WANJIRU).vote(planId, a!.id, "in");
    h.api.as(OTIENO).join(planId);
    h.api.as(OTIENO).vote(planId, a!.id, "in");
    render(h.wrap(<PlanScreen />));
    await find("simple-options");
    fireEvent.click(await find(`just-pick-${b!.id}`));
    await waitFor(() => expect(id("just-pick-sheet").textContent).toMatch(/The group is leaning to .+ \(\d In\)\. Pick .+ anyway\?/));
    fireEvent.click(id("just-pick-confirm"));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}`).some((c) => c.method === "PATCH")).toBe(true));
    expect(h.api.writes(`/plans/${planId}`).find((c) => c.method === "PATCH")!.body).toEqual({ lock: { pitchId: b!.id, how: "pick" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/plan/${planId}/result?deciding=1`));
  });

  it("\"More options\" opens the vote in one tap and one confirm", async () => {
    const h = await planHarness();
    const planId = await simplePlan(h);
    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("open-vote"));
    fireEvent.click(await find("open-vote-yes"));
    await waitFor(() => expect(h.api.plans.get(planId)!.loop!.mode).toBe("open"));
    await waitFor(() => expect(has("simple-options")).toBe(false));
  });

  it("\"what changed\" says so when the plan changes under you", async () => {
    const h = await planHarness();
    const planId = await simplePlan(h);
    const view = render(h.wrap(<PlanScreen />));
    await find("simple-options");
    // Offline, the phone queues a pick. Meanwhile a friend adds a place.
    h.api.setOffline(true);
    env.net = { isConnected: false, isInternetReachable: false };
    view.rerender(h.wrap(<PlanScreen />));
    fireEvent.click(id(`pick-${h.api.plans.get(planId)!.pitches[0]!.id}`));
    await find("queued-notice");
    h.api.as(OTIENO).join(planId);
    h.api.as(OTIENO).pitch(planId, PLACES[2]!.id);
    // Back online: the queued pick sends, the plan reloads, and the card says what changed.
    h.api.setOffline(false);
    env.net = { isConnected: true, isInternetReachable: true };
    view.rerender(h.wrap(<PlanScreen />));
    await waitFor(() => expect(screen.queryByText(`What changed: A new place was added: ${PLACES[2]!.name}. Votes so far stay.`)).not.toBeNull());
  });
});

describe("the open vote, re-skinned (screens 27 and 28)", () => {
  it("says your vote counted after an In, on the real vote route", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 7);
    const { plan } = await h.client.call("createPlan", { body: { mode: "open", occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
    const p = h.api.as(WANJIRU).pitch(plan.id, PLACES[0]!.id);
    env.params = { planId: plan.id };
    render(h.wrap(<PlanVoteScreen />));
    await find(`vote-card-${p}`);
    fireEvent.click(screen.getAllByRole("radio", { name: "In" })[0]!);
    expect((await find("your-say")).textContent).toContain("Your vote is in.");
    await waitFor(() => expect(h.api.writes(`/plans/${plan.id}/pitches/${p}/vote`)[0]!.body).toEqual({ value: "in", via: "list" }));
  });
});

describe("row 27: the list is full", () => {
  it("a new place replaces an older one and says so", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 7);
    const { plan } = await h.client.call("createPlan", { body: { mode: "open", occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) } } });
    await h.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: PLACES[0]!.id, source: "search" } });
    h.api.setListFull(true);
    env.params = { planId: plan.id };
    render(h.wrap(<PlanPitchScreen />));
    fireEvent.change(await find("pitch-search"), { target: { value: PLACES[2]!.name.slice(0, 5) } });
    fireEvent.click(await screen.findByRole("button", { name: `Pitch ${PLACES[2]!.name}` }));
    expect(await screen.findByText("The list is full, so your place replaced an older one. Your earlier votes stay.")).toBeTruthy();
  });
});

describe("hold sheet, booking words and the night (with the clock set)", () => {
  // Thursday 10 Dec 2026, 11:00 Nairobi: the cutoff is 13:00, so the hold's K7 is 13:20, inside 09:00 to 21:00.
  const THU = new Date("2026-12-10T08:00:00Z");

  async function holdPlan() {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(THU);
    const desk = localDesk();
    const h = await planHarness({ desk });
    const { plan } = await h.client.call("createPlan", {
      body: { preset: "simple", occasion: "dinner", crewId: CREW_ID, planDate: "2026-12-11", proposedWindow: { start: "2026-12-11T19:30:00+03:00", end: "2026-12-11T22:00:00+03:00" }, memberIds: [WANJIRU, OTIENO], options: PLACES.slice(0, 2).map((p) => p.id) },
    });
    h.api.as(WANJIRU).join(plan.id);
    h.api.as(OTIENO).join(plan.id);
    env.params = { planId: plan.id };
    return { h, desk, planId: plan.id };
  }

  it("the hold sheet shows K7 and the later messages word for word, and one tap asks the desk", async () => {
    const { h, desk, planId } = await holdPlan();
    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("hold-open"));
    const venue = PLACES[0]!.name;
    const ref = holdRef(planId);
    expect(id("hold-k7").textContent).toBe("Confirm by 1:20pm");
    expect(id("hold-venue").textContent).toBe(venue);
    expect(id("hold-when").textContent).toBe("3 people · 7:30pm");
    expect(id("hold-msg-hold").textContent).toBe(`Hello, this is Plansy's booking assistant (an AI), booking for our customer Amani. Could you hold a table for 3 on Fri 11 Dec at 7:30pm? We will confirm by 1:20pm. Ref ${ref}. Reply YES, NO or another time.`);
    expect(id("hold-msg-confirm").textContent).toBe(`Confirming Amani's table for 3 on Fri 11 Dec at 7:30pm, ref ${ref}. Thank you.`);
    expect(id("hold-msg-release").textContent).toBe(`We no longer need the table held for Amani on Fri 11 Dec at 7:30pm, ref ${ref}. Thank you for holding it.`);
    expect(id("hold-msg-extend").textContent).toBe(`Hello from Plansy's booking assistant (an AI). May we confirm by 1:50pm instead of 1:20pm? Ref ${ref}. Reply YES or NO.`);
    expect(id("hold-sheet").textContent).toContain("Nothing is sent without you.");
    fireEvent.click(id("hold-ask"));
    await waitFor(() => expect(desk.holds).toHaveLength(1));
    expect(desk.holds[0]!.ask).toMatchObject({ venue, partySize: 3 });
    // The booking now reads in plain words.
    await waitFor(() => expect(screen.queryByText(/Waiting for the venue/)).not.toBeNull());
  });

  it("no hold is offered when the desk is closed for the table time, and the screen says why", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(THU);
    const h = await planHarness({ desk: localDesk() });
    const { plan } = await h.client.call("createPlan", {
      body: { preset: "simple", occasion: "dinner", planDate: "2026-12-14", proposedWindow: { start: "2026-12-14T19:30:00+03:00", end: "2026-12-14T22:00:00+03:00" }, options: PLACES.slice(0, 2).map((p) => p.id) },
    });
    env.params = { planId: plan.id };
    render(h.wrap(<PlanScreen />));
    expect((await find("hold-why")).textContent).toContain("The booking desk is closed for this table time");
    expect(has("hold-open")).toBe(false);
  });

  it("a held table can be stopped from the plan home, and the card says it was released", async () => {
    const { h, desk, planId } = await holdPlan();
    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("hold-open"));
    fireEvent.click(id("hold-ask"));
    await waitFor(() => expect(desk.holds).toHaveLength(1));
    desk.set(planId, { state: "held", intent: "hold" });
    fireEvent.click(await find("card-held-stop_hold"));
    expect((await find("card-released")).textContent).toContain("Table released");
  });

  it("too few people at the cutoff: go anyway, move or call off, and calling off asks first", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(THU);
    const h = await planHarness();
    const { plan } = await h.client.call("createPlan", {
      body: { preset: "simple", occasion: "dinner", planDate: "2026-12-11", proposedWindow: { start: "2026-12-11T19:30:00+03:00", end: "2026-12-11T22:00:00+03:00" }, options: PLACES.slice(0, 2).map((p) => p.id) },
    });
    env.params = { planId: plan.id };
    // The cutoff (13:00) has passed, with only the organiser in.
    vi.setSystemTime(new Date("2026-12-10T10:30:00Z"));
    render(h.wrap(<PlanScreen />));
    expect((await find("card-too_few")).textContent).toContain("Only 1 in. Go anyway, move it, or call it off?");
    expect(has("card-too_few-go_anyway")).toBe(true);
    // Calling off asks first; nothing is cancelled by the first tap.
    fireEvent.click(id("card-too_few-cancel"));
    expect(h.api.writes(`/plans/${plan.id}/cancel`)).toHaveLength(0);
    fireEvent.click(await find("call-off-yes"));
    await waitFor(() => expect(h.api.writes(`/plans/${plan.id}/cancel`)).toHaveLength(1));
    expect((await find("card-cancelled")).textContent).toContain("Called off");
  });

  it("the booking screen reads held, lost and confirmed in plain words", async () => {
    const { h, desk, planId } = await holdPlan();
    h.api.lock(planId);
    render(h.wrap(<PlanBookingScreen />));
    const venue = PLACES[0]!.name;
    await act(async () => desk.set(planId, { state: "held", intent: "hold", venue, slot: Date.parse("2026-12-11T19:30:00+03:00"), partySize: 3 }));
    expect((await find("desk-status")).textContent).toBe("Held until 1:20pm");
    expect(id("plan-booking").textContent).toContain("is holding a table at 7:30pm. It is not booked yet. You haven't been charged.");
    await act(async () => desk.set(planId, { state: "cancelled_by_venue" }));
    await waitFor(() => expect(id("desk-status").textContent).toBe("Table lost"));
    expect(has("card-table_lost")).toBe(true);
    await act(async () => desk.set(planId, { state: "confirmed", label: "Confirmed by you" }));
    await waitFor(() => expect(id("desk-status").textContent).toBe("Confirmed"));
    expect(id("plan-booking").textContent).toContain("Confirmed by you at 7:30pm. You haven't been charged.");
  });

  it("Table lost on the plan home offers the next place, a call and walk-in places together", async () => {
    const { h, desk, planId } = await holdPlan();
    h.api.lock(planId);
    desk.set(planId, { state: "cancelled_by_venue", venue: PLACES[0]!.name, slot: Date.parse("2026-12-11T19:30:00+03:00") });
    render(h.wrap(<PlanScreen />));
    expect((await find("card-table_lost")).textContent).toContain("Table lost");
    expect(has("card-table_lost-next_place")).toBe(true);
    expect(has("card-table_lost-call_script")).toBe(true);
    expect(has("card-table_lost-walk_ins")).toBe(true);
    expect(id("waiting-line").textContent).toBe("Everyone is waiting on you to book.");
    fireEvent.click(id("card-table_lost-next_place"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/plan/${planId}/result`));
  });

  it("the result says why this won and the booking in plain words", async () => {
    const { h, desk, planId } = await holdPlan();
    const [a] = h.api.plans.get(planId)!.pitches;
    await h.client.call("updatePlan", { params: { planId }, body: { lock: { pitchId: a!.id, how: "pick" } } });
    desk.set(planId, { state: "held", intent: "hold", venue: PLACES[0]!.name });
    render(h.wrap(<PlanResultScreen />));
    expect((await find("why-line")).textContent).toBe("Amani picked this.");
    await waitFor(() => expect(screen.queryByText(/Held until/)).not.toBeNull());
  });

  it("\"Did you go?\" after the night: a yes is counted, a no never counts against you", async () => {
    const { h, desk, planId } = await holdPlan();
    h.api.lock(planId);
    vi.setSystemTime(new Date("2026-12-12T02:00:00Z")); // 05:00 Nairobi next morning, 4 hours past the table
    render(h.wrap(<PlanScreen />));
    expect((await find("card-did_you_go")).textContent).toContain("Did you go?");
    fireEvent.click(id("card-did_you_go-went"));
    await waitFor(() => expect(desk.checkIns).toEqual([planId]));
    await waitFor(() => expect(has("card-did_you_go")).toBe(false));
  });

  it("after the night: the Take nudge and Same again", async () => {
    const { h, planId } = await holdPlan();
    h.api.lock(planId);
    h.api.plans.get(planId)!.status = "happened";
    render(h.wrap(<PlanScreen />));
    expect((await find("card-take_nudge")).textContent).toContain("Leave a Take for your friends.");
    fireEvent.click(id("card-take_nudge-leave_take"));
    expect(router.push).toHaveBeenCalledWith(`/plan/${planId}/take`);
    fireEvent.click(id("card-same_again-same_again"));
    expect(router.push).toHaveBeenCalledWith(`/crew/${CREW_ID}/new-plan?again=${planId}`);
  });

  it("Same again opens Simple mode a week on, with the last plan's occasion and time", async () => {
    const { h, planId } = await holdPlan();
    env.params = { crewId: CREW_ID, again: planId };
    render(h.wrap(<NewPlanScreen />));
    await waitFor(() => expect(id("when-text").textContent).toBe("7:30 – 10pm"));
    expect(id("occasion-dinner").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(id("simple-next"));
    await waitFor(() => expect(screen.getAllByRole("checkbox")).toHaveLength(3));
    fireEvent.click(id("use-these"));
    await find("share-whatsapp");
    expect(h.api.writes("/plans").at(-1)!.body).toMatchObject({ planDate: "2026-12-18", crewId: CREW_ID });
  });
});

describe("Members on a locked plan (plg47 fix3)", () => {
  async function planOf(h: Awaited<ReturnType<typeof planHarness>>, shape: "rsvp" | "simple") {
    const day = addDays(dayOf(new Date()), 7);
    const { plan } = await h.client.call("createPlan", {
      body: shape === "rsvp"
        ? { shape: "rsvp", occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, options: [PLACES[0]!.id] }
        : { preset: "simple", occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, options: PLACES.slice(0, 2).map((p) => p.id) },
    });
    env.params = { planId: plan.id };
    return plan.id;
  }

  it("a locked Let Tilly pick plan still shows the link, code, share and add rows, with the one-place message", async () => {
    const h = await planHarness();
    const planId = await planOf(h, "rsvp");
    expect(h.api.plans.get(planId)!.status).toBe("locked");
    render(h.wrap(<PlanMembersScreen />));
    const msg = (await find("invite-text")).textContent!;
    expect(has("share-whatsapp")).toBe(true);
    expect(has("keycode")).toBe(true);
    expect(has("add-people")).toBe(true);
    expect(has("add-contacts")).toBe(true);
    expect(msg).toContain(`At ${PLACES[0]!.name}.`);
    expect(msg).toContain("Say if you're in.");
    expect(msg).toMatch(/https?:\/\//);
    expect(msg).toContain("KPTRWZ");
    expect(msg).not.toMatch(/vote/i);
  });

  it("a locked plan that is not Let Tilly pick shows no share block or add rows", async () => {
    const h = await planHarness();
    const planId = await planOf(h, "simple");
    h.api.plans.get(planId)!.status = "locked";
    render(h.wrap(<PlanMembersScreen />));
    await find("plan-members");
    expect(has("invite-text")).toBe(false);
    expect(has("share-whatsapp")).toBe(false);
    expect(has("add-people")).toBe(false);
  });

  it("an open plan still shares the invite message from Members", async () => {
    const h = await planHarness();
    await planOf(h, "simple");
    render(h.wrap(<PlanMembersScreen />));
    const msg = (await find("invite-text")).textContent!;
    expect(has("add-people")).toBe(true);
    expect(msg).not.toContain("Say if you're in.");
  });
});
