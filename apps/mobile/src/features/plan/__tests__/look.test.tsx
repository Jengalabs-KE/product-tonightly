/** What the plan, its vote and the list of plans look like after the designer's review (F14, F19, F21, F23, F24, F25). */
import { HuddleVote, ThemeProvider } from "@tonightly/ui-native";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiCallError } from "@tonightly/contracts";
import { addDays, dayOf, isoAt } from "../logic/time";
import { PlanScreen } from "../screens/PlanHome";
import { PlansScreen } from "../screens/Plans";
import { PlanVoteScreen } from "../screens/Vote";
import { OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";

const env = vi.hoisted(() => ({ params: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => env.params, usePathname: () => "/", useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]), Stack: Object.assign(() => null, { Screen: () => null }) };
});
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));
vi.setConfig({ testTimeout: 20_000 });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const COBALT = "rgb(36, 87, 245)";
const bg = (e: Element) => getComputedStyle(e).backgroundColor;
const filled = () => screen.getAllByRole("button").filter((b) => [b, b.firstElementChild].some((e) => e && bg(e) === COBALT)).map((b) => b.getAttribute("data-testid"));
/** No label on the page is in capitals or spaced out (F21). A code to say aloud is not a label. */
function plainLetters() {
  for (const e of document.querySelectorAll<HTMLElement>("*")) {
    const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    if (!own || e.closest('[data-testid="keycode"]')) continue;
    const s = getComputedStyle(e);
    expect(/[A-Z]{3,}\s[A-Z]{2,}|^[A-Z]{4,}$/.test(own), own).toBe(false);
    expect(s.textTransform, own).not.toBe("uppercase");
  }
}

async function plan(pitches: number) {
  const h = await planHarness();
  const day = addDays(dayOf(new Date()), 7);
  const { plan: p } = await h.client.call("createPlan", { body: { occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(p.id);
  h.api.as(OTIENO).join(p.id);
  for (const x of PLACES.slice(0, pitches)) h.api.as(WANJIRU).pitch(p.id, x.id);
  env.params = { planId: p.id };
  return { h, planId: p.id };
}

describe("one filled button: what the plan needs now (F23)", () => {
  it.each([[0, "go-pitch"], [2, "go-huddle"]] as const)("%i places: %s", async (n, main) => {
    const { h } = await plan(n);
    render(h.wrap(<PlanScreen />));
    await screen.findByTestId(main);
    expect(filled()).toEqual([main]);
    plainLetters();
  });
});

describe("the vote's colours (F25)", () => {
  const show = (vote: "in" | "maybe" | "pass" | null) => {
    render(<ThemeProvider theme="light" fonts="system"><HuddleVote placeName="Made-up Grill" value={vote} onChange={() => undefined} /></ThemeProvider>);
    return screen.getAllByRole("radio");
  };
  it("In is green, Maybe light purple, Pass grey; never Cobalt", () => {
    const seen: Record<string, string> = {};
    for (const [i, v] of (["in", "maybe", "pass"] as const).entries()) {
      seen[v] = bg(show(v)[i]!);
      cleanup();
    }
    expect(seen).toEqual({ in: "rgb(26, 127, 70)", maybe: "rgb(245, 234, 252)", pass: "rgb(103, 106, 114)" });
  });
  it("the vote page says when it closes in words, with no letters in capitals", async () => {
    const { h } = await plan(2);
    render(h.wrap(<PlanVoteScreen />));
    expect(await screen.findByText(/^Closes (at|tomorrow at|on|[A-Z][a-z]{2} )/)).toBeTruthy();
    plainLetters();
  });
});

describe("the list of plans (F14, F19, F24)", () => {
  it("a row is two lines and one tag; Start a plan is there once", async () => {
    const { h, planId } = await plan(2);
    render(h.wrap(<PlansScreen />));
    const row = await screen.findByTestId(`plan-row-${planId}`);
    expect(row.querySelectorAll('[data-testid="plan-tag"]')).toHaveLength(1);
    expect(row.textContent).toMatch(/3 people$/);
    expect(row.textContent).not.toMatch(/organise/i);
    expect(screen.getAllByText("Start a plan")).toHaveLength(1);
    plainLetters();
  });
  it("with none: one Start a plan, the filled one", async () => {
    const h = await planHarness();
    render(h.wrap(<PlansScreen />));
    expect(await screen.findByText("Nothing planned. Yet.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Start a plan" })).toHaveLength(1);
    expect(filled()).toHaveLength(1);
  });
  it("a read that failed says so once, with Try again as the main button", async () => {
    const { h, planId } = await plan(1);
    const real = h.deps.api.call.bind(h.deps.api);
    let down = true;
    vi.spyOn(h.deps.api, "call").mockImplementation(((route: string, o: unknown) => (down && route === "listPlans" ? Promise.reject(new ApiCallError(500, "internal", "no")) : real(route as never, o as never))) as never);
    render(h.wrap(<PlansScreen />));
    const again = await screen.findByTestId("try-load-again");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(filled()).toEqual(["try-load-again"]);
    down = false;
    fireEvent.click(again);
    await waitFor(() => expect(screen.getByTestId(`plan-row-${planId}`)).toBeTruthy());
  });
});
