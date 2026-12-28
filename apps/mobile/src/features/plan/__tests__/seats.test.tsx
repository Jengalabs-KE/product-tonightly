// "Most people" and the line (plan/17 T36) and "Hide votes until the vote closes" (T39) on the
// phone's Who's coming screen. Every name here is made up.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, dayOf, isoAt } from "../logic/time";
import { lineWords, parseLimit, raiseTo, seatsLine } from "../logic/seats";
import { PlanMembersScreen } from "../screens/Members";
import { CREW_ID, ME, OTIENO, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";

const env = vi.hoisted(() => ({ params: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => env.params, useFocusEffect: () => undefined, usePathname: () => "/", Stack: Object.assign(() => null, { Screen: () => null }) };
});
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));

beforeEach(() => { env.params = {}; });
afterEach(() => cleanup());

async function seeded(h: Awaited<ReturnType<typeof planHarness>>) {
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(r.plan.id);
  return r.plan.id;
}

describe("the words", () => {
  it("say the counts, the place in line and the raise", () => {
    const s = { limit: 8, going: 8, waiting: 2, you: null, line: null };
    expect(seatsLine(s)).toBe("8 of 8 going · 2 waiting");
    expect(seatsLine({ ...s, limit: null, waiting: 0 })).toBe("8 going");
    expect(lineWords(1)).toBe("First in line");
    expect(raiseTo(s)).toBe(10);
    expect(raiseTo({ ...s, limit: 39 })).toBeNull();
    expect(parseLimit("8")).toBe(8);
    expect(parseLimit("0")).toBeNull();
    expect(parseLimit("41")).toBeNull();
    expect(parseLimit("eight")).toBeNull();
  });
});

describe("Who's coming", () => {
  it("lets the organiser set most people, see the line and raise the limit; and the hide-votes switch", async () => {
    const h = await planHarness();
    const planId = await seeded(h);
    h.api.queue(planId, OTIENO);
    env.params = { planId };
    render(h.wrap(<PlanMembersScreen />));
    fireEvent.change(await screen.findByTestId("seat-limit"), { target: { value: "2" } });
    fireEvent.click(screen.getByTestId("set-seat-limit"));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}`).map((c) => c.body)).toContainEqual({ seatLimit: 2 }));
    expect((await screen.findByTestId("seat-line")).textContent).toContain("First in line");
    fireEvent.click(await screen.findByTestId("raise-limit"));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}`).map((c) => c.body)).toContainEqual({ seatLimit: 3 }));
    // GD-10: counts come after your own vote, the organiser's too, so neither note may promise them sooner.
    expect(screen.getByTestId("hide-votes").textContent).toContain("People see the counts once they've voted.");
    fireEvent.click(screen.getByRole("switch", { name: "Hide votes until the vote closes" }));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}`).map((c) => c.body)).toContainEqual({ settings: { hideVotes: true } }));
    cleanup();
    h.api.plans.get(planId)!.settings.hideVotes = true;
    render(h.wrap(<PlanMembersScreen />));
    await waitFor(() => expect(screen.getByTestId("hide-votes").textContent).toContain("The crew sees no counts until the vote closes. You see them once you've voted."));
  });

  it("shows someone waiting their place, and lets them take a seat offered", async () => {
    const h = await planHarness();
    const planId = await seeded(h);
    h.api.queue(planId, OTIENO);
    h.api.queue(planId, ME, new Date(Date.now() + 3600_000).toISOString());
    const row = h.api.plans.get(planId)!;
    row.seatLimit = 2;
    // Here Wanjiru organises and Amani (signed in) is a member waiting in line.
    const wanjiru = row.members.find((m) => m.userId === WANJIRU)!;
    const me = row.members.find((m) => m.userId === ME)!;
    wanjiru.role = "organiser";
    me.role = "member";
    row.members = [wanjiru, ...row.members.filter((m) => m !== wanjiru)];
    env.params = { planId };
    render(h.wrap(<PlanMembersScreen />));
    expect(await screen.findByText(/A seat came free/)).toBeTruthy();
    expect(screen.queryByTestId("seat-line")).toBeNull();
    fireEvent.click(screen.getByTestId("take-seat"));
    await waitFor(() => expect(h.api.writes(`/plans/${planId}/seat`)).toHaveLength(1));
  });
});
