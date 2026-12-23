/** The phone's 18 or older question on a plan: only for the person who has not answered, and only a yes is saved. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, dayOf, isoAt } from "../logic/time";
import { PlanScreen } from "../screens/PlanHome";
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

type H = Awaited<ReturnType<typeof planHarness>>;
const sent = (h: H) => h.api.auth.calls.filter((c) => c.path === "/me" && c.method === "PATCH").map((c) => c.body);
async function open(h: H) {
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "drinks", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) } } });
  env.params = { planId: r.plan.id };
  render(h.wrap(<PlanScreen />));
  await screen.findByTestId("who");
}
afterEach(() => cleanup());

describe("the 18 or older question on a plan", () => {
  it("asks, says only they see it, and goes once they say yes", async () => {
    const h = await planHarness();
    await open(h);
    expect((await screen.findByTestId("age-ask")).textContent).toContain("Your account doesn't say you're 18 or older.");
    expect(screen.getByTestId("age-ask").textContent).toContain("Only you see this.");
    expect(sent(h)).toEqual([]);
    fireEvent.click(screen.getByTestId("age-yes"));
    await waitFor(() => expect(screen.queryByTestId("age-ask")).toBeNull());
    expect(sent(h)).toEqual([{ declared18Plus: true }]);
  });

  it("someone who has answered is not asked", async () => {
    const h = await planHarness();
    await act(async () => h.deps.session.setUser(await h.client.call("updateMe", { body: { declared18Plus: true } })));
    await open(h);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId("age-ask")).toBeNull();
  });

  it("Not now saves nothing and stays quiet for 30 days on this phone", async () => {
    const h = await planHarness();
    await open(h);
    fireEvent.click(await screen.findByTestId("age-later"));
    expect(screen.queryByTestId("age-ask")).toBeNull();
    expect(sent(h)).toEqual([]);
    const [key] = Object.keys(h.kv.data).filter((k) => k.startsWith("plansy.age-later."));
    const again = async (daysAgo: number) => {
      cleanup();
      h.kv.data[key!] = String(Date.now() - daysAgo * 86_400_000);
      render(h.wrap(<PlanScreen />));
      await screen.findByTestId("who");
    };
    await again(29);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId("age-ask")).toBeNull();
    await again(31);
    await screen.findByTestId("age-ask");
  });

  it("the organiser sees the line about a missing age answer, and nothing without one", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 7);
    const { plan } = await h.client.call("createPlan", { body: { occasion: "drinks", mode: "open", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) } } });
    env.params = { planId: plan.id };
    render(h.wrap(<PlanScreen />));
    await screen.findByTestId("who");
    expect(screen.queryByTestId("age-line")).toBeNull();
    cleanup();
    h.api.plans.get(plan.id)!.ageLine = "An age answer is missing.";
    render(h.wrap(<PlanScreen />));
    expect((await screen.findByTestId("age-line")).textContent).toBe("An age answer is missing.");
  });
});
