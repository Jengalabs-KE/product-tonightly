/**
 * pxbookwords: with the booking switch off nothing is asked of any venue from here, so no screen may say
 * that Tilly asks, sends or books, or that a request went. With it on, the words are as they were.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TIERS } from "@tonightly/contracts";
import { ShellProvider } from "@/src/shell/Shell";
import { FreedAlertRow } from "../../alerts/FreedAlert";
import { PlanDirectionsScreen } from "../../night/screens/Night";
import { BookSheet } from "../../place/sheets";
import { TillyLimitSheet } from "../../plus";
import { FiltersSheet } from "../../search/SearchScreen";
import { EMPTY } from "../../search/model";
import { BookingSheetHost, closeBookingSheet, openBookingSheet, type BookingItem } from "../booking";
import { localBookings } from "../data/booking";
import { BookingPortProvider, LiveBookingPort } from "../data/bookingPort";
import { forgetPlanMemory } from "../data/usePlan";
import { addDays, dayOf, isoAt } from "../logic/time";
import { router } from "@/src/shell/__tests__/setup";
import { PlanBookingScreen } from "../screens/Booking";
import { PlanResultScreen } from "../screens/Result";
import { OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";

const env = vi.hoisted(() => ({ params: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r, useRouter: () => r, useLocalSearchParams: () => env.params, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]),
    usePathname: () => "/", Stack: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), getCurrentPositionAsync: vi.fn(), Accuracy: { Balanced: 3 } }));
vi.mock("expo-notifications", () => ({
  requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getPermissionsAsync: vi.fn(async () => ({ granted: true })),
  getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }), scheduleNotificationAsync: vi.fn(),
  cancelScheduledNotificationAsync: vi.fn(), SchedulableTriggerInputTypes: { DATE: "date" },
}));

vi.setConfig({ testTimeout: 30_000 });
afterEach(() => {
  act(() => closeBookingSheet());
  cleanup();
  vi.unstubAllGlobals();
});

/** The promise, in any wording: Tilly (or "I", "we") asking, sending or booking, or a request that went. */
const PROMISE = new RegExp(
  [
    String.raw`\btilly\b[^.!?,|]{0,30}\b(asks?|sends?|books?|holds?|reserves?|messages?)\b`,
    String.raw`\b(i|we|she)('ll| will| can)? (ask|send|book|message|hold|reserve)\b(?! if you got home)`,
    // Anyone else that books or sends for the person.
    String.raw`\b(the plan|plansy|the app)('ll| will| can)? (asks?|sends?|books?|holds?|reserves?|messages?)\b`,
    String.raw`\b(request|ask)\b[^.!?|]{0,20}\bsent\b`, String.raw`\bsend request\b`, String.raw`\bit's sent\b`,
    String.raw`\bwant me to\b`, String.raw`\bbook it, tilly\b`, String.raw`\bbook by tap\b`, String.raw`\bbook in the app\b`,
    String.raw`\bwithout your tap\b`, String.raw`\bhasn't joined\b`, String.raw`\bwaiting for (the venue|their reply)\b`,
  ].join("|"),
  "i",
);

/** Everything a person reads or hears on the screen. */
function shown(): string {
  const out: string[] = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) out.push(walk.currentNode.textContent ?? "");
  document.body.querySelectorAll("[aria-label]").forEach((e) => out.push(e.getAttribute("aria-label")!));
  return out.join(" | ");
}

/** A friend's build: the switch off, no test mode. "On": a port that is live, as the switch makes it. */
const port = (on: boolean) => ({ ...localBookings({ optedIn: () => on, testMode: false }), live: on });

async function app(on: boolean) {
  forgetPlanMemory();
  const h = await planHarness({ bookings: port(on) });
  vi.stubGlobal("fetch", h.api.fetch);
  /** Inside the app's own booking provider. */
  const open = (ui: ReactNode) => {
    cleanup();
    forgetPlanMemory();
    // The server's bookings around the port above, which stands where the switch's choice stands.
    render(h.wrap(<ShellProvider deps={h.deps}><LiveBookingPort on={false}>{ui}</LiveBookingPort></ShellProvider>));
  };
  return { h, open };
}

