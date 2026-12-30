/**
 * pxtrue1, check 2, major 1, for the other buttons of the plan screens: a button that is about something else now
 * is a new one on the screen, so a press that was down on the old one goes nowhere. Made-up people and places.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { localBookings } from "../data/booking";
import { addDays, dayOf, isoAt } from "../logic/time";
import type { Plan } from "../logic/types";
import type { PlanBundle, UsePlan } from "../data/usePlan";
import { PlanResultScreen } from "../screens/Result";
import { PlanVoteScreen } from "../screens/Vote";
import { FlowPanel } from "../ui/Flow";
import { CantMakeIt } from "../ui/parts";
import { SeatsCard } from "../ui/Seats";
import { CREW_ID, ME, OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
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
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), getCurrentPositionAsync: vi.fn(), Accuracy: { Balanced: 3 } }));
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));

vi.setConfig({ testTimeout: 20_000 });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function made(mode: "simple" | "open" = "open", bookings = localBookings()) {
  const h = await planHarness({ bookings });
  const day = addDays(dayOf(new Date()), 7);
  const { plan } = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, mode, planDate: day, proposedWindow: { start: isoAt(day, 1170), end: isoAt(day, 1320) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(plan.id);
  h.api.as(OTIENO).join(plan.id);
  env.params = { planId: plan.id };
  return { h, day, planId: plan.id };
}

describe("a button that is about something else now", () => {
  const suggested = (pitchId: string, name: string) => ({ ready: true, winner: { pitchId, name }, reason: null, runnerUp: null, turnedDown: [], next: { kind: "organiser_confirm", also: [], until: null } });
  const q = { refresh: async () => null } as unknown as UsePlan;

  it.each([["open", ["flow-confirm"]], ["simple", ["suggestion-confirm", "suggestion-reject"]]] as const)("the Huddle's %s plan: another winner, new buttons", async (mode, buttons) => {
    const { h, planId } = await made(mode);
    const { plan } = await h.client.call("getPlan", { params: { planId } });
    const panel = (pitchId: string, name: string) =>
      h.wrap(<FlowPanel q={q} d={{ plan: { ...plan, loop: { mode, pitchUntil: null, result: suggested(pitchId, name) } }, pitches: [] } as unknown as PlanBundle} />);
    const view = render(panel("a", "Demo One"));
    const down = buttons.map((t) => screen.getByTestId(t));
    view.rerender(panel("b", "Demo Two"));
    expect(down.map((b) => b.isConnected)).toEqual(buttons.map(() => false));
  });

  it("another number to raise the limit to", async () => {
    const { h, planId } = await made();
    const { plan } = await h.client.call("getPlan", { params: { planId } });
    const card = (going: number) => h.wrap(<SeatsCard plan={{ ...plan, seats: { limit: going, going, waiting: 2, you: null, line: [] } } as Plan} onChanged={() => undefined} />);
    const view = render(card(8));
    const down = screen.getByTestId("raise-limit");
    view.rerender(card(10));
    expect(down.isConnected).toBe(false);
  });

  it("can't make it, and then you're out", async () => {
    const { h } = await made();
    const line = (myState: "in" | "out") => h.wrap(<CantMakeIt plan={{ id: "p", myState, status: "voting", loop: undefined }} onChanged={() => undefined} />);
    const view = render(line("in"));
    const down = screen.getByTestId("cant-make-it");
    view.rerender(line("out"));
    expect(down.isConnected).toBe(false);
  });

  it("the round vote buttons, once the card is another place", async () => {
    const { h, planId } = await made();
    h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(OTIENO).pitch(planId, PLACES[2]!.id);
    render(h.wrap(<PlanVoteScreen />));
    fireEvent.click(await screen.findByRole("button", { name: "Swipe through" }));
    const down = await screen.findByRole("button", { name: new RegExp(`^In.*${PLACES[0]!.name.replace(/[^\w ]/g, ".")}`) });
    fireEvent.click(down);
    await screen.findByRole("button", { name: new RegExp(`^In.*${PLACES[2]!.name.replace(/[^\w ]/g, ".")}`) });
    expect(down.isConnected).toBe(false);
  });

  it("the result's way to the event, once a booking shows", async () => {
    const bookings = localBookings({ seenAfterMs: 10 });
    const { h, day, planId } = await made("open", bookings);
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    for (const u of [ME, WANJIRU, OTIENO]) h.api.as(u).vote(planId, a, "in");
    h.api.lock(planId);
    h.api.asFriendOf(planId, WANJIRU);
    // The place is an event's: the pitches name it.
    vi.stubGlobal("fetch", h.api.fetch);
    const call = h.deps.api.call.bind(h.deps.api);
    vi.spyOn(h.deps.api, "call").mockImplementation((async (name: string, req: never) => {
      const r = await call(name as never, req);
      if (name !== "listPitches") return r;
      return { ...(r as object), pitches: (r as { pitches: object[] }).pitches.map((p) => ({ ...p, eventId: "99999999-9999-4999-8999-999999999999" })) };
    }) as never);
    render(h.wrap(<PlanResultScreen />));
    const down = await screen.findByText("See the event and tickets");
    const button = down.closest("[role=button], button")!;
    await act(async () => void (await bookings.send(planId, a, { venue: "Demo", planDate: day, time: 1170, window: null, partySize: 3, name: "Amani", notes: "" })));
    await screen.findByTestId("see-booking");
    expect(button.isConnected).toBe(false);
    expect(router.push).not.toHaveBeenCalled();
  });
});
