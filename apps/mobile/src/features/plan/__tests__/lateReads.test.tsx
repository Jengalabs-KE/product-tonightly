/**
 * Answers that come in late on the plan's screens (pxtrue1): an older one is never drawn over a newer one, and one
 * about another place is not taken for this place.
 */
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiCallError } from "@tonightly/contracts";
import { ShellProvider } from "@/src/shell/Shell";
import { useBookingForm } from "../booking/useBookingForm";
import { localBookings, type BookingPort } from "../data/booking";
import { BookingPortProvider } from "../data/bookingPort";
import { reread } from "../data/told";
import type { Place, Result } from "../logic/types";
import { addDays, dayOf, isoAt } from "../logic/time";
import { PlanBookingScreen } from "../screens/Booking";
import { PlansScreen } from "../screens/Plans";
import { PlanResultScreen } from "../screens/Result";
import { ME, OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";

const env = vi.hoisted(() => ({ params: {} as Record<string, string>, net: { isConnected: true, isInternetReachable: true }, focus: new Set<() => void>() }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => env.params,
    useFocusEffect: (fn: () => void) => React.useEffect(() => { env.focus.add(fn); fn(); return () => void env.focus.delete(fn); }, [fn]),
    usePathname: () => "/",
    Stack: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.mock("expo-network", () => ({ useNetworkState: () => env.net }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("expo-contacts", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getContactsAsync: vi.fn(async () => ({ data: [{ name: "Not sent", phoneNumbers: [{ number: "0712 345 678" }, { number: "+254700000001" }] }] })), Fields: { PhoneNumbers: "phoneNumbers" } }));
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), getCurrentPositionAsync: vi.fn(), Accuracy: { Balanced: 3 } }));
vi.setConfig({ testTimeout: 20_000 });

const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);
type Call = (route: string, opts?: unknown) => Promise<unknown>;

