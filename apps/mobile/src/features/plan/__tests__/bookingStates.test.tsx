/**
 * Every state a booking can have on the server, and what the phone says and offers for it (pxtrue1).
 * Runs inside the app's own booking provider with Tilly's live port switched on, as no build does today,
 * on a made-up server. The words "sent", "booked" and "cancelled" show only when they are so.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BookingState, type TillyBookingT } from "@tonightly/contracts";
import { PlanDirectionsScreen } from "@/src/features/night";
import { ShellProvider } from "@/src/shell/Shell";
import { localBookings } from "../data/booking";
import { LiveBookingPort } from "../data/bookingPort";
import { forgetPlanMemory } from "../data/usePlan";
import { addDays, dayOf, isoAt } from "../logic/time";
import { PlanBookingScreen } from "../screens/Booking";
import { PlanScreen } from "../screens/PlanHome";
import { PlanResultScreen } from "../screens/Result";
import { OTIENO, PLACES, WANJIRU, type BookingRow } from "./fakePlanApi";
import { planHarness } from "./harness";

const env = vi.hoisted(() => ({ params: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r, useRouter: () => r, useLocalSearchParams: () => env.params, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]),
    usePathname: () => "/", Stack: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));

vi.setConfig({ testTimeout: 20_000 });
type State = TillyBookingT["state"];
type Status = TillyBookingT["status"];
const [FIRST, SECOND] = [PLACES[0]!, PLACES[2]!];
const V = FIRST.name;
const page = () => screen.getByTestId("plan-booking").textContent!;
const has = (t: string) => screen.queryByTestId(t) !== null;

/** The states the server lets the organiser take back (services/agents WITHDRAWABLE, without the ended one). */
const OPEN: State[] = ["approved", "sending", "sent", "delivered", "read", "waiting", "followed_up", "clarifying", "needs_info", "counter_offered", "deposit_info", "human_review", "no_reply"];
const ASKED: State[] = ["sent", "delivered", "read", "waiting", "followed_up", "clarifying", "needs_info", "counter_offered", "deposit_info", "human_review", "confirmed", "declined", "no_reply", "completed"];

