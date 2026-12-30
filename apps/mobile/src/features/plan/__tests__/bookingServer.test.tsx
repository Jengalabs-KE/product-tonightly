/**
 * pwfix-phonebooking (pwalk10 M2, M3, M4): the phone reads and writes the plan's booking on the server.
 * These run inside the app's own booking provider, on a made-up server that keeps the bookings.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShellProvider } from "@/src/shell/Shell";
import { localBookings } from "../data/booking";
import { LiveBookingPort } from "../data/bookingPort";
import { forgetPlanMemory } from "../data/usePlan";
import { addDays, dayOf, isoAt } from "../logic/time";
import { PlanBookingScreen } from "../screens/Booking";
import { PlanResultScreen } from "../screens/Result";
import { OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";

const env = vi.hoisted(() => ({ params: {} as Record<string, string>, net: { isConnected: true, isInternetReachable: true } }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r, useRouter: () => r, useLocalSearchParams: () => env.params, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]),
    usePathname: () => "/", Stack: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.mock("expo-network", () => ({ useNetworkState: () => env.net }));

vi.setConfig({ testTimeout: 20_000 });
const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);
const [FIRST, SECOND] = [PLACES[0]!, PLACES[2]!];

/** A group-loop plan of three (the kind the phone makes), decided on FIRST with SECOND as the runner-up. */
async function decided() {
  // As a real person's build: no "Test mode", so the venue is asked from the organiser's own phone.
  const h = await planHarness({ bookings: localBookings({ optedIn: () => false, testMode: false }) });
  vi.stubGlobal("fetch", h.api.fetch);
  const day = addDays(dayOf(new Date()), 7);
  const { plan } = await h.client.call("createPlan", { body: { mode: "open", occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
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
  /** Opens a screen as a freshly started app does: a new booking provider, nothing kept in memory. */
  const open = (ui: ReactNode) => {
    cleanup();
    forgetPlanMemory();
    return render(h.wrap(<ShellProvider deps={h.deps}><LiveBookingPort>{ui}</LiveBookingPort></ShellProvider>));
  };
  return { h, planId, day, a, b, open, row: () => h.api.plans.get(planId)! };
}

/** Message the venue, then tap how it went. */
async function ask(said: "yes" | "no") {
  fireEvent.click(await find("message-venue"));
  fireEvent.click(await find(`they-said-${said}`));
}

beforeEach(() => {
  vi.clearAllMocks();
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("M2: a table booked on the web shows on the phone", () => {
  it.each(["the organiser", "a friend"])("%s sees the place, the booked time, the head count and who booked it", async (who) => {
    const { h, planId, day, open } = await decided();
    // The venue said yes to 9:15pm, not the 7:30pm asked for.
    h.api.booked(planId, { placeId: FIRST.id, slot: isoAt(day, 19 * 60 + 30), confirmedSlot: isoAt(day, 21 * 60 + 15), partySize: 3 });
    if (who === "a friend") h.api.asFriendOf(planId, WANJIRU);
    open(<PlanBookingScreen />);
    expect((await find("booked")).textContent).toBe("You're booked.");
    const page = id("plan-booking").textContent!;
    expect(page).toContain(FIRST.name);
    expect(page).toContain("9:15pm · Table for 3");
    expect(page).toContain(`${who === "a friend" ? h.api.plans.get(planId)!.members[0]!.firstName : "Amani"}, directly`);
    expect(screen.queryByTestId("message-venue")).toBeNull();
    expect(screen.queryByTestId("cancel-booking") !== null).toBe(who === "the organiser");
  });

  it("a table asked for on the web asks the organiser how it went, and shows a friend it is not booked yet", async () => {
    const { h, planId, day, open, row } = await decided();
    h.api.booked(planId, { placeId: FIRST.id, slot: isoAt(day, 1170), confirmedSlot: null, state: "handed_off", label: "Not confirmed yet" });
    open(<PlanBookingScreen />);
    await find("ask");
    expect(screen.queryByTestId("booked")).toBeNull();
    fireEvent.click(id("answer-yes"));
    await find("booked");
    expect(row().status).toBe("booked");

    Object.assign(row().bookings![0]!, { state: "handed_off", confirmedSlot: null });
    h.api.asFriendOf(planId, WANJIRU);
    open(<PlanBookingScreen />);
    await find("ask");
    expect(screen.queryByTestId("answer-yes")).toBeNull();
  });

  it("a table outside the organiser's limits waits for their OK", async () => {
    const { h, planId, day, open } = await decided();
    h.api.booked(planId, { placeId: FIRST.id, slot: isoAt(day, 1170), confirmedSlot: null, state: "draft", label: "Waiting for your OK", approvalNeeded: { reasons: ["party_size"] } });
    open(<PlanBookingScreen />);
    fireEvent.click(await find("approve-booking"));
    await find("booked");
  });

  it("never offers to book again when the plan has a table that can't be read", async () => {
    const { h, planId, day, open } = await decided();
    h.api.booked(planId, { placeId: FIRST.id, slot: isoAt(day, 1170) });
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: { code: "unavailable", message: "Busy." } }), { status: 503, headers: { "content-type": "application/json" } }));
    open(<PlanBookingScreen />);
    await find("booking-unread");
    expect(screen.queryByTestId("message-venue")).toBeNull();
  });
});

describe("M3: a yes on the phone stays, and everyone sees it", () => {
  it("is on the server, is there after the app closes, and a friend sees it", async () => {
    const { h, planId, day, open, row } = await decided();
    open(<PlanBookingScreen />);
    await ask("yes");
    await find("booked");
    expect(h.api.writes(`/plans/${planId}/bookings/self`).map((c) => c.body)).toEqual([
      { route: "message", placeId: FIRST.id, slot: isoAt(day, 19 * 60 + 30), partySize: 3, tableName: "Amani", saidYes: true },
    ]);
    expect(row().status).toBe("booked");
    expect(document.body.textContent).not.toMatch(/until you close the app|only on this phone/);

    open(<PlanBookingScreen />);
    await find("booked");
    open(<PlanResultScreen />);
    expect(await screen.findByText("You're booked.")).toBeTruthy();
    expect(screen.queryByTestId("book-self")).toBeNull();

    h.api.asFriendOf(planId, WANJIRU);
    open(<PlanBookingScreen />);
    await find("booked");
  });

  it("a cancelled table is cancelled for everyone and gives the words for the venue", async () => {
    const { h, planId, day, open, row } = await decided();
    h.api.booked(planId, { placeId: FIRST.id, slot: isoAt(day, 1170) });
    open(<PlanBookingScreen />);
    fireEvent.click(await find("cancel-booking"));
    fireEvent.click(await find("cancel-confirm"));
    expect((await find("venue-words")).textContent).toContain("we no longer need the table");
    expect(row().bookings![0]!.state).toBe("cancelled_by_user");
    expect(row().status).toBe("locked");
  });

  it("says why when the server refuses, and nothing looks booked", async () => {
    const { h, open, row } = await decided();
    h.api.refuseBookings("You already hold 3 tables. Cancel one first.");
    open(<PlanBookingScreen />);
    await ask("yes");
    expect(await screen.findByText("You already hold 3 tables. Cancel one first.")).toBeTruthy();
    expect(screen.queryByTestId("booked")).toBeNull();
    expect(row().bookings).toBeUndefined();
  });
});

describe("M4: booking the runner-up changes the plan's place for everyone", () => {
  /** The first place says no, then the organiser picks the runner-up. */
  async function toRunnerUp() {
    const d = await decided();
    d.open(<PlanBookingScreen />);
    await ask("no");
    expect((await find("replan")).textContent).toContain(FIRST.name);
    expect(d.row().bookings!.map((x) => x.state)).toEqual(["declined"]);
    fireEvent.click(await find("book-runner-up"));
    await waitFor(() => expect(id("plan-booking").textContent).toContain(SECOND.name));
    return d;
  }

  it("the result names the new place, for the organiser and a friend, and the friends are told", async () => {
    const { h, planId, b, open, row } = await toRunnerUp();
    // Asking is not booking: the plan stays where it is until the runner-up says yes.
    expect(row().placeChanged).toBeUndefined();
    await ask("yes");
    await find("booked");
    expect(row().result!.winningPitchId).toBe(b);
    expect(row().placeChanged).toEqual([{ to: WANJIRU, pitchId: b }, { to: OTIENO, pitchId: b }]);
    expect(row().bookings!.at(-1)).toMatchObject({ placeId: SECOND.id, state: "confirmed" });
    open(<PlanResultScreen />);
    expect((await find("winner")).textContent).toBe(SECOND.name);
    h.api.asFriendOf(planId, WANJIRU);
    open(<PlanResultScreen />);
    expect((await find("winner")).textContent).toBe(SECOND.name);
  });

  it("keeps the plan's place when the runner-up says no too", async () => {
    const { a, row } = await toRunnerUp();
    await ask("no");
    await waitFor(() => expect(id("replan").textContent).toContain(SECOND.name));
    expect(row().result!.winningPitchId).toBe(a);
    expect(row().placeChanged).toBeUndefined();
  });

  it("does not move the plan when the server would refuse the table", async () => {
    const { h, a, row } = await toRunnerUp();
    h.api.refuseBookings("You already hold 3 tables. Cancel one first.");
    await ask("yes");
    expect(await screen.findByText("You already hold 3 tables. Cancel one first.")).toBeTruthy();
    expect(row().result!.winningPitchId).toBe(a);
    expect(row().placeChanged).toBeUndefined();
  });

  it("is not offered on an older plan, whose place the server can't change", async () => {
    const { row, open } = await toRunnerUp();
    delete row().mode;
    open(<PlanBookingScreen />);
    await find("replan");
    expect(screen.queryByTestId("book-runner-up")).toBeNull();
    expect(id("quick-revote")).toBeTruthy();
  });
});
