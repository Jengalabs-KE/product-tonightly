/** A thing to do on the phone: found on Explore, opened, and planned. All data is made up. */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { ThingsToDo } from "../../explore/components/ThingsToDo";
import { NewPlanScreen } from "../../plan/screens/NewPlan";
import { EVENT, PLACES, THING } from "../../plan/__tests__/fakePlanApi";
import { planHarness } from "../../plan/__tests__/harness";
import { ThingScreen } from "../ThingScreen";
import { listedLine, thingPrice } from "../words";
import { hookedUp } from "@/src/shell/__tests__/listening";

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

beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
});
afterEach(() => cleanup());

describe("a thing to do", () => {
  it("is listed on Explore, opens, and offers Plan this", async () => {
    const h = await planHarness();
    render(h.wrap(<ThingsToDo />));
    fireEvent.click(await screen.findByTestId(`thing-${THING.id}`));
    expect(router.push).toHaveBeenCalledWith(`/thing/${THING.id}`);
    cleanup();
    env.params = { activityId: THING.id };
    render(h.wrap(<ThingScreen />));
    const page = (await screen.findByTestId("thing")).textContent;
    expect(page).toContain("Price not stated");
    expect(page).toContain("Found on Made-up source");
    fireEvent.click(screen.getByTestId("plan-this"));
    expect(router.push).toHaveBeenCalledWith(`/crew/pick/new-plan?activityId=${THING.id}`);
  });

  it("can be pitched into an open plan, sending only its ID", async () => {
    const h = await planHarness();
    const { plan } = await h.client.call("createPlan", { body: { occasion: "drinks", planDate: "2027-02-05", proposedWindow: { start: "2027-02-05T19:00:00+03:00", end: "2027-02-05T22:00:00+03:00" } } });
    env.params = { activityId: THING.id };
    render(h.wrap(<ThingScreen />));
    fireEvent.click(await screen.findByTestId("pitch"));
    fireEvent.click(await screen.findByTestId(`pitch-to-${plan.id}`));
    await screen.findByText(/Pitched\. Your crew can vote on it now/);
    expect(h.api.writes(`/plans/${plan.id}/pitches`)[0]!.body).toEqual({ activityId: THING.id, source: "search" });
  });

  it("saves and unsaves signed in, sending only its ID", async () => {
    const h = await planHarness();
    env.params = { activityId: THING.id };
    render(h.wrap(<ThingScreen />));
    const save = await screen.findByTestId("save-thing");
    expect(save.textContent).toContain("Save");
    fireEvent.click(save);
    await waitFor(() => expect(screen.getByTestId("save-thing").textContent).toContain("Saved"));
    expect(h.api.writes("/me/saves")[0]!.body).toEqual({ activityId: THING.id });
    expect(await h.client.call("listSaves")).toMatchObject({ saves: [{ activityId: THING.id, placeId: null }] });
    fireEvent.click(screen.getByTestId("save-thing"));
    await waitFor(async () => expect((await h.client.call("listSaves")).saves).toEqual([]));
  });

  it("gives a screen reader the Save button's name, saved and not", async () => {
    const h = await planHarness();
    env.params = { activityId: THING.id };
    render(h.wrap(<ThingScreen />));
    fireEvent.click(await screen.findByRole("button", { name: `Save ${THING.title}` }));
    fireEvent.click(await screen.findByRole("button", { name: `Saved: ${THING.title}. Tap to unsave` }));
    await screen.findByRole("button", { name: `Save ${THING.title}` });
  });

  it("fills the heart and reads as pressed once saved", async () => {
    const h = await planHarness();
    env.params = { activityId: THING.id };
    render(h.wrap(<ThingScreen />));
    const save = await screen.findByTestId("save-thing");
    expect(save.getAttribute("aria-pressed")).toBe("false");
    expect(save.querySelector('[data-testid$="heart-regular"]')).toBeTruthy();
    fireEvent.click(save);
    await waitFor(() => expect(screen.getByTestId("save-thing").getAttribute("aria-pressed")).toBe("true"));
    expect(screen.getByTestId("save-thing").querySelector('[data-testid$="heart-fill"]')).toBeTruthy();
    fireEvent.click(screen.getByTestId("save-thing"));
    await waitFor(() => expect(screen.getByTestId("save-thing").getAttribute("aria-pressed")).toBe("false"));
  });

  it("says so when it is not listed", async () => {
    const h = await planHarness();
    env.params = { activityId: "00000000-0000-4000-8000-0000000000a2" };
    render(h.wrap(<ThingScreen />));
    await screen.findByText("That thing to do isn't listed.");
    expect(screen.queryByTestId("plan-this")).toBeNull();
  });

  it("starts a plan with it as the one card, in its part of the day", async () => {
    const h = await planHarness();
    env.params = { crewId: "pick", activityId: THING.id };
    render(h.wrap(<NewPlanScreen now={new Date("2027-02-05T03:00:00Z")} />));
    await screen.findByText(/Starting with Test Forest Walk/);
    await hookedUp();
    fireEvent.click(screen.getByTestId("occasion-brunch"));
    fireEvent.click(screen.getByTestId("new-plan-next"));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    const body = h.api.writes("/plans")[0]!.body as Record<string, unknown>;
    expect(body).toMatchObject({
      mode: "open",
      request: { planDate: "2027-02-05", window: { start: "2027-02-05T09:00:00+03:00", end: "2027-02-05T12:00:00+03:00" }, cards: [{ activityId: THING.id }] },
    });
    expect(body).not.toHaveProperty("title");
    expect(body).not.toHaveProperty("planDate");
    expect(body).not.toHaveProperty("proposedWindow");
  });

  it("a place's Plan this starts a plan with the place as the one card", async () => {
    const h = await planHarness();
    const place = PLACES[0]!;
    env.params = { crewId: "pick", placeId: place.id };
    render(h.wrap(<NewPlanScreen now={new Date("2027-02-05T03:00:00Z")} />));
    await screen.findByText(new RegExp(`Starting with ${place.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    fireEvent.click(screen.getByTestId("new-plan-next"));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    const body = h.api.writes("/plans")[0]!.body as Record<string, unknown>;
    expect(body).toMatchObject({ occasion: "dinner", request: { planDate: "2027-02-05", cards: [{ placeId: place.id }] } });
    expect(body).not.toHaveProperty("planDate");
  });

  it("an event's Plan this starts a plan with the event, at the event's own time", async () => {
    const h = await planHarness();
    env.params = { crewId: "pick", eventId: EVENT.id };
    render(h.wrap(<NewPlanScreen now={new Date("2027-02-05T03:00:00Z")} />));
    await screen.findByText(/Starting with Test Jazz Night/);
    expect(screen.getByTestId("event-time").textContent).toContain("Fri 19 Feb");
    await hookedUp();
    fireEvent.click(screen.getByTestId("new-plan-next"));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    const body = h.api.writes("/plans")[0]!.body as Record<string, unknown>;
    expect(body).toMatchObject({
      occasion: "event",
      request: { planDate: "2027-02-19", window: { start: "2027-02-19T17:00:00.000Z", end: "2027-02-19T20:00:00.000Z" }, cards: [{ eventId: EVENT.id }] },
    });
    expect(body).not.toHaveProperty("planDate");
  });

  it("an Ask's list starts a plan with each of its places and events", async () => {
    const h = await planHarness();
    const placeId = "0190c000-0000-7000-8000-000000000001";
    env.params = { crewId: "pick", cards: `place:${placeId},event:${EVENT.id},live:nope` };
    render(h.wrap(<NewPlanScreen now={new Date("2027-02-05T03:00:00Z")} />));
    await screen.findByText(/Starting with 2 pitches from your Ask/);
    fireEvent.click(screen.getByTestId("new-plan-next"));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    const body = h.api.writes("/plans")[0]!.body as Record<string, unknown>;
    expect(body).toMatchObject({ request: { planDate: "2027-02-05", cards: [{ placeId }, { eventId: EVENT.id }] } });
    expect(body).not.toHaveProperty("planDate");
  });

  it("dates a listing as a listing, never as a check, with the year when it is not this one", () => {
    const now = new Date("2026-12-23T12:00:00Z");
    expect(listedLine("2026-12-04T06:00:00Z", now)).toBe("Listed in our sources, 4 Dec");
    expect(listedLine("2025-12-04T06:00:00Z", now)).toBe("Listed in our sources, 4 Dec 2025");
    expect(listedLine(null, now)).toBeNull();
  });

  it("never reads a missing price as free", () => {
    expect(thingPrice({ priceMinMinor: null, priceMaxMinor: null, currency: null })).toBe("Price not stated");
    expect(thingPrice({ priceMinMinor: 0, priceMaxMinor: 0, currency: "KES" })).toBe("Free");
  });
});