/** A decided plan of three with one request of Tilly's in this state. */
async function tilly(state: State, o: { live?: boolean; friend?: boolean; status?: Partial<Status>; handoff?: TillyBookingT["handoff"]; plan?: string } = {}) {
  const h = await planHarness({ bookings: localBookings({ optedIn: () => false, testMode: false }) });
  const day = addDays(dayOf(new Date()), 7);
  const { plan } = await h.client.call("createPlan", { body: { mode: "open", occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 1170), end: isoAt(day, 1320) }, memberIds: [WANJIRU, OTIENO] } });
  const planId = plan.id;
  h.api.as(WANJIRU).join(planId);
  h.api.as(OTIENO).join(planId);
  const a = h.api.as(WANJIRU).pitch(planId, FIRST.id);
  const b = h.api.as(OTIENO).pitch(planId, SECOND.id);
  h.api.as(WANJIRU).vote(planId, a, "in");
  h.api.as(OTIENO).vote(planId, a, "in");
  h.api.as(OTIENO).vote(planId, b, "maybe");
  h.api.lock(planId);
  env.params = { planId };
  const slot = isoAt(day, 1170);
  const row: BookingRow = h.api.booked(planId, { placeId: FIRST.id, slot, route: "agent", state, label: "Not confirmed yet", confirmedSlot: ["confirmed", "completed"].includes(state) ? slot : null });
  h.api.plans.get(planId)!.status = (o.plan ?? (["confirmed", "completed"].includes(state) ? "booked" : OPEN.includes(state) && state !== "no_reply" ? "booking" : "locked")) as "locked";
  if (o.friend) h.api.asFriendOf(planId, WANJIRU);
  const calls: string[] = [];
  const answer = (): TillyBookingT => {
    const now = row.state as State;
    const actions: Status["actions"] = o.friend ? [] : now === "confirmed" ? ["cancel"] : OPEN.includes(now) || (o.handoff?.withDesk && now === "send_failed") ? ["withdraw"] : [];
    return {
      id: row.id, planId, placeId: FIRST.id, placeName: V, demo: true, state: now, code: row.code, slot, partySize: 3, updatedAt: row.createdAt,
      status: {
        tone: "waiting", headline: "", detail: "", counter: null, confirmed: null, deposit: null, final: false, actions,
        steps: [{ id: "asked", label: "", done: ASKED.includes(now) }, { id: "seen", label: "", done: ASKED.includes(now) && !["sent", "delivered", "followed_up"].includes(now) }],
        ...o.status,
      },
      approvalDetails: null, handoff: o.handoff ?? null,
    };
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = String(url);
    if (path.endsWith("/tilly/booking/places")) return json({ places: [] });
    if (!path.includes("/tilly-booking")) return h.api.fetch(url, init);
    if (init?.method === "GET") return json({ booking: answer() });
    calls.push(path.split("/").at(-1)!);
    if (!answer().status.actions.includes("withdraw")) return json({ error: { code: "conflict", message: "That can't be done now." } }, 409);
    row.state = "withdrawn";
    h.api.plans.get(planId)!.status = "locked";
    return json({ booking: answer() });
  });
  /** Opens a screen as a freshly started app does: nothing kept in memory. */
  const open = (ui: ReactNode) => {
    cleanup();
    forgetPlanMemory();
    return render(h.wrap(<ShellProvider deps={h.deps}><LiveBookingPort on={o.live ?? true}>{ui}</LiveBookingPort></ShellProvider>));
  };
  return { h, planId, day, row, calls, open };
}
const settled = () => waitFor(() => expect(has("booking-skeleton")).toBe(false));
async function shows(state: State, o: Parameters<typeof tilly>[1] = {}) {
  const t = await tilly(state, o);
  t.open(<PlanBookingScreen />);
  await screen.findAllByText(new RegExp(V.replace(/[^\w ]/g, ".")));
  await settled();
  return t;
}

beforeEach(() => void vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a request that was drafted and never went out", () => {
  it.each([["the live port on", true], ["the live port off", false]])("is no booking, with %s: the form is there, nothing says it went", async (_n, live) => {
    const { open } = await shows("draft", { live });
    await waitFor(() => expect(has("message-venue")).toBe(true));
    expect(page()).not.toMatch(/Request sent|Seen by|Waiting for their reply/);
    expect(has("cancel-request")).toBe(false);
    open(<PlanResultScreen />);
    await screen.findByTestId("book-self");
    expect(screen.queryByText("Booking in progress.")).toBeNull();
    expect(has("see-booking")).toBe(false);
    open(<PlanDirectionsScreen />);
    expect((await screen.findByTestId("not-booked")).textContent).not.toContain("request sent");
  });

  it("a friend is told the organiser books, not that a request went", async () => {
    await shows("draft", { friend: true });
    expect(page()).toContain("The organiser books the table.");
    expect(page()).not.toContain("Request sent");
  });

  it("on a plan that is over, nothing is offered", async () => {
    (await tilly("draft", { plan: "expired" })).open(<PlanBookingScreen />);
    await screen.findByTestId("booking-over");
    expect(has("message-venue") || has("send-request")).toBe(false);
  });

  it("one that waits for the organiser's OK still shows", async () => {
    const t = await tilly("draft");
    Object.assign(t.row, { route: "message", approvalNeeded: { reasons: ["party_size"] } });
    t.open(<PlanBookingScreen />);
    await screen.findByTestId("approve-booking");
  });
});

describe("a request on its way", () => {
  it.each([["approved", "The request hasn't gone out yet"], ["sending", `Sending the request to ${V}`]] as const)("%s is not called sent, and can be cancelled", async (state, line) => {
    const { calls } = await shows(state);
    expect(page()).toContain(line);
    expect(page()).not.toContain("Request sent");
    fireEvent.click(screen.getByTestId("cancel-request"));
    expect((await screen.findByTestId("replan")).textContent).toContain("The request was cancelled.");
    expect(calls).toEqual(["withdraw"]);
  });
});

