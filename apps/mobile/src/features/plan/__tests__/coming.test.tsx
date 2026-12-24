// The phone counts browser guests from the server's one count (journey fault F3). Every name is made up.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isoAt, dayOf, addDays } from "../logic/time";
import { PlanBookingScreen } from "../screens/Booking";
import { PlanMembersScreen } from "../screens/Members";
import { PlanScreen } from "../screens/PlanHome";
import { PlanResultScreen } from "../screens/Result";
import { CREW_ID, ME, PLACES, WANJIRU } from "./fakePlanApi";
import type { PlanComing } from "@tonightly/contracts";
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

// Whole flows with three members (and the 1.6 s deciding moment) run past 5 s when the suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);

/** A decided plan a week ahead with the organiser, one friend who said maybe, and browser guests. */
async function decided(guests: string[], over: Partial<PlanComing> = {}) {
  const h = await planHarness();
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU] } });
  const planId = r.plan.id;
  const pitch = h.api.as(ME).pitch(planId, PLACES[0]!.id);
  h.api.as(ME).vote(planId, pitch, "in");
  h.api.plans.get(planId)!.members.find((m) => m.userId === WANJIRU)!.state = "maybe";
  h.api.setComing(planId, guests, over);
  h.api.lock(planId);
  env.params = { planId };
  return h;
}

beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => cleanup());

describe("1 account holder and 2 browser guests in, 1 maybe", () => {
  const guests = ["Akinyi", "Baraka"];

  it("Plan home says 3 in, and the maybe apart", async () => {
    const h = await decided(guests);
    render(h.wrap(<PlanScreen />));
    expect((await find("who")).textContent).toContain("3 in · 1 maybe");
  });

  it("Who's coming says 3 and lists the guests by first name", async () => {
    const h = await decided(guests);
    render(h.wrap(<PlanMembersScreen />));
    expect((await find("guest-0")).textContent).toContain("Akinyi");
    expect(id("guest-1").textContent).toContain("Baraka");
    expect(id("plan-members").textContent).toContain("In the plan · 3 coming · 1 maybe");
  });

  it("It's on and the booking form ask for a table for 3", async () => {
    const h = await decided(guests);
    const first = render(h.wrap(<PlanResultScreen />));
    await find("book-self");
    expect(id("plan-result").textContent).toContain("a table for 3");
    first.unmount();
    render(h.wrap(<PlanBookingScreen />));
    expect((await find("request-text")).textContent).toContain("table for 3");
  });

  it("a head count set by hand is the table size", async () => {
    const h = await decided(guests, { count: 8, setByHand: true });
    render(h.wrap(<PlanBookingScreen />));
    expect((await find("request-text")).textContent).toContain("table for 8");
  });
});

describe("who's coming, the faces", () => {
  it("a member who is out has no face in the row", async () => {
    const h = await decided([]);
    h.api.plans.get([...h.api.plans.keys()][0]!)!.members.find((m) => m.userId === WANJIRU)!.state = "out";
    render(h.wrap(<PlanScreen />));
    const spoken = (await find("who")).querySelector('[role="img"]')!.getAttribute("aria-label");
    expect(spoken).toContain("Amani");
    expect(spoken).not.toContain("Wanjiru");
  });
});