/** A plan of three decided on the first place, with another as the runner-up. */
async function lockedPlan(bookings = localBookings({ optedIn: () => false, testMode: false })) {
  const h = await planHarness({ bookings });
  const day = addDays(dayOf(new Date()), 7);
  const planId = (await h.client.call("createPlan", { body: { mode: "open", occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 1170), end: isoAt(day, 1320) }, memberIds: [WANJIRU, OTIENO] } })).plan.id;
  h.api.as(WANJIRU).join(planId);
  h.api.as(OTIENO).join(planId);
  const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
  const b = h.api.as(OTIENO).pitch(planId, PLACES[2]!.id);
  h.api.as(WANJIRU).vote(planId, a, "in");
  h.api.as(OTIENO).vote(planId, a, "in");
  h.api.as(OTIENO).vote(planId, b, "maybe");
  h.api.lock(planId);
  env.params = { planId };
  const real = h.deps.api.call.bind(h.deps.api) as Call;
  const calls = (fn: (route: string, opts: unknown, real: Call) => Promise<unknown>) =>
    vi.spyOn(h.deps.api, "call").mockImplementation(((r: string, o: unknown) => fn(r, o, real)) as never);
  return { h, planId, a, b, day, calls, bookings };
}
function later<T>() {
  let go!: (v: T) => void;
  let fail!: (e: unknown) => void;
  const p = new Promise<T>((x, y) => { go = x; fail = y; });
  return { p, go, fail };
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it.each([false, true])("the result picked here does not stay over a later change of the plan (the read after the tap failed: %s)", async (down) => {
  const { h, planId, a, b, calls } = await lockedPlan();
  const plan = h.api.plans.get(planId)!;
  Object.assign(plan.result!, { canPickOther: true, tieMessage: "Two places had the same votes." });
  let failing = false;
  calls(async (route, opts, real) => {
    if (failing && route === "getPlan") throw new ApiCallError(0, "network", "failed");
    if (route !== "pickOtherWinner") return real(route, opts);
    failing = down;
    plan.result = { ...plan.result!, winningPitchId: b, canPickOther: false } as typeof plan.result;
    return { result: plan.result as unknown as Result };
  });
  render(h.wrap(<PlanResultScreen />));
  fireEvent.click(await find("pick-other"));
  await waitFor(() => expect(id("winner").textContent).toBe(PLACES[2]!.name));
  await act(async () => new Promise((r) => setTimeout(r, 50)));
  failing = false;
  plan.result = { ...plan.result!, winningPitchId: a } as typeof plan.result;
  await act(async () => void (await Promise.all(reread(`${ME}:${planId}`))));
  await waitFor(() => expect(id("winner").textContent).toBe(PLACES[0]!.name));
});

it.each(["answer", "failure"])("the plan list keeps the newer read when an older %s comes after it", async (what) => {
  const { h, calls } = await lockedPlan();
  const old = later<unknown>();
  let n = 0;
  calls((route, opts, real) => (route === "listPlans" && n++ === 0 ? old.p : real(route, opts)));
  render(h.wrap(<PlansScreen />));
  // The page asks again when it comes back into view.
  await waitFor(() => expect(n).toBe(1));
  act(() => env.focus.forEach((f) => f()));
  await waitFor(() => expect(document.querySelector('[data-testid^="plan-row-"]')).toBeTruthy());
  await act(async () => { if (what === "failure") old.fail(new ApiCallError(0, "network", "failed")); else old.go({ plans: [] }); await new Promise((r) => setTimeout(r, 20)); });
  expect(document.querySelector('[data-testid^="plan-row-"]')).toBeTruthy();
  expect(screen.queryByTestId("plans-retry")).toBeNull();
});

it("a slow answer about the place before does not leave the booking page empty", async () => {
  const { h, planId, a, b, day, calls, bookings } = await lockedPlan();
  const slow = later<void>();
  calls(async (route, opts, real) => {
    if (route === "getPlace" && (opts as { params: { placeId: string } }).params.placeId === PLACES[0]!.id) await slow.p;
    return real(route, opts);
  });
  let push: (b: never) => void = () => undefined;
  bookings.subscribe = (_p, cb) => { push = cb as never; return () => undefined; };
  const no = (pitchId: string, venue: string) => bookings.recordOwn(planId, pitchId, { venue, planDate: day, time: 1170, window: null, partySize: 3, name: "Amani", notes: "" }, "call_self", "no");
  await no(a, PLACES[0]!.name);
  render(h.wrap(<PlanBookingScreen />));
  await waitFor(() => expect(id("booking-skeleton")).toBeTruthy());
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  const second = await no(b, PLACES[2]!.name);
  act(() => push(second as never));
  await find("replan");
  await act(async () => { slow.go(); await new Promise((r) => setTimeout(r, 30)); });
  expect(screen.queryByTestId("booking-skeleton")).toBeNull();
  expect(id("replan").textContent).toContain(PLACES[2]!.name);
});

it("a slow answer on whether Tilly may ask one place is not taken after the form moved to another", async () => {
  const { h, day } = await lockedPlan();
  const slow = later<boolean>();
  const port = { ...localBookings(), live: true, venueOptedIn: (p: string) => (p === "first" ? slow.p : Promise.resolve(true)) } as BookingPort;
  const wrapper = ({ children }: { children: ReactNode }) => <>{h.wrap(<ShellProvider deps={h.deps}><BookingPortProvider port={port}>{children}</BookingPortProvider></ShellProvider>)}</>;
  const places = Object.fromEntries(["first", "second"].map((p) => [p, { id: p, whatsapp: null, phone: null } as unknown as Place]));
  const input = (p: string) => ({ planId: "p", pitchId: "x", venue: p, place: places[p], day, window: null, size0: 3, name0: "Amani", self: false, onSent: () => undefined });
  const { result, rerender } = renderHook((p: { at: string }) => useBookingForm(input(p.at) as never), { wrapper, initialProps: { at: "first" } });
  rerender({ at: "second" });
  await waitFor(() => expect(result.current.routeKnown).toBe(true));
  await act(async () => { slow.go(false); await new Promise((r) => setTimeout(r, 10)); });
  expect(result.current.routeKnown).toBe(true);
});

it("a note for the venue that comes after the first was told still shows", async () => {
  const { h, planId, a, day, bookings } = await lockedPlan(localBookings({ seenAfterMs: 60_000 }));
  const note = (name: string) => ({ withDesk: false, line: "You run this plan now.", nameChange: { name, messageToSend: `Hi, please put it under ${name} now.` } });
  let handoff = note("Amani");
  const get = bookings.get.bind(bookings);
  let push: (b: never) => void = () => undefined;
  bookings.get = async (p) => { const b = await get(p); return b ? { ...b, handoff } : b; };
  bookings.subscribe = (_p, cb) => { push = cb as never; return () => undefined; };
  bookings.tellNameChange = async (p) => (await get(p))!;
  await bookings.send(planId, a, { venue: PLACES[0]!.name, planDate: day, time: 1170, window: null, partySize: 3, name: "Zawadi", notes: "" });
  render(h.wrap(<PlanBookingScreen />));
  fireEvent.click(await find("name-told"));
  await waitFor(() => expect(screen.queryByTestId("handoff")).toBeNull());
  handoff = note("Baraka");
  const now = await bookings.get(planId);
  act(() => push(now as never));
  expect((await find("handoff")).textContent).toContain("Baraka");
});