describe("a request the venue has", () => {
  it.each([
    ["sent", "Waiting for their reply"], ["delivered", "Waiting for their reply"], ["read", "I send one reminder, then ask you"], ["waiting", "Waiting for their reply"],
    ["followed_up", "I sent one reminder."], ["clarifying", "Checking their answer"], ["needs_info", "They asked something only you can answer"],
    ["deposit_info", "They asked for a deposit of KES 2,000"], ["counter_offered", "Their other time was taken"], ["human_review", "Our desk has it"],
  ] as const)("%s says so, and Cancel request works", async (state, line) => {
    const { calls } = await shows(state, { status: state === "deposit_info" ? { deposit: { amountMinor: 200_000, currency: "KES" } } : {} });
    expect(page()).toContain("Request sent on WhatsApp");
    expect(page()).toContain(line);
    expect(page()).not.toContain("cancelled");
    fireEvent.click(screen.getByTestId("cancel-request"));
    await screen.findByTestId("replan");
    expect(calls).toEqual(["withdraw"]);
  });

  it("another time with fewer seats says how many", async () => {
    const day = addDays(dayOf(new Date()), 7);
    await shows("counter_offered", { status: { counter: { slot: isoAt(day, 1260), partySize: 2, expiresAt: isoAt(day, 0) } } });
    expect(page()).toContain("They can do 9:00pm for 2. Take it?");
    expect(has("take-counter") && has("refuse-counter")).toBe(true);
  });

  it("a friend sees the same state with no buttons", async () => {
    await shows("needs_info", { friend: true });
    expect(page()).toContain("They asked the organiser something");
    expect(has("cancel-request") || has("cant-cancel")).toBe(false);
  });

  it("a failed request that the desk took is not called sent", async () => {
    await shows("send_failed", { handoff: { withDesk: true, line: "Our desk is handling this booking.", nameChange: null } });
    expect(page()).toContain("Our desk has it");
    expect(page()).not.toContain("Request sent");
    expect(has("cancel-request")).toBe(true);
  });

  it("after the plan moved, the server's note leads and no reply is promised", async () => {
    await shows("waiting", { handoff: { withDesk: false, line: "We asked them, but your plan changed.", nameChange: null } });
    expect(page()).toContain("We asked them, but your plan changed.");
    expect(page()).not.toContain("Waiting for their reply");
  });

  it("held can't be taken back here: no button, and who to call", async () => {
    await shows("held");
    expect(page()).toContain("They're holding the table");
    expect(has("cancel-request")).toBe(false);
    expect(has("cant-cancel")).toBe(true);
  });

  it("with the live port off a request can't be cancelled here: no button that fails", async () => {
    await shows("counter_offered", { live: false });
    expect(page()).toContain("They offered another time");
    expect(page()).not.toContain("was cancelled");
    expect(has("cancel-request")).toBe(false);
    expect(has("cant-cancel")).toBe(true);
  });
});

describe("a table", () => {
  it("confirmed: booked, and it can be cancelled", async () => {
    await shows("confirmed", { status: { deposit: { amountMinor: 200_000, currency: "KES" } } });
    await screen.findByTestId("booked");
    expect(page()).toContain("They asked for a deposit of KES 2,000. Pay them yourself.");
    expect(has("cancel-booking")).toBe(true);
  });

  it.each([["Tilly's", "agent"], ["the organiser's own", "message"]] as const)("completed, %s: no Cancel, which the server refuses", async (_n, route) => {
    const t = await tilly("completed", { plan: "happened" });
    t.row.route = route;
    t.open(<PlanBookingScreen />);
    await screen.findByTestId("booked");
    expect(has("cancel-booking")).toBe(false);
  });
});