const venue = (over: Record<string, unknown> = {}) => ({
  id: "aaaaaaaa-bbbb-4ccc-8ddd-000000000001", name: "Test Grill", category: "food", whatsapp: "+254700000001", phone: "+254700000002",
  website: null, instagram: null, groupCapacity: 8, bookingMethod: "whatsapp", ...over,
}) as never;
const KINDS = [["marked for WhatsApp", {}], ["with only a phone number", { whatsapp: null }], ["with no number", { whatsapp: null, phone: null }]] as const;

const sheetItem = (over: Record<string, unknown>, extra: Partial<BookingItem> = {}): BookingItem =>
  ({ from: "place", venue: "Test Grill", placeId: "aaaaaaaa-bbbb-4ccc-8ddd-000000000001", place: venue(over), onPlan: () => undefined, ...extra });

const planItem = (organiser = true) => {
  const day = addDays(dayOf(new Date()), 7);
  return { plan: { id: "plan-1", pitchId: "pitch-1", decision: null, organiser, day, window: { start: isoAt(day, 19 * 60), end: isoAt(day, 22 * 60) }, size: 3, name: "Amani" } };
};

async function sheet(on: boolean, over: Record<string, unknown>, extra: Partial<BookingItem> = {}) {
  const a = await app(on);
  a.open(<BookingSheetHost />);
  act(() => openBookingSheet(sheetItem(over, extra)));
  await screen.findByTestId("plan-booking");
  await act(() => Promise.resolve());
  return a;
}

