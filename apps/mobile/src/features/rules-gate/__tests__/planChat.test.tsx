/**
 * The plan chat: nothing is sent before the community rules are accepted, "Not now" keeps the typed
 * message, "I agree" sends once, and the next message goes straight through.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { addDays, dayOf, isoAt } from "../../plan/logic/time";
import { CREW_ID, OTIENO, WANJIRU } from "../../plan/__tests__/fakePlanApi";
import { planHarness } from "../../plan/__tests__/harness";
import { PlanScreen } from "../../plan/screens/PlanHome";
import { acceptRulesFor } from "../testing";

const env = vi.hoisted(() => ({ params: {} as Record<string, string> }));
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
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("expo-contacts", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getContactsAsync: vi.fn(async () => ({ data: [] })), Fields: { PhoneNumbers: "phoneNumbers" } }));
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), getCurrentPositionAsync: vi.fn(), Accuracy: { Balanced: 3 } }));
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));

vi.setConfig({ testTimeout: 20_000 });

const id = (t: string) => screen.getByTestId(t);
const sheetOpen = () => screen.queryByTestId("rules-sheet") !== null;

beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
});
afterEach(() => cleanup());

async function openPlan(o: { accepted?: boolean } = {}) {
  const h = await planHarness();
  if (o.accepted) await acceptRulesFor(h.deps);
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  const planId = r.plan.id;
  h.api.as(WANJIRU).join(planId);
  h.api.as(OTIENO).join(planId);
  env.params = { planId };
  render(h.wrap(<PlanScreen />));
  await screen.findByTestId("chat-input");
  return { h, planId, sent: () => h.api.writes(`/plans/${planId}/messages`) };
}

describe("the plan chat (postMessage)", () => {
  it("the first message shows the rules and sends nothing; Not now keeps the typed message", async () => {
    const { sent } = await openPlan();
    fireEvent.change(id("chat-input"), { target: { value: "Table for four?" } });
    fireEvent.click(id("chat-send"));
    expect(await screen.findByTestId("rules-sheet")).toBeTruthy();
    expect(sent()).toHaveLength(0);
    fireEvent.click(id("rules-not-now"));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(sent()).toHaveLength(0);
    expect((id("chat-input") as HTMLInputElement).value).toBe("Table for four?");
  });

  it("I agree sends one message even on a double tap; the next message goes straight through", async () => {
    const { sent } = await openPlan();
    fireEvent.change(id("chat-input"), { target: { value: "Table for four?" } });
    fireEvent.click(id("chat-send"));
    fireEvent.click(id("chat-send"));
    await screen.findByTestId("rules-sheet");
    fireEvent.click(id("rules-agree"));
    fireEvent.click(id("rules-agree"));
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect((sent()[0]!.body as { body: string }).body).toBe("Table for four?");
    await waitFor(() => expect((id("chat-input") as HTMLInputElement).value).toBe(""));
    fireEvent.change(id("chat-input"), { target: { value: "I'll book." } });
    fireEvent.click(id("chat-send"));
    await waitFor(() => expect(sent()).toHaveLength(2));
    expect(sheetOpen()).toBe(false);
  });

  it("a person who already said yes sends straight away, and a double tap sends once", async () => {
    const { sent } = await openPlan({ accepted: true });
    fireEvent.change(id("chat-input"), { target: { value: "On my way." } });
    fireEvent.click(id("chat-send"));
    fireEvent.click(id("chat-send"));
    await waitFor(() => expect(sent()).toHaveLength(1));
    await waitFor(() => expect((id("chat-input") as HTMLInputElement).value).toBe(""));
    expect(sent()).toHaveLength(1);
    expect(sheetOpen()).toBe(false);
  });

  it("reading is never blocked: the chat shows with no sheet", async () => {
    await openPlan();
    expect(sheetOpen()).toBe(false);
    expect(router.push).not.toHaveBeenCalled();
  });
});