describe("a request or table that ended", () => {
  it.each([
    ["declined", `${V} can't take you at 7:30pm.`, "The venue couldn't take it. Let's re-plan."],
    ["send_failed", `Your request didn't reach ${V}.`, "There's no table yet. Let's re-plan."],
    ["expired", `Time ran out. There's no table at ${V}.`, "There's no table yet. Let's re-plan."],
    ["venue_opted_out", `${V} takes no messages from Plansy.`, "The venue couldn't take it. Let's re-plan."],
    ["cancelled_by_venue", `${V} cancelled the table.`, "The venue couldn't take it. Let's re-plan."],
    ["released", `The table at ${V} was let go.`, "There's no table yet. Let's re-plan."],
    ["no_show", `${V} says nobody came.`, null],
  ] as const)("%s says what happened", async (state, line, result) => {
    const { open } = await shows(state);
    expect((await screen.findByTestId("replan")).textContent).toContain(line);
    expect(has("cancel-request")).toBe(false);
    expect(has("quick-revote")).toBe(state !== "no_show");
    open(<PlanResultScreen />);
    await screen.findByTestId("see-booking");
    if (result) expect(await screen.findByText(result)).toBeTruthy();
    else expect(screen.queryByText(/re-plan/)).toBeNull();
  });

  it("no answer yet is still open: cancel it first, then another place can be asked", async () => {
    await shows("no_reply");
    expect(page()).toContain(`${V} gave no yes in time.`);
    expect(has("book-runner-up")).toBe(false);
    fireEvent.click(screen.getByTestId("cancel-request"));
    await screen.findByText(/The request was cancelled/);
    await screen.findByTestId("book-runner-up");
    expect(has("still-open")).toBe(false);
  });

  it("a cancelled table says whether the venue knows", async () => {
    await shows("cancelled_by_user", { status: { detail: "The venue has not been told yet. Call them." } });
    expect(page()).toContain("The venue has not been told yet. Call them.");
  });

  it("on a plan that is over, no button is left that the server refuses", async () => {
    await shows("declined", { plan: "cancelled" });
    await screen.findByTestId("replan");
    expect(has("quick-revote") || has("book-runner-up") || has("try-again")).toBe(false);
  });
});

/** What the night's card says for each state while there is no table: for the organiser, and for a friend where that differs. */
const REQUEST_SENT = "Booking request sent. Waiting for the venue.";
const NONE = "No booking saved on this phone.";
const NIGHT: Record<State, string | [string, string]> = {
  draft: NONE,
  approved: "The booking request hasn't gone out yet. Nothing is booked.",
  sending: "Sending the booking request. Nothing is booked yet.",
  sent: REQUEST_SENT, delivered: REQUEST_SENT, read: REQUEST_SENT, waiting: REQUEST_SENT, followed_up: REQUEST_SENT,
  clarifying: "The venue's answer wasn't clear, so we asked again. It isn't booked yet.",
  needs_info: ["The venue asked something only you can answer. It isn't booked yet.", "The venue asked the organiser something. It isn't booked yet."],
  counter_offered: "The venue offered another time. It isn't booked yet.",
  deposit_info: "The venue asked for a deposit. It isn't booked yet.",
  human_review: "Our desk is checking the venue's answer. It isn't booked yet.",
  held: "The venue is holding the table. It isn't booked yet.",
  handed_off: "Not booked yet.",
  no_reply: "The venue gave no yes in time. There's no table yet.",
  confirmed: "table", completed: "table",
  declined: NONE, expired: NONE, send_failed: NONE, withdrawn: NONE, cancelled_by_user: NONE, cancelled_by_venue: NONE, venue_opted_out: NONE, no_show: NONE, released: NONE,
};
const offer = (h: number, partySize = 2) => {
  const day = addDays(dayOf(new Date()), 7);
  return { slot: isoAt(day, h * 60), partySize, expiresAt: isoAt(day, 0) };
};

