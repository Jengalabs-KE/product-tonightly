/**
 * Every state a booking can have on the server, and what the phone says and offers for it (pxtrue1).
 * Runs inside the app's own booking provider with Tilly's live port switched on, as no build does today,
 * on a made-up server. The words "sent", "booked" and "cancelled" show only when they are so.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TillyBookingT } from "@tonightly/contracts";
import { PlanDirectionsScreen } from "@/src/features/night";
import { ShellProvider } from "@/src/shell/Shell";
import { localBookings } from "../data/booking";
import { LiveBookingPort } from "../data/bookingPort";
import { forgetPlanMemory } from "../data/usePlan";
import { addDays, dayOf, isoAt } from "../logic/time";
import { PlanBookingScreen } from "../screens/Booking";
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
