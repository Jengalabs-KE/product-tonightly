// Private needs, the called-off result page and the time card (pwalk10 M1, M5, M9). Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, dayOf, isoAt } from "../logic/time";
import { Linking } from "react-native";
import { router } from "@/src/shell/__tests__/setup";
import { PlanBookingScreen } from "../screens/Booking";
import { PlanScreen } from "../screens/PlanHome";
import { PlanResultScreen } from "../screens/Result";
import { CREW_ID, ME, OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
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
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));

vi.setConfig({ testTimeout: 20_000 });

const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);

async function seed() {
  const h = await planHarness();
  const day = addDays(dayOf(new Date()), 7);
  const window = { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) };
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: window, memberIds: [WANJIRU, OTIENO] } });
  const planId = r.plan.id;
  h.api.as(WANJIRU).join(planId);
  h.api.as(OTIENO).join(planId);
  env.params = { planId };
  return { h, planId };
}

beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
});
afterEach(() => cleanup());

describe("private needs opened a second time (M1)", () => {
  it("shows what was saved, and saving one more thing keeps the rest", async () => {
    const { h, planId } = await seed();
    render(h.wrap(<PlanScreen />));
    const puts = () => h.api.writes(`/plans/${planId}/needs`);

    fireEvent.click(await find("needs"));
    await find("needs-form");
    fireEvent.click(screen.getByText("KSh 2,500"));
    fireEvent.click(screen.getByText("No alcohol tonight"));
    fireEvent.click(id("needs-save"));
    await waitFor(() => expect(screen.queryByTestId("needs-form")).toBeNull());

    fireEvent.click(id("needs"));
    await find("needs-form");
    fireEvent.change(screen.getByPlaceholderText("No karaoke"), { target: { value: "No rooftops" } });
    fireEvent.click(id("needs-save"));
    await waitFor(() => expect(puts()).toHaveLength(2));
    expect(puts()[1]!.body).toMatchObject({ budgetCapMinor: 250_000, notTonight: ["No alcohol tonight", "No rooftops"] });
  });
});

describe("the result page of a called-off plan (M5)", () => {
  it.each([["organiser", "You called this plan off."], ["friend", "The organiser called this plan off."]] as const)("says Called off with no dead button (%s, %s)", async (who, words) => {
    const { h, planId } = await seed();
    await h.client.call("cancelPlan", { params: { planId } });
    if (who === "friend") {
      const p = h.api.plans.get(planId)!;
      p.members.find((m) => m.userId === ME)!.role = "member";
      p.members.find((m) => m.userId === WANJIRU)!.role = "organiser";
    }
    render(h.wrap(<PlanResultScreen />));
    expect((await find("headline")).textContent).toBe("Called off");
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.queryByTestId("reopen")).toBeNull();
    expect(screen.queryByText(/No winner yet|open the plan again/i)).toBeNull();
  });

  it("a plan called off after it was decided offers no booking and does not say It's on", async () => {
    const { h, planId } = await seed();
    h.api.as(ME).pitch(planId, PLACES[0]!.id);
    h.api.lock(planId);
    await h.client.call("cancelPlan", { params: { planId } });
    render(h.wrap(<PlanResultScreen />));
    expect((await find("headline")).textContent).toBe("Called off");
    expect(screen.queryByTestId("book-self")).toBeNull();
    expect(screen.queryByTestId("book-tilly")).toBeNull();
    expect(screen.queryByTestId("winner")).toBeNull();
  });
});

