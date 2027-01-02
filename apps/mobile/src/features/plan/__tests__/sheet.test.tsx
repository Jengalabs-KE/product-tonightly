import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MADE_UP_VENUE, TEST_NO_BOOKING } from "@tonightly/contracts";
import { mkdirSync, writeFileSync } from "node:fs";
import { Linking } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { bookingItemFromOption, openBookFromOption, PickCard } from "../../ask/components/OptionCard";
import type { AskOption } from "../../ask/model/contract";
import { BookingSheetHost, closeBookingSheet, openBookingSheet, reasonsFor, type BookingItem } from "../booking";
import { BOOKING_RULES, insideDeskHours, placeReasons, queuedAt, routeFor, sendMoment, tillyBlock, tooClose } from "../booking/logic";
import { localBookings, type LocalBookings } from "../data/booking";
import type { Place } from "../logic/types";
import { PlanResultScreen } from "../screens/Result";
import { CREW_ID, OTIENO, PLACES, WANJIRU } from "./fakePlanApi";
import { planHarness } from "./harness";
import { addDays, dayOf, isoAt } from "../logic/time";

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
vi.mock("expo-contacts", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getContactsAsync: vi.fn(async () => ({ data: [] })), Fields: { PhoneNumbers: "phoneNumbers" } }));
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), getCurrentPositionAsync: vi.fn(), Accuracy: { Balanced: 3 } }));
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));

vi.setConfig({ testTimeout: 20_000 });

/** Friday 4 Dec 2026, 3:00pm in Nairobi. */
const FRIDAY_3PM = new Date("2026-12-04T12:00:00Z");
const FRIDAY = "2026-12-04";
const SATURDAY = "2026-12-05";
const MONDAY = "2026-12-07";

