/**
 * A button whose words change while a finger is on it is a new button, so the press ends and does nothing
 * (pxtrue1 round 2). The booking page's own are in bookingStates.test.tsx. Every name here is made up.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, dayOf, isoAt } from "../logic/time";
import { usePlan } from "../data/usePlan";
import { PlanResultScreen } from "../screens/Result";
import { FlowPanel } from "../ui/Flow";
import { SeatsCard } from "../ui/Seats";
import { CREW_ID, ME, OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";

const env = vi.hoisted(() => ({ params: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => env.params, useFocusEffect: () => undefined, usePathname: () => "/", Stack: Object.assign(() => null, { Screen: () => null }) };
});
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));

beforeEach(() => { env.params = {}; });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function seeded() {
  const h = await planHarness();
  const day = addDays(dayOf(new Date()), 7);
  const { plan } = await h.client.call("createPlan", { body: { mode: "open", occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(plan.id);
  h.api.as(OTIENO).join(plan.id);
  env.params = { planId: plan.id };
  return { h, planId: plan.id };
}

/** One part of a plan page, on a plan read again every few milliseconds. */
function Part({ planId, flow }: { planId: string; flow?: boolean }) {
  const q = usePlan(planId, { pollMs: 50 });
  if (!q.data) return null;
  return flow ? <FlowPanel q={q} d={q.data} /> : <SeatsCard plan={q.data.plan} onChanged={() => void q.refresh()} />;
}

describe("a button whose words change is a new button", () => {
  it("Confirm, when another place takes the lead", async () => {
    const { h, planId } = await seeded();
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    const b = h.api.as(OTIENO).pitch(planId, PLACES[2]!.id);
    for (const u of [ME, WANJIRU, OTIENO]) h.api.as(u).vote(planId, a, "in");
    render(h.wrap(<Part planId={planId} flow />));
    const held = await screen.findByTestId("flow-confirm");
    expect(held.textContent).toBe(`Confirm ${PLACES[0]!.name}`);
    for (const u of [ME, WANJIRU, OTIENO]) {
      h.api.as(u).vote(planId, a, "pass");
      h.api.as(u).vote(planId, b, "love");
    }
    await waitFor(() => expect(screen.getByTestId("flow-confirm").textContent).toBe(`Confirm ${PLACES[2]!.name}`));
    expect(held.isConnected).toBe(false);
  });

  it("Raise the limit, when the number on it changes", async () => {
    const { h, planId } = await seeded();
    h.api.queue(planId, OTIENO);
    h.api.plans.get(planId)!.seatLimit = 2;
    render(h.wrap(<Part planId={planId} />));
    const held = await screen.findByTestId("raise-limit");
    expect(held.textContent).toBe("Raise the limit to 3");
    h.api.plans.get(planId)!.seatLimit = 4;
    await waitFor(() => expect(screen.getByTestId("raise-limit").textContent).toBe("Raise the limit to 5"));
    expect(held.isConnected).toBe(false);
  });

  it("See the event, when it turns into See the booking", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { h, planId } = await seeded();
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    h.api.lock(planId);
    h.api.asFriendOf(planId, WANJIRU);
    // The winner is an event.
    const api = h.deps.api;
    const call = api.call.bind(api) as (name: string, req: unknown) => Promise<unknown>;
    h.deps.api = { ...api, call: (async (name: string, req: unknown) => {
      const r = await call(name, req);
      if (name === "listPitches") (r as { pitches: { eventId: string | null }[] }).pitches.forEach((p) => (p.eventId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"));
      return r;
    }) as typeof api.call };
    render(h.wrap(<PlanResultScreen />));
    const held = await screen.findByText("See the event and tickets");
    const button = held.closest('[role="button"]')!;
    h.api.plans.get(planId)!.status = "booking";
    await act(() => vi.advanceTimersByTimeAsync(61_000));
    await screen.findByTestId("see-booking");
    expect(button.isConnected).toBe(false);
    fireEvent.click(button);
  });
});