describe("the night's card says what the exact state says", () => {
  it.each(BookingState.options.flatMap((s) => [true, false].flatMap((live) => [false, true].map((friend) => [s, live, friend] as const))))("%s, switch on: %s, friend: %s", async (state, live, friend) => {
    const t = await tilly(state, { live, friend, status: state === "counter_offered" ? { counter: offer(21) } : {} });
    t.open(<PlanDirectionsScreen />);
    const want = NIGHT[state];
    if (want === "table") return void (await screen.findByTestId("booking-block"));
    expect((await screen.findByTestId("not-booked")).textContent).toContain(typeof want === "string" ? want : want[friend ? 1 : 0]);
    expect(has("booking-block")).toBe(false);
    if (want !== NONE) expect(screen.getByTestId("go-booking").textContent).toBe("See the booking");
  });

  it("their other time that was taken, the desk, and a plan that moved have their own words", async () => {
    const t = await tilly("counter_offered");
    t.open(<PlanDirectionsScreen />);
    await screen.findByText("Their other time was taken. Waiting for the venue to get the yes. It isn't booked yet.");
    (await tilly("send_failed", { handoff: { withDesk: true, line: "Our desk has it.", nameChange: null } })).open(<PlanDirectionsScreen />);
    await screen.findByText("Our desk has the booking request. It isn't booked yet.");
    (await tilly("waiting", { handoff: { withDesk: false, line: "Your plan changed.", nameChange: null } })).open(<PlanDirectionsScreen />);
    await screen.findByText("Nothing is booked. An earlier request is still open.");
  });
});

describe("no state of the contract is called more than it is", () => {
  const WENT_OUT: State[] = ["sent", "delivered", "read", "waiting", "followed_up", "clarifying", "needs_info", "counter_offered", "deposit_info", "human_review", "held"];
  it.each(BookingState.options.flatMap((s) => [[s, false], [s, true]] as const))("%s, friend: %s", async (state, friend) => {
    await shows(state, { friend });
    const text = page();
    expect(/Request sent/.test(text)).toBe(WENT_OUT.includes(state));
    expect(has("booked")).toBe(state === "confirmed" || state === "completed");
    expect(/was cancelled/.test(text)).toBe(state === "withdrawn" || state === "cancelled_by_user");
    expect(/Our desk has it/.test(text)).toBe(state === "human_review");
    if (friend) expect(text).not.toMatch(/Your request|only you can/);
  });

  it("handed off: nobody here knows the answer, and nothing says we asked", async () => {
    await shows("handed_off");
    expect(page()).toContain("It isn't booked yet");
    expect(page()).toContain("Plansy doesn't know if they said yes.");
    expect(page()).not.toMatch(/Seen by|Waiting for their reply/);
  });
});