beforeEach(() => {
  vi.clearAllMocks();
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => {
  act(() => closeBookingSheet());
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function clockIs(d: Date) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(d);
}

/** A venue with made-up numbers (the fixtures' 0700 range), nothing real. */
function venue(over: Record<string, unknown> = {}): Place {
  return {
    id: "aaaaaaaa-bbbb-4ccc-8ddd-000000000001", name: "Test Grill", category: "food", whatsapp: "+254700000001", phone: "+254700000002",
    website: "https://venue.example/grill", instagram: "testgrill", groupCapacity: 8, bookingMethod: "whatsapp", status: "open", ...over,
  } as unknown as Place;
}

/** A plan of three. Its window runs 3:00pm to 11:00pm on its day unless the test says otherwise. */
const planFor = (over: { day?: string; window?: { start: string; end: string } | null; [k: string]: unknown } = {}) => {
  const day = over.day ?? FRIDAY;
  return { id: "plan-1", pitchId: "pitch-1", decision: null, organiser: true, day, window: { start: isoAt(day, 15 * 60), end: isoAt(day, 23 * 60) }, size: 3, name: "Amani", ...over };
};

const item = (over: Partial<BookingItem> = {}): BookingItem => ({
  from: "place", venue: "Test Grill", placeId: venue().id, place: venue(), category: "food", reasons: ["Open till 11pm", "Takes groups of up to 8"], ...over,
});

const btn = (name: string | RegExp) => screen.getByRole("button", { name });
const tryBtn = (name: string | RegExp) => screen.queryByRole("button", { name });
const disabled = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true" || (el as HTMLButtonElement).disabled === true;

async function open(bookings: LocalBookings, it: BookingItem) {
  const h = await planHarness({ bookings });
  render(h.wrap(<BookingSheetHost />));
  act(() => openBookingSheet(it));
  await screen.findByTestId("booking-venue");
  return h;
}

describe("the sheet opens filled in", () => {
  it("from a place page: the venue, the card's two reasons, a day and a time, and nothing sent", async () => {
    const bookings = localBookings();
    const asked: string[] = [];
    // Before 6pm in Nairobi the sheet starts on tonight; pin the clock so the test does not depend on the hour it runs.
    clockIs(new Date("2026-12-04T09:00:00Z"));
    await open(bookings, item({ onPlan: () => asked.push("plan") }));
    expect(screen.getByText("Test Grill")).toBeTruthy();
    expect(screen.getAllByTestId("booking-reason").map((e) => e.textContent)).toEqual(["Open till 11pm", "Takes groups of up to 8"]);
    // Filled in: a party of 2, the starting day and time, and the name left to fill in.
    expect(screen.getByRole("button", { name: "Tonight" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "8:00pm" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Nothing is charged. You can cancel any time before they confirm.")).toBeTruthy();
    expect(bookings.approvals).toHaveLength(0);
    // No plan: Tilly asks once a crew has decided, and the person can start one.
    expect(screen.getByText(/Tilly asks Test Grill for you once your crew has decided/)).toBeTruthy();
    fireEvent.click(btn("Plan this with friends"));
    expect(asked).toEqual(["plan"]);
  });

  it("pt4: a made-up venue carries its label; a real one in the friends' test says booking isn't available, with no way to book", async () => {
    await open(localBookings(), item({ venue: "Test Grill (demo)", place: venue({ name: "Test Grill (demo)" }) }));
    expect(screen.getByText(MADE_UP_VENUE)).toBeTruthy();
    act(() => closeBookingSheet());
    const asked: string[] = [];
    act(() => openBookingSheet(item({ place: venue({ bookingNote: TEST_NO_BOOKING, phone: null, whatsapp: null }), onPlan: () => asked.push("plan") })));
    expect(await screen.findByTestId("not-in-test")).toBeTruthy();
    expect(screen.getByText(TEST_NO_BOOKING)).toBeTruthy();
    expect(screen.queryByText(MADE_UP_VENUE)).toBeNull();
    expect(tryBtn(/Call|WhatsApp|Message|Ask Tilly|Send/)).toBeNull();
    fireEvent.click(btn("Plan this with friends"));
    expect(asked).toEqual(["plan"]);
  });

  it("shows at most two reasons, even when given more", async () => {
    await open(localBookings(), item({ reasons: ["One", "Two", "Three"] }));
    expect(screen.getAllByTestId("booking-reason")).toHaveLength(2);
  });

  it("loads the venue when the caller gives only its ID (a place page link, Tilly's answer)", async () => {
    const h = await planHarness();
    const p = PLACES[0]!;
    render(h.wrap(<BookingSheetHost />));
    act(() => openBookingSheet({ from: "tilly", venue: p.name, placeId: p.id, category: "food", reasons: ["Fits a group of 6"] }));
    expect(await screen.findByTestId("booking-venue")).toBeTruthy();
    expect(screen.getByText(p.name)).toBeTruthy();
    expect(screen.getByText("Fits a group of 6")).toBeTruthy();
  });

  it("from Tilly's answer: the card's own line is the reason; a live find we do not hold can't be booked here", async () => {
    const o: AskOption = {
      refId: PLACES[0]!.id, origin: "database", kind: "place", title: PLACES[0]!.name, category: "food", why: "Open late and takes groups", trust: "verified", confidence: 0.9,
      freshness: { checkedAt: "2026-12-01T00:00:00Z", label: "checked 2 days ago" }, sources: [], cautions: [], actions: [{ kind: "plan_this" }], level: 1,
    };
    const h = await planHarness();
    render(h.wrap(<BookingSheetHost />));
    act(() => openBookFromOption(o));
    expect(await screen.findByTestId("booking-venue")).toBeTruthy();
    expect(screen.getAllByTestId("booking-reason").map((e) => e.textContent)).toEqual(["Open late and takes groups"]);
    act(() => closeBookingSheet());
    act(() => openBookFromOption({ ...o, refId: "live:abc", origin: "live", title: "Pop-up Bar" }));
    expect(await screen.findByTestId("cant-book")).toBeTruthy();
    expect(screen.getByText("We can't book Pop-up Bar through Plansy yet. Call them or message them yourself.")).toBeTruthy();
    // An event is not booked here: tickets are the seller's.
    expect(bookingItemFromOption({ ...o, kind: "event" })).toBeNull();
  });

  it("from It's on: the winner, its two reasons from the Huddle, and the plan's party size", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 7);
    const r = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
    const planId = r.plan.id;
    h.api.as(WANJIRU).join(planId);
    h.api.as(OTIENO).join(planId);
    const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
    h.api.as(WANJIRU).vote(planId, a, "in");
    h.api.as(OTIENO).vote(planId, a, "in");
    h.api.lock(planId);
    env.params = { planId };
    render(h.wrap(<PlanResultScreen />));
    fireEvent.click(await screen.findByTestId("book-tilly"));
    await screen.findByTestId("booking-venue");
    // The same two reasons the winner card shows.
    expect(screen.getAllByTestId("booking-reason").map((e) => e.textContent)).toEqual(["Most liked, nobody said no", "Fair travel for everyone"]);
    expect((await screen.findByTestId("request-text")).textContent).toContain("table for 3");
    expect(h.bookings.approvals).toHaveLength(0);
    // The one tap is the approval: the sheet sends, closes, and goes to the tracker.
    fireEvent.click(btn("Send request"));
    await waitFor(() => expect(h.bookings.approvals).toHaveLength(1));
    expect(h.bookings.approvals[0]!.details).toMatchObject({ venue: PLACES[0]!.name, partySize: 3 });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/plan/${planId}/booking`));
  });
});

describe("the tap is the approval", () => {
  it("nothing is sent until Send request, then exactly the details on the sheet are", async () => {
    clockIs(FRIDAY_3PM);
    const bookings = localBookings();
    await open(bookings, item({ plan: planFor(), day: FRIDAY, time: 20 * 60 }));
    expect(screen.getByText(/Tilly sends it on WhatsApp to Test Grill/)).toBeTruthy();
    expect(screen.getByText("Our team confirmed their number by phone.")).toBeTruthy();
    expect(screen.getByTestId("request-text").textContent).toContain("Plansy's booking assistant (AI)");
    await new Promise((r) => setTimeout(r, 30));
    expect(bookings.approvals).toHaveLength(0);
    expect(router.push).not.toHaveBeenCalled();
    fireEvent.click(btn("Send request"));
    await waitFor(() => expect(bookings.approvals).toHaveLength(1));
    expect(bookings.approvals[0]!.details).toMatchObject({ venue: "Test Grill", date: FRIDAY, time: 20 * 60, partySize: 3, name: "Amani", route: "whatsapp" });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/plan/plan-1/booking"));
  });

  it("Not now closes the sheet and sends nothing", async () => {
    clockIs(FRIDAY_3PM);
    const bookings = localBookings();
    await open(bookings, item({ plan: planFor() }));
    fireEvent.click(btn("Not now"));
    await waitFor(() => expect(screen.queryByTestId("booking-venue")).toBeNull());
    expect(bookings.approvals).toHaveLength(0);
  });

  it("a name is needed before the table can be asked for", async () => {
    clockIs(FRIDAY_3PM);
    await open(localBookings(), item({ plan: planFor({ name: "" }) }));
    expect(screen.getByText("Add a name for the table.")).toBeTruthy();
    expect(disabled(btn("Send request"))).toBe(true);
  });

  it("a person who is not the organiser is told who books", async () => {
    clockIs(FRIDAY_3PM);
    const h = await planHarness();
    render(h.wrap(<BookingSheetHost />));
    act(() => openBookingSheet(item({ plan: planFor({ organiser: false }) })));
    expect(await screen.findByText("The organiser books the table. You'll see it here as soon as it's sent.")).toBeTruthy();
    expect(tryBtn("Send request")).toBeNull();
  });
});

describe("offline", () => {
  it("says nothing was sent, disables the button, and keeps nothing to send later", async () => {
    clockIs(FRIDAY_3PM);
    env.net = { isConnected: false, isInternetReachable: false };
    const bookings = localBookings();
    await open(bookings, item({ plan: planFor() }));
    expect(screen.getByText("You're offline. Nothing was sent.")).toBeTruthy();
    const send = btn("Send request");
    expect(disabled(send)).toBe(true);
    fireEvent.click(send);
    await new Promise((r) => setTimeout(r, 30));
    expect(bookings.approvals).toHaveLength(0);
    // Back online: nothing goes by itself. The person taps again.
    env.net = { isConnected: true, isInternetReachable: true };
    fireEvent.click(btn("7:00pm"));
    await waitFor(() => expect(disabled(btn("Send request"))).toBe(false));
    await new Promise((r) => setTimeout(r, 30));
    expect(bookings.approvals).toHaveLength(0);
    fireEvent.click(btn("Send request"));
    await waitFor(() => expect(bookings.approvals).toHaveLength(1));
  });
});

describe("refused before sending: the reason, and a way that still works", () => {
  it("too close to the time: says so and offers the call route with its script", async () => {
    clockIs(FRIDAY_3PM);
    const bookings = localBookings();
    // 4:30pm is 90 minutes away.
    await open(bookings, item({ plan: planFor(), day: FRIDAY, time: 16 * 60 + 30 }));
    expect(screen.getByTestId("refusal").textContent).toBe("It's too close to the time for Tilly to ask. Call them or message them yourself.");
    expect(tryBtn("Send request")).toBeNull();
    expect(screen.getByTestId("call-script").textContent).toContain("book a table for 3");
    expect(btn("Call them")).toBeTruthy();
    expect(bookings.approvals).toHaveLength(0);
  });

  it("too close, and the venue has no phone: their own WhatsApp, with the message written", async () => {
    clockIs(FRIDAY_3PM);
    await open(localBookings(), item({ place: venue({ phone: null }), plan: planFor(), day: FRIDAY, time: 16 * 60 + 30 }));
    expect(screen.getByTestId("refusal").textContent).toContain("too close to the time");
    expect(screen.getByTestId("request-text").textContent).toMatch(/^Hi, I'd like to book a table for 3/);
    expect(btn("Message them on WhatsApp")).toBeTruthy();
  });

  it("late at night: queued for 9:00am, said before the tap, and the request still waits for the tap", async () => {
    clockIs(new Date("2026-12-04T19:30:00Z")); // 10:30pm in Nairobi
    const bookings = localBookings();
    await open(bookings, item({ plan: planFor({ day: SATURDAY }), day: SATURDAY, time: 20 * 60 }));
    expect(screen.getByTestId("queued").textContent).toBe("It's late. We'll send at 9:00am.");
    expect(tryBtn("Send request")).toBeTruthy();
    expect(bookings.approvals).toHaveLength(0);
  });

  it("late at night and the table is soon after 9:00am: too close, self routes only", async () => {
    clockIs(new Date("2026-12-04T19:30:00Z"));
    // A brunch plan: the window runs 9:00am to 1:00pm, and the crew chose 10:00am.
    const window = { start: isoAt(SATURDAY, 9 * 60), end: isoAt(SATURDAY, 13 * 60) };
    await open(localBookings(), item({ plan: planFor({ day: SATURDAY, window }), day: SATURDAY, time: 10 * 60 }));
    expect(screen.getByTestId("refusal").textContent).toContain("too close to the time");
    expect(screen.queryByTestId("queued")).toBeNull();
    expect(tryBtn("Send request")).toBeNull();
  });

  it("outside the desk's hours (pilot): says when Tilly asks, and offers the self routes", async () => {
    clockIs(FRIDAY_3PM);
    const h = await planHarness();
    render(h.wrap(<BookingSheetHost rules={{ ...BOOKING_RULES, deskPilot: true }} />));
    // A Monday table is outside Thursday to Sunday.
    act(() => openBookingSheet(item({ plan: planFor({ day: MONDAY }), day: MONDAY, time: 20 * 60 })));
    await screen.findByTestId("booking-venue");
    expect(screen.getByTestId("refusal").textContent).toBe("Tilly asks venues for this time only Thursday to Sunday, 10:00am to 9:00pm. Send it from your WhatsApp or call them.");
    expect(tryBtn("Send request")).toBeNull();
    expect(btn("Message them on WhatsApp")).toBeTruthy();
    act(() => closeBookingSheet());
    // A Saturday table is inside them: Tilly asks.
    act(() => openBookingSheet(item({ plan: planFor({ day: SATURDAY }), day: SATURDAY, time: 20 * 60 })));
    await screen.findByTestId("booking-venue");
    expect(screen.queryByTestId("refusal")).toBeNull();
    expect(tryBtn("Send request")).toBeTruthy();
  });

  it("no number the desk has confirmed: says so, and the self route works to the end", async () => {
    clockIs(FRIDAY_3PM);
    const bookings = localBookings({ optedIn: () => false });
    const opened = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await open(bookings, item({ plan: planFor() }));
    await screen.findByTestId("refusal");
    expect(screen.getByTestId("refusal").textContent).toBe("We haven't confirmed Test Grill's number by phone yet, so Tilly can't message them. Send it from your WhatsApp or call them.");
    expect(tryBtn("Send request")).toBeNull();
    fireEvent.click(btn("Message them on WhatsApp"));
    await waitFor(() => expect(opened).toHaveBeenCalled());
    expect(String(opened.mock.calls[0]![0])).toContain("https://wa.me/254700000001?text=");
    fireEvent.click(await screen.findByRole("button", { name: "They said yes" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/plan/plan-1/booking"));
    expect((await bookings.get("plan-1"))?.state).toBe("confirmed");
    expect(bookings.approvals).toHaveLength(0);
  });

  it("They said no is recorded too, so the plan can re-plan", async () => {
    clockIs(FRIDAY_3PM);
    const bookings = localBookings({ optedIn: () => false });
    vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await open(bookings, item({ plan: planFor() }));
    fireEvent.click(await screen.findByRole("button", { name: "Message them on WhatsApp" }));
    fireEvent.click(await screen.findByRole("button", { name: "They said no" }));
    await waitFor(async () => expect((await bookings.get("plan-1"))?.state).toBe("declined"));
  });
});

describe("can't book through Plansy", () => {
  it("a venue with no way in says so and gives the venue's own channels", async () => {
    const opened = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await open(localBookings(), item({ place: venue({ whatsapp: null, phone: null }), plan: planFor() }));
    expect(await screen.findByTestId("cant-book")).toBeTruthy();
    expect(screen.getByText("We can't book Test Grill through Plansy yet. Call them or message them yourself.")).toBeTruthy();
    expect(tryBtn("Send request")).toBeNull();
    fireEvent.click(btn("Open their website"));
    await waitFor(() => expect(opened).toHaveBeenCalledWith("https://venue.example/grill"));
  });

  it("a venue with nothing at all says there is no way yet", async () => {
    await open(localBookings(), item({ place: venue({ whatsapp: null, phone: null, website: null, instagram: null }) }));
    expect(await screen.findByText(/We don't have a way to book this place yet/)).toBeTruthy();
  });

  it("when the venue's booking route can't be read, it says so instead of guessing", async () => {
    clockIs(FRIDAY_3PM);
    const broken = localBookings();
    broken.venueOptedIn = async () => { throw new Error("down"); };
    await open(broken, item({ plan: planFor() }));
    expect(await screen.findByTestId("cant-book")).toBeTruthy();
    expect(tryBtn("Send request")).toBeNull();
    expect(btn("Message them on WhatsApp")).toBeTruthy();
    expect(btn("Call them")).toBeTruthy();
  });
});

describe("with no plan there is nothing to record into", () => {
  it("Message them on WhatsApp opens the written message; They said yes is not saved and the sheet says so", async () => {
    clockIs(FRIDAY_3PM);
    const opened = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const bookings = localBookings();
    await open(bookings, item({ day: SATURDAY, time: 20 * 60, name: "Amani", onPlan: () => undefined }));
    fireEvent.click(btn("Message them on WhatsApp"));
    await waitFor(() => expect(opened).toHaveBeenCalled());
    expect(decodeURIComponent(String(opened.mock.calls[0]![0]))).toContain("book a table for 2 on Sat 5 Dec at 8:00pm");
    fireEvent.click(await screen.findByRole("button", { name: "They said yes" }));
    expect(await screen.findByTestId("booking-done")).toBeTruthy();
    expect(screen.getByText(/Plansy keeps a booking only inside a plan/)).toBeTruthy();
    expect(bookings.approvals).toHaveLength(0);
  });
});

describe("Book on Tilly's answer (spec 2.6; Q11 is about the Explore cards, not Tilly's)", () => {
  const o: AskOption = {
    refId: PLACES[0]!.id, origin: "database", kind: "place", title: PLACES[0]!.name, category: "food", why: "Open late", trust: "verified", confidence: 0.9,
    freshness: { checkedAt: "2026-12-01T00:00:00Z", label: "checked 2 days ago" }, sources: [], cautions: [], actions: [{ kind: "plan_this" }, { kind: "request_table", route: "whatsapp_request" }], level: 1,
  };
  const h = (extra: Record<string, unknown> = {}) => ({ onOpen: () => undefined, onLink: () => undefined, onPlan: () => undefined, ...extra });

  it("a card whose caller passes no onBook has no Book button", async () => {
    const t = await planHarness();
    render(t.wrap(<PickCard o={o} now={Date.now()} h={h()} />));
    expect(tryBtn("Book")).toBeNull();
  });

  it("a place with a booking action shows Book, and it opens the sheet filled in from the card", async () => {
    const t = await planHarness();
    render(t.wrap(<><PickCard o={o} now={Date.now()} h={h({ onBook: openBookFromOption })} /><BookingSheetHost /></>));
    fireEvent.click(btn("Book"));
    expect(await screen.findByTestId("booking-venue")).toBeTruthy();
    expect(screen.getAllByTestId("booking-reason").map((e) => e.textContent)).toEqual(["Open late"]);
  });

  it("a place with no booking action, and an event, show no Book", async () => {
    const t = await planHarness();
    const none: AskOption = { ...o, actions: [{ kind: "plan_this" }, { kind: "directions", url: "https://maps.example.test" }] };
    const event: AskOption = { ...o, kind: "event", actions: [{ kind: "tickets", url: "https://tickets.example.test" }, { kind: "request_table", route: "whatsapp_request" }] };
    const { rerender } = render(t.wrap(<PickCard o={none} now={Date.now()} h={h({ onBook: openBookFromOption })} />));
    expect(tryBtn("Book")).toBeNull();
    rerender(t.wrap(<PickCard o={event} now={Date.now()} h={h({ onBook: openBookFromOption })} />));
    expect(tryBtn("Book")).toBeNull();
    expect(btn("Get tickets")).toBeTruthy();
  });

  it("one host serves the screen: a card added while the sheet is open does not lose what was typed", async () => {
    const t = await planHarness();
    const handlers = h({ onBook: openBookFromOption });
    const ui = (n: number) => t.wrap(<><PickCard o={o} now={Date.now()} h={handlers} />{n > 1 ? <PickCard o={{ ...o, refId: "second" }} now={Date.now()} h={handlers} /> : null}<BookingSheetHost /></>);
    const { rerender } = render(ui(1));
    fireEvent.click(btn("Book"));
    await screen.findByTestId("booking-venue");
    const name = screen.getByLabelText(/name/i) as HTMLInputElement;
    fireEvent.change(name, { target: { value: "Zawadi" } });
    rerender(ui(2));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.getAllByTestId("booking-venue")).toHaveLength(1);
    expect((screen.getByLabelText(/name/i) as HTMLInputElement).value).toBe("Zawadi");
  });
});

describe("a place page's Book", () => {
  it("rendering PlaceScreen and tapping Book opens the sheet filled in with the page's venue and its reasons", async () => {
    clockIs(FRIDAY_3PM);
    const t = await planHarness();
    const { PlaceScreen } = await import("../../place/PlaceScreen");
    env.params = { placeId: PLACES[0]!.id };
    render(t.wrap(<PlaceScreen />));
    fireEvent.click(await screen.findByTestId("book"));
    expect(await screen.findByTestId("booking-venue")).toBeTruthy();
    expect(within(screen.getByTestId("booking-venue")).getByText(PLACES[0]!.name)).toBeTruthy();
    expect(t.bookings.approvals).toHaveLength(0);
  });
});

describe("the reasons", () => {
  it("a personal reason never reaches a shared screen; the person's own screen may show it", () => {
    const reasons = [{ code: "time.open_till", text: "Open till 11pm" }, { code: "taste.liked_before", text: "You liked it last time" }, { code: "diet.halal", text: "Halal", sensitive: true }];
    expect(reasonsFor(reasons, { shared: true, personalised: true })).toEqual(["Open till 11pm"]);
    expect(reasonsFor(reasons, {})).toEqual(["Open till 11pm"]);
    expect(reasonsFor(reasons, { shared: false, personalised: true })).toEqual(["Open till 11pm", "You liked it last time"]);
  });

  it("a place page's two reasons are its hours and its group size", () => {
    expect(placeReasons({ groupCapacity: 8 } as Place, "Open till 11pm")).toEqual(["Open till 11pm", "Takes groups of up to 8"]);
    expect(placeReasons({ groupCapacity: null } as unknown as Place, null)).toEqual([]);
  });

  it("from a plan the sheet drops a personal reason; on its own it keeps it", async () => {
    const reasons = [{ text: "You liked it last time", personal: true }, "Open till 11pm", "Takes groups of up to 8"];
    await open(localBookings(), item({ reasons, plan: planFor() }));
    expect(screen.getAllByTestId("booking-reason").map((e) => e.textContent)).toEqual(["Open till 11pm", "Takes groups of up to 8"]);
    act(() => closeBookingSheet());
    await waitFor(() => expect(screen.queryByTestId("booking-venue")).toBeNull());
    act(() => openBookingSheet(item({ reasons })));
    await screen.findByTestId("booking-venue");
    expect(screen.getAllByTestId("booking-reason").map((e) => e.textContent)).toEqual(["You liked it last time", "Open till 11pm"]);
  });

  it("from It's on, the sheet shows only what the Huddle said, never a member's private answer", async () => {
    await open(localBookings(), item({ from: "its_on", reasons: ["Most liked, nobody said no"], plan: planFor() }));
    expect(within(screen.getByTestId("booking-venue")).queryByText(/budget|not tonight|allerg/i)).toBeNull();
    expect(screen.getAllByTestId("booking-reason")).toHaveLength(1);
  });
});

/**
 * Shots (only when SHOTS_HTML is set): each state is drawn in the test DOM and written out as one HTML file with
 * its styles, then `.shots/pui19/shoot.mjs` photographs them at 390 wide. Normal runs skip this.
 */
describe.skipIf(!process.env.SHOTS_HTML)("shots", () => {
  const dir = process.env.SHOTS_HTML!;
  const BG = { light: "#F5F6F8", dark: "#0E0F12" } as const;
  async function snap(name: string, theme: "light" | "dark", ui: BookingItem, o: { bookings?: LocalBookings; rules?: typeof BOOKING_RULES; net?: boolean; act?: () => Promise<void> } = {}) {
    if (o.net === false) env.net = { isConnected: false, isInternetReachable: false };
    const h = await planHarness({ theme, bookings: o.bookings ?? localBookings() });
    const { unmount } = render(h.wrap(<BookingSheetHost rules={o.rules} />));
    act(() => openBookingSheet(ui));
    await screen.findByTestId("booking-venue").catch(() => screen.findByTestId("cant-book"));
    if (o.act) await o.act();
    await new Promise((r) => setTimeout(r, 50));
    const css = [...document.querySelectorAll("style")].map((s) => (s.sheet ? [...s.sheet.cssRules].map((r) => r.cssText).join("\n") : s.textContent ?? "")).join("\n");
    const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=390,initial-scale=1"><style>html,body{margin:0;height:100%;font-family:-apple-system,system-ui,sans-serif}body{background:${BG[theme]}}</style><style>${css}</style></head><body>${document.body.innerHTML}</body></html>`;
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${name}-${theme}.html`, page);
    unmount();
    act(() => closeBookingSheet());
    env.net = { isConnected: true, isInternetReachable: true };
  }

  for (const theme of ["light", "dark"] as const) {
    it(`entry points and states, ${theme}`, async () => {
      clockIs(FRIDAY_3PM);
      const base = item({ plan: planFor(), day: FRIDAY, time: 20 * 60 });
      // The three entry points.
      await snap("entry-place", theme, item({ name: "Amani", onPlan: () => undefined }));
      await snap("entry-tilly", theme, item({ from: "tilly", name: "Amani", reasons: ["Open late and takes groups"], onPlan: () => undefined }));
      await snap("entry-its-on", theme, { ...base, from: "its_on", reasons: ["Most liked, nobody said no", "Fair travel for everyone"] });
      // The five states.
      await snap("state-too-close", theme, { ...base, time: 16 * 60 + 30 });
      await snap("state-no-number", theme, base, { bookings: localBookings({ optedIn: () => false }) });
      await snap("state-offline", theme, base, { net: false });
      const window = { start: isoAt(SATURDAY, 9 * 60), end: isoAt(SATURDAY, 13 * 60) };
      clockIs(new Date("2026-12-04T19:30:00Z"));
      await snap("state-queued", theme, { ...base, plan: planFor({ day: SATURDAY, window }), day: SATURDAY, time: 11 * 60 + 30 });
      clockIs(FRIDAY_3PM);
      await snap("state-cant-book", theme, { ...base, place: venue({ whatsapp: null, phone: null }) });
    });
  }
});

describe("the rules", () => {
  const at = (iso: string) => Date.parse(iso);
  it("the sending window is 09:00 to 21:00 in Nairobi; outside it the ask goes at the next 9:00am", () => {
    expect(sendMoment(at("2026-12-04T12:00:00Z")).queued).toBe(false);
    expect(sendMoment(at("2026-12-04T18:30:00Z"))).toEqual({ at: Date.parse(isoAt(SATURDAY, 9 * 60)), queued: true }); // 9:30pm
    expect(sendMoment(at("2026-12-04T03:00:00Z"))).toEqual({ at: Date.parse(isoAt(FRIDAY, 9 * 60)), queued: true }); // 6:00am
  });

  it("too close means under 2 hours from when the ask can go", () => {
    expect(tooClose(FRIDAY, 17 * 60 + 30, at("2026-12-04T12:00:00Z"))).toBe(false);
    expect(tooClose(FRIDAY, 16 * 60 + 30, at("2026-12-04T12:00:00Z"))).toBe(true);
    expect(tooClose(SATURDAY, 10 * 60, at("2026-12-04T19:30:00Z"))).toBe(true);
    expect(tooClose(SATURDAY, 11 * 60, at("2026-12-04T19:30:00Z"))).toBe(false);
    expect(tooClose("", 600, 0)).toBe(true);
  });

  it("desk hours are Thursday to Sunday, 10:00 to 21:00", () => {
    expect(insideDeskHours("2026-12-03", 10 * 60)).toBe(true); // Thursday
    expect(insideDeskHours(FRIDAY, 20 * 60 + 59)).toBe(true);
    expect(insideDeskHours(FRIDAY, 21 * 60)).toBe(false);
    expect(insideDeskHours("2026-12-06", 12 * 60)).toBe(true); // Sunday
    expect(insideDeskHours(MONDAY, 12 * 60)).toBe(false);
    expect(insideDeskHours("2026-12-02", 12 * 60)).toBe(false); // Wednesday
  });

  it("the refusal is one reason, in order: no number, too close, desk hours", () => {
    const now = at("2026-12-04T12:00:00Z");
    expect(tillyBlock({ day: FRIDAY, time: 16 * 60, now, optedIn: false })).toBe("no_number");
    expect(tillyBlock({ day: FRIDAY, time: 16 * 60, now, optedIn: true })).toBe("too_close");
    expect(tillyBlock({ day: MONDAY, time: 20 * 60, now, optedIn: true, rules: { ...BOOKING_RULES, deskPilot: true } })).toBe("outside_desk");
    expect(tillyBlock({ day: MONDAY, time: 20 * 60, now, optedIn: true })).toBeNull();
    expect(queuedAt({ day: SATURDAY, time: 20 * 60, now: at("2026-12-04T19:30:00Z"), optedIn: true })).toBe(Date.parse(isoAt(SATURDAY, 9 * 60)));
    expect(queuedAt({ day: SATURDAY, time: 20 * 60, now, optedIn: true })).toBeNull();
  });

  it("the route is the built screen's: Tilly only for an opted-in venue 2 hours or more ahead, else call or their WhatsApp", () => {
    const p = venue();
    const base = { place: p, self: false, optedIn: true, tooSoon: false };
    expect(routeFor(base)).toBe("whatsapp");
    expect(routeFor({ ...base, self: true })).toBe("self_whatsapp");
    expect(routeFor({ ...base, optedIn: false })).toBe("self_whatsapp");
    expect(routeFor({ ...base, tooSoon: true })).toBe("call_self");
    expect(routeFor({ ...base, tooSoon: true, place: venue({ phone: null }) })).toBe("self_whatsapp");
    expect(routeFor({ ...base, place: venue({ whatsapp: null }) })).toBe("call_self");
    expect(routeFor({ ...base, place: venue({ whatsapp: null, phone: null }) })).toBe("none");
    expect(routeFor({ ...base, place: null })).toBe("none");
    expect(routeFor({ ...base, held: true })).toBe("self_whatsapp");
  });
});