describe("the time card (M9)", () => {
  it("one answer of three is not 'most of you', and no answer is not 'not free'", async () => {
    const { h, planId } = await seed();
    h.api.as(ME).works(planId);
    render(h.wrap(<PlanScreen />));
    const card = await find("time-best");
    expect(card.textContent).not.toContain("Most of you");
    expect(card.textContent).not.toContain("not free");
    expect(card.textContent).toContain("1 free · 2 haven't answered");
  });

  it("two of three is most of you; the third is waiting", async () => {
    const { h, planId } = await seed();
    h.api.as(ME).works(planId);
    h.api.as(WANJIRU).works(planId);
    render(h.wrap(<PlanScreen />));
    const card = await find("time-best");
    expect(card.textContent).toContain("Most of you are free");
    expect(card.textContent).toContain("2 free · 1 hasn't answered");
  });

  it("someone who answered with another time is not free then", async () => {
    const { h, planId } = await seed();
    h.api.as(ME).works(planId);
    h.api.as(WANJIRU).works(planId);
    h.api.plans.get(planId)!.availability.set(OTIENO, { answer: "other_time", ranges: [{ start: isoAt(addDays(dayOf(new Date()), 7), 12 * 60), end: isoAt(addDays(dayOf(new Date()), 7), 13 * 60) }] });
    render(h.wrap(<PlanScreen />));
    const card = await find("time-best");
    expect(card.textContent).toContain("2 free · 1 not free then");
    expect(card.textContent).not.toContain("answered");
  });
});

/** A plan decided on the first place. */
async function lockedOn() {
  const { h, planId } = await seed();
  const pitch = h.api.as(ME).pitch(planId, PLACES[0]!.id);
  h.api.as(ME).vote(planId, pitch, "in");
  h.api.lock(planId);
  return { h, planId, row: h.api.plans.get(planId)!.pitches.find((p) => p.id === pitch)! };
}

describe("pwfix31: result and booking", () => {
  it("a plan still in its first vote never says voting is open again", async () => {
    const { h, planId } = await seed();
    h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    render(h.wrap(<PlanResultScreen />));
    expect((await find("headline")).textContent).toBe("Still voting.");
    expect(screen.queryByText(/again/i)).toBeNull();
    expect(screen.getByText(/^The crew is still voting/).textContent).toContain("Your vote counts.");
  });

  it("the winner's own warning is shown when the result has no scores", async () => {
    const { h, row } = await lockedOn();
    row.flags = ["Opening hours not confirmed"];
    render(h.wrap(<PlanResultScreen />));
    expect((await find("winner-flags")).textContent).toContain("Opening hours not confirmed");
  });

  it("the result shows the address, Directions and opens the place page", async () => {
    const { h } = await lockedOn();
    const place = PLACES[0]! as { address?: string };
    place.address = "1 Made-up Road";
    const open = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    render(h.wrap(<PlanResultScreen />));
    expect(await screen.findByText("1 Made-up Road")).toBeTruthy();
    fireEvent.click(id("directions"));
    expect(open).toHaveBeenCalledWith("https://www.openstreetmap.org/directions?to=-1.26%2C36.8");
    fireEvent.click(id("see-place"));
    expect(router.push).toHaveBeenCalledWith(`/place/${PLACES[0]!.id}`);
    delete place.address;
    open.mockRestore();
  });

  it("a closed place offers no message or call, warns, and can still be saved", async () => {
    const { h, planId, row } = await lockedOn();
    row.shut = "closed_temporarily";
    render(h.wrap(<PlanBookingScreen />));
    expect((await find("place-closed")).textContent).toContain("closed for now");
    expect(screen.queryByTestId("request-text")).toBeNull();
    expect(screen.queryByTestId("message-venue")).toBeNull();
    expect(screen.queryByTestId("call-venue")).toBeNull();
    expect(screen.queryByTestId("send-request")).toBeNull();
    fireEvent.click(id("save-booked"));
    expect((await find("booked")).textContent).toBe("You're booked.");
    expect(h.api.plans.get(planId)).toBeTruthy();
  });

  it("from the result of a closed place, saving goes to the booking page, not a message sheet", async () => {
    const { h, planId, row } = await lockedOn();
    row.shut = "closed_temporarily";
    render(h.wrap(<PlanResultScreen />));
    fireEvent.click(await find("book-self"));
    expect(router.push).toHaveBeenCalledWith(`/plan/${planId}/booking`);
  });
});
