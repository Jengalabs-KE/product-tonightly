/**
 * F4: "Book" and the booking form only where the place takes bookings. One table over every way of booking the
 * database can hold (its check: whatsapp, call, walk_in, partner, tickets, or nothing), and a word this build does not
 * know. In a plan, and by a link straight to the form. The place page's half is `place/__tests__/book.test.tsx`.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShellProvider } from "@/src/shell/Shell";
import { BookingSheetHost, closeBookingSheet, offersBook, openBookingSheet } from "../booking";
import { reachWays } from "../booking/Reach";
import { bookingWay, noFormLine, wayLine } from "../booking/takes";
import { localBookings } from "../data/booking";
import { LiveBookingPort } from "../data/bookingPort";
import { forgetPlanMemory } from "../data/usePlan";
import { addDays, dayOf, isoAt } from "../logic/time";
import type { Place } from "../logic/types";
import { PlanBookingScreen } from "../screens/Booking";
import { PlanResultScreen } from "../screens/Result";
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

const FIRST = PLACES[0]!;
const SECOND = PLACES[1]!;
const WALK_IN = "Walk-ins only: just turn up.";
type Way = { method: string | null; form: boolean; book: boolean; line: string | null };
/** What each way may offer: our form, any "Book" at all, and the line in place of the form. */
const WAYS: Way[] = [
  { method: "whatsapp", form: true, book: true, line: null },
  { method: "call", form: true, book: true, line: null },
  { method: "partner", form: false, book: true, line: `${FIRST.name} takes bookings on their own site.` },
  { method: "walk_in", form: false, book: false, line: WALK_IN },
  { method: "tickets", form: false, book: false, line: `Entry to ${FIRST.name} is by ticket, so there's no table to ask for.` },
  { method: null, form: false, book: false, line: `We don't know yet how ${FIRST.name} takes bookings.` },
  { method: "a_word_of_later", form: false, book: false, line: `We don't know yet how ${FIRST.name} takes bookings.` },
];

const has = (t: string) => screen.queryByTestId(t) !== null;
const formShown = () => has("request-text") || has("call-script") || has("route-whatsapp") || screen.queryByText("Name on the booking") !== null;

afterEach(() => {
  act(() => closeBookingSheet());
  cleanup();
  delete (FIRST as { contact?: unknown }).contact;
  delete (SECOND as { contact?: unknown }).contact;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the rule", () => {
  it.each(WAYS)("$method", ({ method, form, book, line }) => {
    for (const status of ["open", "unverified", "closed_temporarily", "closed_permanently", "opening_soon"] as const) {
      const trading = status === "open" || status === "unverified";
      expect(offersBook({ status, bookingMethod: method, bookingNote: null } as Place), status).toBe(book && trading);
      expect(offersBook({ status, bookingMethod: method, bookingNote: "No bookings in the test." } as Place)).toBe(false);
    }
    expect(bookingWay(method) === "direct").toBe(form);
    expect(noFormLine({ bookingMethod: method }, FIRST.name)).toBe(line);
    expect(wayLine(method)).not.toBe("");
  });
});

async function decided(method: string | null) {
  const h = await planHarness({ bookings: localBookings({ optedIn: () => false, testMode: false }) });
  Object.assign(FIRST, { contact: { bookingMethod: method, website: "https://venue.example" } });
  vi.stubGlobal("fetch", h.api.fetch);
  const day = addDays(dayOf(new Date()), 7);
  const { plan } = await h.client.call("createPlan", { body: { mode: "open", occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(plan.id);
  h.api.as(OTIENO).join(plan.id);
  const a = h.api.as(WANJIRU).pitch(plan.id, FIRST.id);
  h.api.as(OTIENO).pitch(plan.id, SECOND.id);
  h.api.as(WANJIRU).vote(plan.id, a, "in");
  h.api.as(OTIENO).vote(plan.id, a, "in");
  h.api.lock(plan.id);
  env.params = { planId: plan.id };
  const open = (ui: ReactNode) => {
    cleanup();
    forgetPlanMemory();
    return render(h.wrap(<ShellProvider deps={h.deps}><LiveBookingPort>{ui}</LiveBookingPort></ShellProvider>));
  };
  return { h, planId: plan.id, open };
}

describe("in a plan, for each way of booking", () => {
  it.each(WAYS)("$method: the result offers a booking only where there is one", async ({ method, book, line }) => {
    const { h, planId, open } = await decided(method);
    open(<PlanResultScreen />);
    await screen.findByTestId("winner");
    await waitFor(() => expect(has("book-checking")).toBe(false));
    expect(has("book-self") || has("book-tilly")).toBe(book);
    if (line) expect(screen.getByTestId("how-they-book").textContent).toBe(line);
    else expect(has("how-they-book")).toBe(false);
    if (!book) expect(screen.queryByText(/^Book it/)).toBeNull();
    // A table they got another way can still be saved.
    if (!book) expect(has("save-table")).toBe(true);
    // A friend is told the same, and never that the organiser will book what cannot be booked.
    h.api.asFriendOf(planId, WANJIRU);
    open(<PlanResultScreen />);
    expect((await screen.findByTestId("member-booking")).textContent).toBe(line ?? "The organiser books it. You'll see it here.");
  });

  it.each(WAYS)("$method: a link straight to the booking page", async ({ method, form, line }) => {
    const { open } = await decided(method);
    open(<PlanBookingScreen />);
    if (form) {
      await waitFor(() => expect(formShown()).toBe(true));
      expect(has("no-form")).toBe(false);
      return;
    }
    expect((await screen.findByTestId("no-form")).textContent).toContain(line);
    expect(formShown()).toBe(false);
    expect(has("own-site")).toBe(method === "partner");
    // Saving a table already held stays.
    fireEvent.click(screen.getByTestId("have-table"));
    expect(await screen.findByTestId("save-booked")).toBeTruthy();
    expect(formShown() && has("request-text")).toBe(false);
  });

  // From midnight to 5 the word alone could mean two nights, so the chip says the date too ("Tomorrow, Sat 2 Jan").
  const HOURS = [["by day", "12:00", /^Tomorrow$/], ["at 2 in the night", "02:00", /^Tomorrow, \w{3} \d{1,2} \w{3}$/]] as const;
  it.each(HOURS.flatMap(([when, clock, chip]) => WAYS.map((w) => ({ ...w, when, clock, chip }))))("$method: the booking sheet, whoever opens it, $when", async ({ method, form, line, clock, chip }) => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.parse(`2027-01-15T${clock}:00+03:00`) });
    const { open } = await decided(method);
    open(<BookingSheetHost />);
    act(() => openBookingSheet({ from: "ask", venue: FIRST.name, placeId: FIRST.id, category: "food", reasons: [] } as never));
    if (form) {
      await waitFor(() => expect(screen.queryByRole("button", { name: chip })).toBeTruthy());
      expect(has("no-form")).toBe(false);
    } else {
      expect((await screen.findByTestId("no-form")).textContent).toContain(line);
      expect(screen.queryByRole("button", { name: /^(Tonight|Tomorrow)/ })).toBeNull();
    }
  });
});