describe("a tap stands only for what was read", () => {
  it.each([["another time", offer(22)], ["other seats", offer(21, 3)]])("%s offered since: nothing is sent, a line says why, and the new offer shows", async (_n, next) => {
    const o: Parameters<typeof tilly>[1] = { status: { counter: offer(21) } };
    const { calls } = await shows("counter_offered", o);
    expect(screen.getByTestId("take-counter").textContent).toBe("Take 9:00pm for 2");
    o.status = { counter: next };
    fireEvent.click(screen.getByTestId("take-counter"));
    await screen.findByText(/Their offer isn't the one you tapped any more\. Nothing was sent\./);
    expect(calls).toEqual([]);
    await waitFor(() => expect(screen.getByTestId("take-counter").textContent).toBe(next.partySize === 2 ? "Take 10:00pm for 2" : "Take 9:00pm"));
    o.status = { counter: offer(23) };
    fireEvent.click(screen.getByTestId("refuse-counter"));
    await waitFor(() => expect(screen.getByTestId("take-counter").textContent).toBe("Take 11:00pm for 2"));
    expect(calls).toEqual([]);
  });

  it("an offer after midnight names its day", async () => {
    await shows("counter_offered", { status: { counter: offer(24.5) } });
    expect(screen.getByTestId("take-counter").textContent).toMatch(/^Take \w+ \d.*, 12:30am for 2$/);
  });

  it("Cancel request on a table that was confirmed meanwhile cancels nothing, and the table shows", async () => {
    const { row, calls } = await shows("waiting");
    row.state = "confirmed";
    fireEvent.click(screen.getByTestId("cancel-request"));
    await screen.findByText(/This table is booked now\. Nothing was cancelled\./);
    await screen.findByTestId("booked");
    expect(calls).toEqual([]);
  });

  it.each(["answer-yes", "answer-no", "approve-booking"])("%s on another table than the one shown is not saved", async (button) => {
    const t = await tilly("handed_off", { live: false });
    Object.assign(t.row, button === "approve-booking" ? { route: "message", state: "draft", approvalNeeded: { reasons: ["party_size"] } } : { route: "message" });
    t.open(<PlanBookingScreen />);
    await screen.findByTestId(button);
    t.row.slot = isoAt(t.day, 1260);
    fireEvent.click(screen.getByTestId(button));
    await screen.findByText(/This booking changed while you were reading\. Nothing was sent\./);
    expect(page()).toContain("9:00pm");
    expect(t.h.api.calls.filter((c) => /\/(answer|approve)$/.test(c.path))).toEqual([]);
  });

  it("a re-vote is not opened over a table that came in meanwhile", async () => {
    const { h, row, planId } = await shows("declined");
    row.state = "confirmed";
    fireEvent.click(screen.getByTestId("quick-revote"));
    await screen.findByText(/This booking changed while you were reading/);
    expect(h.api.plans.get(planId)!.status).toBe("locked");
  });

  it("the form for another try goes when a yes comes in", async () => {
    const t = await shows("declined");
    fireEvent.click(screen.getByTestId("book-runner-up"));
    await waitFor(() => expect(page()).toContain(SECOND.name));
    t.row.state = "confirmed";
    t.row.confirmedSlot = t.row.slot;
    await waitFor(() => expect(has("booked")).toBe(true), { timeout: 8000 });
    expect(page()).toContain(V);
    expect(has("message-venue") || has("send-request")).toBe(false);
  });
});

describe("words that hold for this booking", () => {
  const MOVED = { withDesk: false, line: "The server's note.", nameChange: null };
  it.each(["approved", "sending", "sent", "human_review", "no_reply"] as const)("%s beside the server's note promises nothing", async (state) => {
    await shows(state, { handoff: MOVED });
    expect(page()).toContain("The server's note.");
    expect(page()).not.toMatch(/It goes to|Waiting for their reply|may still answer|Booking in progress|Our desk has it/);
    expect(has("cancel-request")).toBe(true);
  });

  it.each([
    ["approved", `This one can't be cancelled from your phone. ${V} hasn't got it yet.`],
    ["sending", "This one can't be cancelled from your phone."],
    ["waiting", `This one can't be cancelled from your phone. Call ${V} to cancel it.`],
    ["no_reply", `This one can't be cancelled from your phone. Call ${V} to cancel it.`],
  ] as const)("%s that can't be cancelled here says only what helps", async (state, line) => {
    await shows(state, { live: false });
    expect((await screen.findByTestId("cant-cancel")).textContent).toBe(line);
    expect(has("cancel-request")).toBe(false);
    // Still open, so no other place is asked beside it.
    expect(has("book-runner-up")).toBe(false);
  });

  it("a question from the venue does not offer a cancel that is not there", async () => {
    await shows("needs_info", { live: false });
    expect(page()).toContain("Call them.");
    expect(page()).not.toContain("or cancel the request");
  });

  it("a table that was booked and then cancelled is not called a request; a request taken back is", async () => {
    await shows("cancelled_by_user");
    expect(page()).toContain("The booking was cancelled.");
    cleanup();
    await shows("withdrawn");
    expect(page()).toContain("The request was cancelled.");
  });

  it("the organiser's own table waits for their OK with the switch on too", async () => {
    const t = await tilly("draft");
    Object.assign(t.row, { route: "message", approvalNeeded: { reasons: ["party_size"] } });
    t.open(<PlanDirectionsScreen />);
    await screen.findByText("Not booked yet. It waits for the organiser's OK.");
  });

  it("with the switch off, no time is given for when the request went", async () => {
    await shows("waiting", { live: false });
    expect(page()).toMatch(/Request sent on WhatsAppSeen by/);
  });

  it("an own booking on a plan that is over has no answer buttons", async () => {
    const t = await tilly("handed_off", { live: false, plan: "happened" });
    t.row.route = "message";
    t.open(<PlanBookingScreen />);
    await screen.findByTestId("ask");
    expect(has("answer-yes") || has("answer-no")).toBe(false);
    expect(has("cancel-request")).toBe(true);
  });

  it("the result does not call a request the plan moved on from a booking in progress", async () => {
    const t = await tilly("waiting", { handoff: MOVED });
    t.open(<PlanResultScreen />);
    await screen.findByText("Nothing is booked. An earlier request is still open.");
    expect(screen.queryByText("Booking in progress.")).toBeNull();
  });
});

describe("the plan's own steps after the night", () => {
  it.each([["completed", true], ["no_show", true], ["declined", false], ["no_reply", false], ["cancelled_by_user", false]] as const)("%s: a Booked step %s", async (state, table) => {
    const t = await tilly(state, { plan: "happened" });
    t.open(<PlanScreen />);
    await screen.findByLabelText("Decided: done");
    if (table) await screen.findByLabelText("Booked: done");
    else {
      await new Promise((r) => setTimeout(r, 300));
      expect(screen.queryByLabelText(/^Booked/)).toBeNull();
      expect(screen.queryByText("Booked")).toBeNull();
    }
  });
  it("while a table is being asked for, a screen reader hears that it is not booked yet", async () => {
    const t = await tilly("waiting");
    t.open(<PlanScreen />);
    await screen.findByLabelText("Booked: not yet, in progress");
  });
});

describe("a finger held on a button that changes presses nothing (pxtrue1 round 2)", () => {
  const nextPoll = { timeout: 8000 };
  it.each([["another time", offer(22), "Take 10:00pm for 2"], ["other seats", offer(21, 3), "Take 9:00pm"]] as const)("%s comes in: both buttons are new ones", async (_n, next, words) => {
    const o: Parameters<typeof tilly>[1] = { status: { counter: offer(21) } };
    const { calls } = await shows("counter_offered", o);
    const held = [screen.getByTestId("take-counter"), screen.getByTestId("refuse-counter")];
    o.status = { counter: next };
    // The page's own read brings the new offer while the finger is down.
    await waitFor(() => expect(screen.getByTestId("take-counter").textContent).toBe(words), nextPoll);
    for (const button of held) {
      expect(button.isConnected).toBe(false);
      fireEvent.click(button);
    }
    expect(calls).toEqual([]);
  });

  it("the place in 'Contact … myself' changes: a new button", async () => {
    const t = await tilly("declined");
    t.row.route = "message";
    t.open(<PlanBookingScreen />);
    const held = await screen.findByTestId("try-again");
    expect(held.textContent).toBe(`Contact ${V} myself`);
    t.row.placeId = SECOND.id;
    await waitFor(() => expect(screen.getByTestId("try-again").textContent).toBe(`Contact ${SECOND.name} myself`), nextPoll);
    expect(held.isConnected).toBe(false);
  });
});

describe("what the second check found (pxtrue1 round 2)", () => {
  it.each([[true, false], [true, true], [false, false], [false, true]])("a failed request the desk took is in progress on the result, switch on: %s, friend: %s", async (live, friend) => {
    const t = await tilly("send_failed", { live, friend, plan: "locked", handoff: { withDesk: true, line: "Our desk has it.", nameChange: null } });
    // With the switch off the phone reads the plan's booking, which carries the desk there.
    Object.assign(t.row, { handoff: { withDesk: true, line: "Our desk has it.", nameChange: null } });
    t.open(<PlanResultScreen />);
    await screen.findByText("Booking in progress.");
    expect(screen.queryByText(/There's no table yet/)).toBeNull();
  });

  it.each(["message", "call", "walk_in"] as const)("an own booking by %s with no answer is not called sent on the night's card", async (route) => {
    const t = await tilly("handed_off");
    t.row.route = route;
    t.open(<PlanDirectionsScreen />);
    expect((await screen.findByTestId("not-booked")).textContent).toContain("Not booked yet. The venue hasn't said yes.");
    expect(document.body.textContent).not.toContain("request sent");
  });

  it("after a refused re-vote the page shows the table that came in, at once", async () => {
    const { row } = await shows("declined");
    row.state = "confirmed";
    row.confirmedSlot = row.slot;
    fireEvent.click(screen.getByTestId("quick-revote"));
    // Sooner than the page's next read, which comes after five seconds.
    await screen.findByTestId("booked", {}, { timeout: 1500 });
    expect(page()).toContain("This booking changed while you were reading.");
  });

  it.each(["read", "followed_up"] as const)("%s: a friend reads who Tilly asks", async (state) => {
    await shows(state, { friend: true });
    expect(page()).toContain("ask the organiser");
    expect(page()).not.toMatch(/ask you|I'll ask you/);
  });

  const unsent = `Your request to ${V} has not gone out, and your plan’s place or time has changed since. Nothing is booked.`;
  const note = (line: string) => ({ handoff: { withDesk: false, line, nameChange: null } });
  const WITHDRAW = " If you don’t need the table, withdraw the request.";
  it.each([
    ["the organiser who can withdraw", { live: true }, unsent + WITHDRAW],
    ["a friend", { friend: true }, unsent.replace("Your request", "The request")],
    ["a phone that can't withdraw", { live: false }, unsent],
  ] as const)("the server's note for %s", async (_n, who, want) => {
    const t = await tilly("approved", { ...who, ...note(unsent + WITHDRAW) });
    // With the switch off the phone reads the plan's booking, which carries the note there.
    Object.assign(t.row, note(unsent + WITHDRAW));
    t.open(<PlanBookingScreen />);
    expect((await screen.findByTestId("handoff")).textContent).toBe(want);
  });

  it("the note after a yes loses its last sentence too", async () => {
    const said = `${V} said yes, but your plan already has a table. Nothing is booked there.`;
    await shows("human_review", { friend: true, ...note(`${said} If you don’t need the table, withdraw the request and we tell them.`) });
    expect(screen.getByTestId("handoff").textContent).toBe(said);
  });

  it.each([[true, true], [false, false]])("switch on: %s, a table of Tilly's says Deposit None only when the server said so: %s", async (live, row) => {
    await shows("confirmed", { live });
    await screen.findByTestId("booked");
    expect(page().includes("Deposit")).toBe(row);
    expect(page().includes("None")).toBe(row);
  });

  it("why a cancel failed is in the open sheet, once", async () => {
    await shows("confirmed");
    fireEvent.click(screen.getByTestId("cancel-booking"));
    fireEvent.click(await screen.findByTestId("cancel-confirm"));
    const why = await screen.findByTestId("cancel-error");
    expect(screen.getAllByText(why.textContent!)).toHaveLength(1);
  });

  it("an own request that never got a yes is not called a booking once cancelled, switch off", async () => {
    const t = await tilly("cancelled_by_user", { live: false });
    Object.assign(t.row, { route: "message", confirmedSlot: null });
    t.open(<PlanBookingScreen />);
    expect((await screen.findByTestId("replan")).textContent).toContain("The request was cancelled.");
    expect(page()).not.toContain("booking was cancelled");
  });
});
