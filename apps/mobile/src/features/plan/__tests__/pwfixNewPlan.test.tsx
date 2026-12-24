/** pwalk10 majors M6, M7, M8 and M10: New plan and its invite page promise only what will happen. */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, dayOf, isoAt } from "../logic/time";
import { PlanMembersScreen } from "../screens/Members";
import { NewPlanScreen } from "../screens/NewPlan";
import { PlanPitchScreen } from "../screens/Pitch";
import { PlansScreen } from "../screens/Plans";
import { ME, OTIENO, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";
import { router } from "@/src/shell/__tests__/setup";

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
vi.mock("expo-contacts", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: false })), getContactsAsync: vi.fn(async () => ({ data: [] })), Fields: { PhoneNumbers: "phoneNumbers" } }));
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));

vi.setConfig({ testTimeout: 20_000 });
const find = (t: string) => screen.findByTestId(t);
/** A made-up person from an earlier plan, in no crew with me. */
const PAST = "00000000-0000-4000-8000-000000000099";

type Harness = Awaited<ReturnType<typeof planHarness>>;
async function mk(h: Harness, memberIds: string[]) {
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", mode: "open", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds } });
  return r.plan.id;
}
async function newPlan(h: Harness, now = new Date("2027-02-05T06:00:00Z")) {
  render(h.wrap(<NewPlanScreen now={now} />));
  await find("new-plan");
}
const created = (h: Harness) => h.api.writes("/plans").at(-1)!.body as { deadline: string; settings: { tillyPicks: boolean } };

beforeEach(() => { vi.clearAllMocks(); env.params = {}; });
afterEach(() => cleanup());

describe("M6: the suggested closing time is still to come", () => {
  // Nairobi times on 5 Feb. Dinner is suggested at 7:30pm, later once that is near.
  for (const [clock, at] of [["17:40", "2027-02-05T14:40:00Z"], ["18:10", "2027-02-05T15:10:00Z"], ["18:45", "2027-02-05T15:45:00Z"], ["21:45", "2027-02-05T18:45:00Z"], ["23:00", "2027-02-05T20:00:00Z"]] as const) {
    it(`at ${clock} the plan can be made with the suggestion`, async () => {
      const h = await planHarness();
      const now = new Date(at);
      await newPlan(h, now);
      expect(screen.queryByText("That's too soon for votes. Pick another closing time.")).toBeNull();
      fireEvent.click(screen.getByTestId("new-plan-next"));
      await waitFor(() => expect(router.replace).toHaveBeenCalled());
      expect(Date.parse(created(h).deadline)).toBeGreaterThan(now.getTime() + 10 * 60_000);
    });
  }
});

describe("M7: only people the server will accept are offered", () => {
  async function withPastPerson() {
    const h = await planHarness();
    h.api.name(PAST, "Zawadi");
    await mk(h, [PAST]);
    return h;
  }

  it("New plan leaves out a person from a recent plan who does not follow me", async () => {
    const h = await withPastPerson();
    await newPlan(h);
    fireEvent.click(screen.getByTestId("pick-crew"));
    await find("pick-none");
    await waitFor(() => expect(h.api.calls.some((c) => c.path === "/me/followers")).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId(`recent-${PAST}`)).toBeNull();
  });

  it("New plan offers that person once they follow me", async () => {
    const h = await withPastPerson();
    h.api.setFollowers([PAST]);
    await newPlan(h);
    fireEvent.click(screen.getByTestId("pick-crew"));
    expect((await find(`recent-${PAST}`)).textContent).toContain("Zawadi");
  });

  it("the add sheet offers crew members and leaves out the stranger", async () => {
    const h = await withPastPerson();
    env.params = { planId: await mk(h, []) };
    render(h.wrap(<PlanMembersScreen />));
    fireEvent.click(await find("add-people"));
    await find(`cand-${WANJIRU}`);
    expect(screen.queryByTestId(`cand-${PAST}`)).toBeNull();
  });

  it("a refusal is said on the sheet itself", async () => {
    const h = await planHarness();
    h.api.refuseInvite(OTIENO);
    env.params = { planId: await mk(h, []) };
    render(h.wrap(<PlanMembersScreen />));
    fireEvent.click(await find("add-people"));
    fireEvent.click(await find(`cand-${OTIENO}`));
    fireEvent.click(screen.getByTestId("add-picked"));
    expect((await find("add-error")).textContent).toContain("You can invite only people you know on Plansy.");
    expect(screen.getByTestId("add-picked")).toBeTruthy();
    expect(h.api.plans.get(env.params.planId!)!.members.map((m) => m.userId)).toEqual([ME]);
  });
});

describe("M8: Tilly's picks are not promised", () => {
  it("New plan has no switch for them and sends them off, as the web does", async () => {
    const h = await planHarness();
    await newPlan(h);
    expect(document.body.textContent).not.toMatch(/Tilly adds/);
    fireEvent.click(screen.getByTestId("new-plan-next"));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(created(h).settings.tillyPicks).toBe(false);
  });

  it("the pitch page of an older plan with picks on says nothing about picks to come", async () => {
    const h = await planHarness();
    env.params = { planId: await mk(h, [WANJIRU]) };
    render(h.wrap(<PlanPitchScreen />));
    await find("pitch-search");
    expect(document.body.textContent).not.toMatch(/Tilly adds|Tilly's picks/);
  });
});

describe("M10: saving a group as a crew is not promised", () => {
  it("the Crews tab", async () => {
    const h = await planHarness();
    h.api.dropCrews();
    env.params = { tab: "crews" };
    render(h.wrap(<PlansScreen />));
    fireEvent.click(await screen.findByText("Crews"));
    await screen.findByText(/No crews yet\./);
    expect(document.body.textContent).not.toMatch(/save them|as a crew/i);
  });

  it("Who's coming on New plan", async () => {
    const h = await planHarness();
    h.api.dropCrews();
    await newPlan(h);
    fireEvent.click(screen.getByTestId("pick-crew"));
    await screen.findByText(/No crews yet\./);
    expect(document.body.textContent).not.toMatch(/save this group|as a crew/i);
  });
});
