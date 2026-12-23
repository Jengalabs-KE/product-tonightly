/**
 * M5 (pwalk9) on the screens: at 2am the day chips say the same day as Today and Explore, and a
 * new plan or party still starts on the coming evening. Made-up times only.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NewPartyScreen } from "../../party/screens/NewParty";
import { NewPlanScreen } from "../screens/NewPlan";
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

vi.setConfig({ testTimeout: 20_000 });

/** Thursday 24 December 2026, 2am in Nairobi. */
const LATE = new Date("2026-12-24T02:00:00+03:00");

const chip = (name: string) => screen.getByRole("button", { name });

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: LATE }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("at 2am the day chips mean what Today means", () => {
  it("New plan: Wednesday is Tonight, and the plan starts on Thursday, called Tomorrow", async () => {
    const h = await planHarness();
    render(h.wrap(<NewPlanScreen now={LATE} />));
    await screen.findByTestId("new-plan");
    expect(chip("Tonight, Wed 23 Dec").getAttribute("aria-selected")).toBe("false");
    expect(chip("Tomorrow, Thu 24 Dec").getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText(/starts too soon/)).toBeNull();
  });

  it("New party: the same chips, and Thursday picked", async () => {
    const h = await planHarness();
    render(h.wrap(<NewPartyScreen now={LATE} />));
    await screen.findByRole("button", { name: "Tomorrow, Thu 24 Dec" });
    expect(chip("Tomorrow, Thu 24 Dec").getAttribute("aria-selected")).toBe("true");
  });
});