/** A plan of three, voting or decided on the first place. */
async function plan(on: boolean, stage: "voting" | "decided") {
  const a = await app(on);
  const day = addDays(dayOf(new Date()), 7);
  const { plan } = await a.h.client.call("createPlan", { body: { mode: "open", occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  a.h.api.as(WANJIRU).join(plan.id);
  a.h.api.as(OTIENO).join(plan.id);
  const pitch = a.h.api.as(WANJIRU).pitch(plan.id, PLACES[0]!.id);
  a.h.api.as(WANJIRU).vote(plan.id, pitch, "in");
  a.h.api.as(OTIENO).vote(plan.id, pitch, "in");
  if (stage === "decided") a.h.api.lock(plan.id);
  env.params = { planId: plan.id };
  const asked = () => a.h.api.booked(plan.id, { placeId: PLACES[0]!.id, slot: isoAt(day, 20 * 60), state: "handed_off", confirmedSlot: null });
  return { ...a, planId: plan.id, pitch, asked };
}

describe("switch off: each screen of the walk, without the promise", () => {
  it.each(KINDS)("the booking panel from a place page, a venue %s", async (_k, over) => {
    await sheet(false, over);
    expect(shown()).not.toMatch(PROMISE);
  });

  it.each(KINDS)("the place page's own booking sheet, a venue %s", async (_k, over) => {
    const a = await app(false);
    a.open(<BookSheet open onClose={() => undefined} onPlan={() => undefined} place={venue(over)} />);
    expect(screen.getByText("Start a plan: your crew votes, then you call or message the place yourselves.")).toBeTruthy();
    expect(shown()).not.toMatch(PROMISE);
  });

  it.each(KINDS)("the panel of a decided plan, a venue %s", async (_k, over) => {
    await sheet(false, over, planItem());
    expect(shown()).not.toMatch(PROMISE);
    expect(screen.queryByTestId("send-request")).toBeNull();
    expect(screen.queryByTestId("refusal")).toBeNull();
  });

  it("offers a website on the book sheet only when the API sent one (pxl6r: only a checked one is sent)", async () => {
    const a = await app(false);
    a.open(<BookSheet open onClose={() => undefined} onPlan={() => undefined} place={venue({ website: "https://venue.example/grill" } as never)} />);
    expect(screen.getByText("Open their website")).toBeTruthy();
    cleanup();
    a.open(<BookSheet open onClose={() => undefined} onPlan={() => undefined} place={venue({ website: null } as never)} />);
    expect(screen.queryByText("Open their website")).toBeNull();
  });

  it.each([["nothing at all", {}], ["only a website", { website: "https://venue.example/grill" }]] as const)("no plan yet, a place with no number and %s: nobody is told to call or message", async (_k, over) => {
    await sheet(false, { whatsapp: null, phone: null, ...over });
    expect(screen.getByText("We don't have a number for Test Grill. Walk in, or ask them another way.")).toBeTruthy();
    expect(shown()).not.toMatch(/\bcall(ing)?\b|\bmessage\b/i);
    expect(screen.getByRole("button", { name: "Plan this with friends" })).toBeTruthy();
    expect(screen.queryByTestId("save-booked")).toBeNull();
  });

  it("says who does the asking, and keeps the person's own WhatsApp and the call", async () => {
    await sheet(false, {}, planItem());
    expect(screen.getByText("Your plan is decided. Call or message Test Grill yourself, then tap how it went.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Message them on WhatsApp" })).toBeTruthy();
    await sheet(false, { whatsapp: null }, planItem());
    expect(screen.getByRole("button", { name: "Call them" })).toBeTruthy();
    expect(screen.getByText("+254700000002")).toBeTruthy();
  });

  it("a friend who is not the organiser", async () => {
    await sheet(false, {}, planItem(false));
    expect(screen.getByText("The organiser calls or messages the place. Once they save the answer, you'll see it here.")).toBeTruthy();
    expect(shown()).not.toMatch(PROMISE);
  });

  it("a plan still voting, at its booking step", async () => {
    const a = await plan(false, "voting");
    a.open(<PlanBookingScreen />);
    await screen.findByText("There's nothing to book yet. Once your crew has decided, the organiser calls or messages the place.");
    expect(shown()).not.toMatch(PROMISE);
  });

  it("a decided plan taken to the end: result, booking step, message, their yes", async () => {
    const a = await plan(false, "decided");
    a.open(<PlanResultScreen />);
    await screen.findByTestId("book-self");
    expect(screen.queryByTestId("book-tilly")).toBeNull();
    expect(shown()).not.toMatch(PROMISE);
    a.open(<PlanBookingScreen />);
    await screen.findByTestId("request-text");
    expect(screen.getByText("Send this from your WhatsApp. It's written for you:")).toBeTruthy();
    expect(shown()).not.toMatch(PROMISE);
    fireEvent.click(screen.getByTestId("message-venue"));
    fireEvent.click(await screen.findByTestId("they-said-yes"));
    await screen.findByTestId("booked");
    expect(shown()).not.toMatch(PROMISE);
  });

  it("a friend at the booking step of a decided plan", async () => {
    const a = await plan(false, "decided");
    a.h.api.asFriendOf(a.planId, WANJIRU);
    a.open(<PlanBookingScreen />);
    await screen.findByText("The organiser calls or messages the place. Once they save the answer, you'll see it here.");
    expect(shown()).not.toMatch(PROMISE);
  });

  it("a table asked for and not answered is not called a sent request, on any screen", async () => {
    const a = await plan(false, "decided");
    a.asked();
    a.open(<PlanDirectionsScreen />);
    await screen.findByText("Not booked yet. The venue hasn't said yes.");
    expect(shown()).not.toMatch(PROMISE);
    a.open(<PlanBookingScreen />);
    await screen.findByTestId("ask");
    expect(shown()).not.toMatch(PROMISE);
    a.open(<PlanResultScreen />);
    await screen.findByTestId("see-booking");
    expect(shown()).not.toMatch(PROMISE);
  });

  it("their own booking taken back is not called a request", async () => {
    const a = await plan(false, "decided");
    a.h.api.booked(a.planId, { placeId: PLACES[0]!.id, slot: isoAt(addDays(dayOf(new Date()), 7), 20 * 60), state: "cancelled_by_user" });
    a.h.api.plans.get(a.planId)!.status = "locked";
    a.open(<PlanBookingScreen />);
    expect((await screen.findByTestId("replan")).textContent).toContain("The booking was cancelled.");
    expect(shown()).not.toMatch(PROMISE);
  });

  it("the table alert, the search filter and the limit sheet", async () => {
    const a = await app(false);
    a.open(<FreedAlertRow target={{ kind: "table", placeId: PLACES[0]!.id }} name="Test Grill" />);
    await screen.findByText("Alerts only. We don't book for you.");
    expect(shown()).not.toMatch(PROMISE);
    a.open(<FiltersSheet value={EMPTY} onClose={() => undefined} onApply={() => undefined} />);
    expect(screen.getByText("Takes bookings")).toBeTruthy();
    expect(shown()).not.toMatch(PROMISE);
    a.open(<TillyLimitSheet open onClose={() => undefined} perDay={5} t={TIERS} />);
    expect(screen.getByText("Tilly answers again from midnight. Your plans keep working: voting, deciding and inviting don't use asks.")).toBeTruthy();
    expect(shown().replace("Tilly answers again", "")).not.toMatch(PROMISE);
  });
});

describe("switch on: today's words", () => {
  it("the panel with no plan", async () => {
    await sheet(true, {});
    expect(screen.getByText("How the ask is sent")).toBeTruthy();
    expect(screen.getByText("Tilly asks Test Grill for you once your crew has decided. Start a plan with friends and she'll take it from there.")).toBeTruthy();
    expect(screen.getByText("Start a plan: your crew votes, and Tilly asks the venue for the table when it's decided.")).toBeTruthy();
  });

  it("the place page's own booking sheet", async () => {
    const a = await app(true);
    a.open(<BookSheet open onClose={() => undefined} onPlan={() => undefined} place={venue()} />);
    expect(screen.getByText("Start a plan: your crew votes, and Tilly asks the venue for the table when it's decided.")).toBeTruthy();
  });

  it("the panel of a decided plan: Tilly sends, or says why she can't", async () => {
    await sheet(true, {}, planItem());
    expect(screen.getByText("Tilly sends it on WhatsApp to Test Grill")).toBeTruthy();
    expect(screen.getByTestId("send-request")).toBeTruthy();
    await sheet(true, { whatsapp: null }, planItem());
    expect(screen.getByText("Call Test Grill")).toBeTruthy();
  });

  it("a friend who is not the organiser", async () => {
    await sheet(true, {}, planItem(false));
    expect(screen.getByText("The organiser books the table. You'll see it here as soon as it's sent.")).toBeTruthy();
  });

  it("the result and the booking step of a decided plan", async () => {
    const a = await plan(true, "decided");
    a.open(<PlanResultScreen />);
    await screen.findByTestId("book-tilly");
    expect(shown()).toContain("I'll show you every detail before anything is sent.");
    a.open(<PlanBookingScreen />);
    await screen.findByTestId("send-request");
    expect(shown()).toContain("I'll send them this on WhatsApp:");
  });

  it("the night's card and a booking taken back", async () => {
    const a = await plan(true, "decided");
    a.asked();
    a.open(<PlanDirectionsScreen />);
    await screen.findByText("Not booked yet. The venue hasn't said yes.");
    a.h.api.plans.get(a.planId)!.bookings!.at(-1)!.state = "withdrawn";
    a.h.api.plans.get(a.planId)!.status = "locked";
    a.open(<PlanBookingScreen />);
    expect((await screen.findByTestId("replan")).textContent).toContain("The request was cancelled.");
  });

  it("the table alert, the search filter and the limit sheet", async () => {
    const a = await app(true);
    a.open(<FreedAlertRow target={{ kind: "table", placeId: PLACES[0]!.id }} name="Test Grill" />);
    await screen.findByText("Alerts only. We never book without your tap.");
    a.open(<FiltersSheet value={EMPTY} onClose={() => undefined} onApply={() => undefined} />);
    expect(screen.getByText("Can book in the app")).toBeTruthy();
    a.open(<TillyLimitSheet open onClose={() => undefined} perDay={5} t={TIERS} />);
    expect(screen.getByText("Tilly answers again from midnight. Your plans keep working: voting, deciding, inviting and Book by tap don't use asks.")).toBeTruthy();
  });
});

it("switch on: the voting plan, a place with no number, Tilly's booking to cancel, and the line after a call", async () => {
  const voting = await plan(true, "voting");
  voting.open(<PlanBookingScreen />);
  await screen.findByText("There's nothing to book yet. The plan books once the Huddle has a winner.");

  await sheet(true, { whatsapp: null, phone: null }, planItem());
  expect(screen.getByText("We can't book Test Grill through Plansy yet. Call them or message them yourself.")).toBeTruthy();
  expect(screen.getByText("We don't have a way to book this place yet. Try calling on the day, or plan with friends and pick another spot.")).toBeTruthy();
  expect(screen.queryByTestId("save-booked")).toBeNull();

  await sheet(true, { whatsapp: null }, { name: "Amani" });
  vi.stubGlobal("open", vi.fn());
  fireEvent.click(screen.getByRole("button", { name: "Call them" }));
  expect(await screen.findByText("When they answer, tap how it went so your crew knows.")).toBeTruthy();

  const a = await plan(true, "decided");
  a.h.api.booked(a.planId, { placeId: PLACES[0]!.id, slot: isoAt(addDays(dayOf(new Date()), 7), 20 * 60), route: "agent", state: "confirmed" });
  a.open(<PlanBookingScreen />);
  fireEvent.click(await screen.findByTestId("cancel-booking"));
  expect(await screen.findByTestId("cancel-confirm")).toBeTruthy();
  expect(shown()).toContain("I'll tell ");
});

describe("switch off: the lines the review found", () => {
  it("a table Tilly booked earlier: call them to cancel, with no button that can not work", async () => {
    const a = await plan(false, "decided");
    a.h.api.booked(a.planId, { placeId: PLACES[0]!.id, slot: isoAt(addDays(dayOf(new Date()), 7), 20 * 60), route: "agent", state: "confirmed" });
    a.open(<PlanBookingScreen />);
    fireEvent.click(await screen.findByTestId("cancel-booking"));
    expect(await screen.findByText(`Call ${PLACES[0]!.name} to cancel it.`)).toBeTruthy();
    expect(screen.queryByTestId("cancel-confirm")).toBeNull();
    expect(screen.getByRole("button", { name: "Keep it" })).toBeTruthy();
    expect(shown()).not.toMatch(PROMISE);
  });

  it("with no plan, no line says that the crew will know", async () => {
    await sheet(false, { whatsapp: null }, { name: "Amani" });
    vi.stubGlobal("open", vi.fn());
    fireEvent.click(screen.getByRole("button", { name: "Call them" }));
    await screen.findByTestId("they-said-yes");
    expect(shown()).not.toContain("so your crew knows");
    await sheet(false, { whatsapp: null }, { plan: { ...planItem().plan, id: "bbbbbbbb-cccc-4ddd-8eee-000000000001" } });
    fireEvent.click(screen.getByRole("button", { name: "Call them" }));
    expect(await screen.findByText("When they answer, tap how it went so your crew knows.")).toBeTruthy();
  });
});

// Branches that were right and had no test.
describe("switch off: the person's own booking against Tilly's", () => {
  const slot = () => isoAt(addDays(dayOf(new Date()), 7), 20 * 60);

  it("their own that waits for the organiser's OK says so on the night's card", async () => {
    const a = await plan(false, "decided");
    a.h.api.booked(a.planId, { placeId: PLACES[0]!.id, slot: slot(), state: "draft", approvalNeeded: { reasons: ["party_size"] } });
    a.open(<PlanDirectionsScreen />);
    await screen.findByText("Not booked yet. It waits for the organiser's OK.");
  });

  it("Tilly's request keeps its words on the night's card", async () => {
    const a = await plan(false, "decided");
    a.h.api.booked(a.planId, { placeId: PLACES[0]!.id, slot: slot(), route: "agent", state: "sent" });
    a.open(<PlanDirectionsScreen />);
    await screen.findByText("Booking request sent. Waiting for the venue.");
  });

  it("Tilly's request that was taken back keeps its words", async () => {
    const a = await plan(false, "decided");
    a.h.api.booked(a.planId, { placeId: PLACES[0]!.id, slot: slot(), route: "agent", state: "withdrawn" });
    a.h.api.plans.get(a.planId)!.status = "locked";
    a.open(<PlanBookingScreen />);
    expect((await screen.findByTestId("replan")).textContent).toContain("The request was cancelled.");
  });
});

const PLACE_KINDS = [
  { kind: "both numbers", whatsapp: "+254700000001", phone: "+254700000002", website: null,
    line: (p: string) => `Book a table for 3 at ${p}. I've written the message and the call script for you.`, call: "message-venue" },
  { kind: "only a phone", whatsapp: null, phone: "+254700000002", website: null,
    line: (p: string) => `Book a table for 3 at ${p}. I've written the call script for you.`, call: "call-venue" },
  { kind: "only a website", whatsapp: null, phone: null, website: "https://example.com",
    line: (p: string) => `Book a table for 3 at ${p}. We don't have a number for them, so try their website.`, call: null },
  { kind: "nothing", whatsapp: null, phone: null, website: null,
    line: (p: string) => `We don't have a number for ${p}. Walk in, or ask them another way.`, call: null },
] as const;

describe.each(PLACE_KINDS)("switch off: a decided place with $kind, from the result to a saved table", ({ whatsapp, phone, website, line, call }) => {
  const place = PLACES[0]!;
  beforeEach(() => {
    place.contact = { whatsapp, phone, website };
    vi.stubGlobal("open", vi.fn());
  });
  afterEach(() => {
    delete place.contact;
  });
  const ADVICE = /plan with friends/i;

  it("as the organiser, then as a friend who sees the table", async () => {
    const a = await plan(false, "decided");
    a.open(<PlanResultScreen />);
    expect(await screen.findByText(line(place.name))).toBeTruthy();
    expect(shown()).not.toMatch(ADVICE);
    fireEvent.click(screen.getByTestId("book-self"));
    await screen.findByTestId("plan-booking");
    if (call) {
      await screen.findByTestId(call);
      fireEvent.click(within(screen.getByTestId(call)).getByRole("button"));
      expect(screen.queryByTestId("save-booked")).toBeNull();
      expect(shown()).not.toMatch(PROMISE);
      await screen.findByTestId("they-said-yes");
      fireEvent.click(within(screen.getByTestId("they-said-yes")).getByRole("button"));
      await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/plan/${a.planId}/booking`));
    } else {
      await screen.findByTestId("save-booked");
      // The result behind the panel can say the same, so read the panel itself.
      expect(within(screen.getByTestId("cant-book")).getByText(`We don't have a number for ${place.name}. Walk in, or ask them another way.`)).toBeTruthy();
      expect(shown()).not.toMatch(ADVICE);
      expect(shown()).not.toMatch(PROMISE);
      expect(shown()).not.toContain("Call them");
      // In the panel, and on the result behind it.
      if (website) expect(within(screen.getByTestId("cant-book")).getByRole("button", { name: "Open their website" })).toBeTruthy();
      expect(screen.queryAllByTestId("reach-site")).toHaveLength(website ? 1 : 0);
      vi.mocked(router.push).mockClear();
      fireEvent.click(within(screen.getByTestId("save-booked")).getByRole("button"));
      expect(router.push).toHaveBeenCalledWith(`/plan/${a.planId}/booking`);
      act(() => closeBookingSheet());
      // The booking step: the same way on.
      a.open(<PlanBookingScreen />);
      expect(await screen.findByText(`We don't have a number for ${place.name}. Walk in, or ask them another way.`)).toBeTruthy();
      expect(shown()).not.toMatch(ADVICE);
      expect(shown()).not.toContain("runner-up");
      fireEvent.click(screen.getByTestId("save-booked"));
    }
    act(() => closeBookingSheet());
    a.open(<PlanBookingScreen />);
    await screen.findByTestId("booked");
    expect(a.h.api.plans.get(a.planId)!.status).toBe("booked");
    expect(shown()).not.toMatch(ADVICE);
    a.h.api.asFriendOf(a.planId, WANJIRU);
    a.open(<PlanResultScreen />);
    expect(await screen.findByText("You're booked.")).toBeTruthy();
    expect(shown()).not.toMatch(ADVICE);
    a.open(<PlanBookingScreen />);
    await screen.findByTestId("booked");
    expect(screen.getByText("The table is booked. See you there.")).toBeTruthy();
  });

  it("as a friend before anything is booked", async () => {
    const a = await plan(false, "decided");
    a.h.api.asFriendOf(a.planId, WANJIRU);
    a.open(<PlanResultScreen />);
    expect(await screen.findByText("The organiser books it. You'll see it here.")).toBeTruthy();
    expect(screen.queryByTestId("book-self")).toBeNull();
    expect(shown()).not.toMatch(ADVICE);
    a.open(<PlanBookingScreen />);
    expect(await screen.findByText("The organiser calls or messages the place. Once they save the answer, you'll see it here.")).toBeTruthy();
    expect(screen.queryByTestId("save-booked")).toBeNull();
    expect(shown()).not.toMatch(ADVICE);
  });
});

it("a test-mode build's tracker says that nothing was sent", async () => {
  const a = await plan(false, "decided");
  const bookings = localBookings({ seenAfterMs: 60_000 });
  const day = addDays(dayOf(new Date()), 7);
  await bookings.send(a.planId, a.pitch, { venue: "Test Grill", planDate: day, time: 20 * 60, window: null, partySize: 3, name: "Amani", notes: "" }, a.h.api.plans.get(a.planId)!.result!.lockedAt as string);
  cleanup();
  render(a.h.wrap(<ShellProvider deps={a.h.deps}><BookingPortProvider port={bookings}><PlanBookingScreen /></BookingPortProvider></ShellProvider>));
  expect(await screen.findByText("Test mode: nothing was sent.")).toBeTruthy();
});