describe("the runner-up after a no", () => {
  it.each(WAYS)("$method: has Book only where that place takes bookings", async ({ method, book }) => {
    const { open } = await decided("whatsapp");
    Object.assign(SECOND, { contact: { bookingMethod: method } });
    open(<PlanBookingScreen />);
    fireEvent.click(await screen.findByTestId("message-venue"));
    fireEvent.click(await screen.findByTestId("they-said-no"));
    await screen.findByTestId("replan");
    if (book) expect(await screen.findByTestId("book-runner-up")).toBeTruthy();
    else {
      expect((await screen.findByTestId("runner-up-way")).textContent).toBe(noFormLine({ bookingMethod: method }, SECOND.name));
      expect(has("book-runner-up")).toBe(false);
      expect(has("save-runner-up")).toBe(true);
    }
  });
});

const BOOKS = "The organiser books it. You'll see it here.";
describe("a friend reads the place's own sentence first, and is never offered a booking", () => {
  it.each(WAYS)("$method: the booking page and the sheet", async ({ method, form, line }) => {
    const { h, planId, open } = await decided(method);
    h.api.asFriendOf(planId, WANJIRU);
    open(<PlanBookingScreen />);
    const box = await screen.findByTestId("friend-booking");
    const walk = method === "walk_in" || method === "tickets";
    if (form) expect(box.textContent).toContain("The organiser");
    else expect(box.textContent).toBe(walk ? line : `${line}${BOOKS}`);
    expect(screen.queryByRole("button", { name: /^Book/ })).toBeNull();
    open(<BookingSheetHost />);
    act(() => openBookingSheet({ from: "ask", venue: FIRST.name, placeId: FIRST.id, category: "food", reasons: [], plan: { id: planId, organiser: false } } as never));
    await waitFor(() => expect(screen.getByTestId("plan-booking").textContent).toContain(line ?? "The organiser"));
    if (walk) expect(screen.getByTestId("plan-booking").textContent).not.toContain("organiser");
  });
});

describe("the ways to ask a place, in a plan", () => {
  const HAS = { phone: "+254000000111", whatsapp: "+254000000112", website: "https://venue.example", instagram: "madeup" };
  const NAMES = ["Call", "Message them on WhatsApp", "Open their website", "Message them on Instagram"];
  it("none when it is shut or held back; only links a phone may open", () => {
    const of = (over: object) => reachWays({ status: "open", bookingNote: null, ...HAS, ...over } as never).map((w) => w.label);
    expect(of({})).toEqual(NAMES);
    expect(of({ status: "closed_permanently" })).toEqual([]);
    expect(of({ bookingNote: "No bookings in the test." })).toEqual([]);
    expect(of({ phone: null, website: "javascript:alert(1)", instagram: "" })).toEqual(["Message them on WhatsApp"]);
  });
  it.each(["walk_in", "tickets", null, "partner"])("%s: result, booking page and sheet", async (method) => {
    const { open } = await decided(method);
    Object.assign(FIRST, { contact: { bookingMethod: method, ...HAS } });
    if (method !== "partner") {
      open(<PlanResultScreen />);
      await screen.findByTestId("how-they-book");
      for (const n of NAMES) expect(screen.getByRole("button", { name: n })).toBeTruthy();
    }
    open(<PlanBookingScreen />);
    await screen.findByTestId("no-form");
    for (const n of NAMES) expect(screen.getAllByRole("button", { name: n })).toHaveLength(1);
    open(<BookingSheetHost />);
    act(() => openBookingSheet({ from: "ask", venue: FIRST.name, placeId: FIRST.id, category: "food", reasons: [] } as never));
    await screen.findByTestId("no-form");
    for (const n of NAMES) expect(screen.getAllByRole("button", { name: n })).toHaveLength(1);
  });
});
