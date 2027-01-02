import { ApiCallError } from "@tonightly/contracts";
import { ThemeProvider } from "@tonightly/ui-native";
import { HapticsProvider, MOTION, ReduceMotionProvider } from "@tonightly/ui-native/v2";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ShellProvider } from "@/src/shell/Shell";
import { BookingPortProvider } from "../../plan/data/bookingPort";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { wired } from "@/src/shell/__tests__/wired";
import { localBookings } from "../../plan/data/booking";
import { forgetPlanMemory } from "../../plan/data/usePlan";
import { addDays, dayOf, isoAt } from "../../plan/logic/time";
import { CREW_ID, ME, OTIENO, PLACES, WANJIRU } from "../../plan/__tests__/fakePlanApi";
import { fakeNightApi } from "./fakeNightApi";
import { planHarness } from "../../plan/__tests__/harness";
import { fakeDevice } from "../data/device";
import { retryHomeSafe, stopHomeSafeRetries } from "../data/homeSafeTell";
import { getNotTold, keepNotTold, loadNotTold, notToldText } from "../data/notTold";
import { loadHomeSafe, nightKeys, saveHomeSafe } from "../data/store";
import { memoryKv } from "@/src/shell/kv.web";
import { NightPortsProvider, type NightPorts } from "../data/ports";
import { localSquareUps } from "../data/squareUp";
import { HomeSafeScreen } from "../screens/HomeSafe";
import { forgetNightSends, HERE_WAIT_MS } from "../data/useNightMarks";
import { PlanDirectionsScreen } from "../screens/Night";
import { SquareUpScreen } from "../screens/SquareUp";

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
vi.mock("expo-notifications", () => ({
  requestPermissionsAsync: vi.fn(async () => ({ granted: true })),
  getPermissionsAsync: vi.fn(async () => ({ granted: true })),
  getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }),
  scheduleNotificationAsync: vi.fn(),
  cancelScheduledNotificationAsync: vi.fn(),
  SchedulableTriggerInputTypes: { DATE: "date" },
}));

vi.setConfig({ testTimeout: 20_000 });

const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);
const H = 3600_000;
/** Taps a drawn button once it can take the tap. */
const tap = (el: HTMLElement) => {
  wired();
  fireEvent.click(el);
};
/** The venue's own place is read after the card is drawn: until then there is no number to call, and maps are asked by name. */
const placeRead = () => waitFor(() => expect(id("act-call").getAttribute("aria-disabled")).not.toBe("true"));
/** The card is on the phone: it is written once the booking and the place have both answered. */
const cardSaved = (h: { kv: { get(k: string): Promise<string | null> } }, planId: string) =>
  waitFor(async () => expect(await h.kv.get(nightKeys.card(ME, planId))).toContain("PLS-"));
const me = ME;

/** A decided plan a week ahead (8pm booked, Tilly's route), with the crew of three. */
async function decidedPlan(o: { book?: boolean } = {}) {
  const bookings = localBookings({ seenAfterMs: 10 });
  const h = await planHarness({ bookings });
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  const planId = r.plan.id;
  h.api.as(WANJIRU).join(planId);
  h.api.as(OTIENO).join(planId);
  const pitch = await h.client.call("createPitch", { params: { planId }, body: { placeId: PLACES[0]!.id, source: "search" } });
  h.api.lock(planId);
  h.api.plans.get(planId)!.status = "booked";
  if (o.book !== false) {
    const lockedAt = h.api.plans.get(planId)!.result!.lockedAt as string;
    await bookings.send(planId, pitch.pitch.id, { venue: PLACES[0]!.name, planDate: day, time: 20 * 60, window: null, partySize: 3, name: "Amani", notes: "" }, lockedAt);
    bookings.preview(planId, "confirmed");
  }
  const start = Date.parse(isoAt(day, 20 * 60));
  const night = fakeNightApi({ members: [ME, WANJIRU, OTIENO] });
  nights.set(h, night);
  return { h, planId, day, start, bookings, venue: PLACES[0]!.name, night };
}

type Harness = Awaited<ReturnType<typeof planHarness>>;
const nights = new WeakMap<Harness, ReturnType<typeof fakeNightApi>>();

/** The app around a night screen: the Plan fake for plan routes, the night fake for the night and Square up routes. */
function withPorts(h: Harness, ports: NightPorts) {
  const night = nights.get(h);
  const deps = night ? { ...h.deps, api: night.routed(h.client, ME) } : h.deps;
  return (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme="light" fonts="system">
        <ShellProvider deps={deps}>
          <BookingPortProvider port={h.bookings}>
            <NightPortsProvider ports={ports}>{ui}</NightPortsProvider>
          </BookingPortProvider>
        </ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  forgetPlanMemory();
  forgetNightSends();
  env.params = {};
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => {
  cleanup();
  stopHomeSafeRetries();
});

describe("the night: plan card", () => {
  it("a plan marked as booked never says 'not booked', and offers no second booking (U13)", async () => {
    const { h, planId, start } = await decidedPlan({ book: false });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start - 24 * H })(<PlanDirectionsScreen />));
    const box = await find("not-booked");
    expect(box.textContent).toContain("This plan is marked as booked. The booking isn't saved on this phone.");
    expect(document.body.textContent).not.toMatch(/Not booked yet|Book it/);
    cleanup();
    h.api.plans.get(planId)!.status = "locked";
    render(withPorts(h, { device: fakeDevice(), now: () => start - 24 * H })(<PlanDirectionsScreen />));
    await waitFor(() => expect(id("not-booked").textContent).toContain("No booking saved on this phone."));
  });

  it("shows where, when, who and the booking code, and opens maps, rides and the calendar file", async () => {
    const { h, planId, start, venue } = await decidedPlan();
    const device = fakeDevice();
    env.params = { planId };
    render(withPorts(h, { device, now: () => start - 3 * 24 * H })(<PlanDirectionsScreen />));
    expect((await find("night-venue")).textContent).toBe(venue);
    await waitFor(() => expect(id("booking-code").textContent).toMatch(/^PLS-[A-Z0-9]{4}$/));
    expect(id("night-when").textContent).toBe("8:00pm · Table for 3");
    expect(id("phase-line").textContent).toMatch(/^Starts in 3 days?|^Starts in 72 h/);
    expect(id(`person-${WANJIRU}`).textContent).toContain("Coming");
    expect(id("reminder-day_before")).toBeTruthy();
    expect(screen.queryByTestId("reminder-leave_now")).toBeNull(); // one reminder per plan (U22)
    expect(id("parking").textContent).toContain("Parking: not known yet");

    await placeRead();
    tap(id("act-directions"));
    tap(await find("maps-google"));
    await waitFor(() => expect(device.opened.at(-1)).toBe("https://www.google.com/maps/dir/?api=1&destination=-1.26%2C36.8"));
    tap(id("act-ride"));
    tap(await find("ride-uber"));
    await waitFor(() => expect(device.opened.at(-1)).toContain("dropoff[latitude]=-1.26"));
    tap(id("act-calendar"));
    await waitFor(() => expect(device.files).toHaveLength(1));
    expect(device.files[0]!.ics).toContain(`SUMMARY:Dinner at ${venue}`);
    fireEvent.click(id("act-call"));
    await waitFor(() => expect(device.opened.at(-1)).toBe("tel:+254000000111"));
    await h.analytics.flush();
    expect(h.transport.sent.map((e) => e.name)).toEqual(expect.arrayContaining(["outbound_link_tapped", "ride_link_tapped"]));
  });

  it("falls back to Google Calendar when the phone can't make the file", async () => {
    const { h, planId, start } = await decidedPlan();
    const device = fakeDevice({ calendarFile: false });
    env.params = { planId };
    render(withPorts(h, { device, now: () => start - 24 * H })(<PlanDirectionsScreen />));
    fireEvent.click(await find("act-calendar"));
    await waitFor(() => expect(device.opened.at(-1)).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/));
  });

  it("opens in flight mode from the copy saved on this phone", async () => {
    const { h, planId, start, venue } = await decidedPlan();
    env.params = { planId };
    const wrap = withPorts(h, { device: fakeDevice(), now: () => start - 2 * H });
    render(wrap(<PlanDirectionsScreen />));
    await waitFor(() => expect(id("booking-code").textContent).toMatch(/^PLS-/));
    const code = id("booking-code").textContent;
    await cardSaved(h, planId);
    cleanup();

    // The app restarts with no network: nothing in memory, every call fails.
    forgetPlanMemory();
    h.api.setOffline(true);
    env.net = { isConnected: false, isInternetReachable: false };
    render(wrap(<PlanDirectionsScreen />));
    expect((await find("night-venue")).textContent).toBe(venue);
    expect(id("booking-code").textContent).toBe(code);
    expect(id("saved-copy").textContent).toContain("Saved on this phone");
    expect(id("saved-copy").textContent).toContain("You're offline");
  });

  it("a plan not saved on this phone says Plansy can't be reached, not that our side broke, and Try again reads it (pxwalk11)", async () => {
    const { h, planId, venue } = await decidedPlan();
    env.params = { planId };
    forgetPlanMemory();
    h.api.setOffline(true);
    // The phone itself says it has internet; only Plansy doesn't answer.
    render(withPorts(h, { device: fakeDevice(), now: Date.now })(<PlanDirectionsScreen />));
    expect((await find("night-unreached")).textContent).toContain("We can't reach Plansy right now, and this plan wasn't saved on this phone yet.");
    expect(document.body.textContent).not.toContain("That didn't work on our side");
    expect(document.body.textContent).not.toContain("You're offline");
    h.api.setOffline(false);
    fireEvent.click(id("try-load-again"));
    expect((await find("night-venue")).textContent).toBe(venue);
  });

  it("the same on Home safe: pxU2's block with its safe line, under the ways to help, and on the night page the way to Home safe stands above the longer words", async () => {
    const { h, planId } = await decidedPlan();
    env.params = { planId };
    forgetPlanMemory();
    h.api.setOffline(true);
    render(withPorts(h, { device: fakeDevice(), now: Date.now })(<HomeSafeScreen />));
    const words = await find("night-unreached");
    expect(words.textContent).toContain("We can't reach Plansy right now");
    expect(words.textContent).toContain("This plan wasn't saved on this phone yet.");
    expect(words.textContent).toContain("Your votes and plans are safe.");
    expect(id("home-rides").compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    forgetPlanMemory();
    render(withPorts(h, { device: fakeDevice(), now: Date.now })(<PlanDirectionsScreen />));
    const below = await find("night-unreached");
    expect(id("night-wait").textContent).toContain("We can't reach Plansy");
    expect(id("go-home-safe").compareDocumentPosition(below) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shares my plan with a trusted contact from my own WhatsApp", async () => {
    const { h, planId, start, venue } = await decidedPlan();
    await h.kv.set(`tonightly.night.contact.${ME}`, JSON.stringify({ name: "Mum", phone: "+254000345678" }));
    const device = fakeDevice();
    env.params = { planId };
    render(withPorts(h, { device, now: () => start - 2 * H })(<PlanDirectionsScreen />));
    fireEvent.click(await find("open-share"));
    expect((await find("share-text")).textContent).toContain(`Amani is at ${venue}`);
    fireEvent.click(await find("share-contact-whatsapp"));
    await waitFor(() => expect(device.opened.at(-1)).toMatch(/^https:\/\/wa\.me\/254000345678\?text=Amani%20is%20at/));
  });

  it("the morning after, asks how it was and opens the Take with the stars", async () => {
    const { h, planId, start, venue } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 14 * H })(<PlanDirectionsScreen />));
    expect((await find("take-prompt")).textContent).toContain(`How was ${venue}?`);
    fireEvent.click(id("star-4"));
    expect(router.push).toHaveBeenCalledWith(`/plan/${planId}/take?rating=4`);
    expect(screen.queryByTestId("reminders")).toBeNull();
  });

  it("says the plan is still being decided before it's on", async () => {
    const h = await planHarness();
    const day = addDays(dayOf(new Date()), 3);
    const r = await h.client.call("createPlan", { body: { occasion: "drinks", planDate: day, proposedWindow: { start: isoAt(day, 18 * 60), end: isoAt(day, 21 * 60) } } });
    env.params = { planId: r.plan.id };
    render(withPorts(h, { device: fakeDevice() })(<PlanDirectionsScreen />));
    expect(await find("night-not-decided")).toBeTruthy();
  });
});

describe("Square up", () => {
  it("the person who paid splits it, sees amounts, number and what happens next before sharing, then confirms money as it arrives", async () => {
    const { h, planId, start } = await decidedPlan();
    const kv = h.kv;
    const squareUps = localSquareUps({ kv });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.change(await find("bill-total"), { target: { value: "11,680" } });
    await waitFor(() => expect(id("split-total").textContent).toContain("Total KSh 11,680"));
        expect(id(`line-${me}`).textContent).toBe("KSh 3,894");
    fireEvent.click(screen.getByText("10%"));
    await waitFor(() => expect(id("split-total").textContent).toContain("KSh 12,848, including a KSh 1,168 tip"));

    // Nothing shared without a number and the say-so to show it.
    fireEvent.click(id("review-split"));
    expect(await screen.findByText("Type the M-Pesa number to pay, like 0712 345 678.")).toBeTruthy();
    fireEvent.change(id("pay-number"), { target: { value: "0000 345 678" } });
    fireEvent.click(id("review-split"));
    expect((await find("setup-error")).textContent).toContain("Post this number in the plan chat");
    expect(screen.queryByTestId("confirm-split")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Post this number in the plan chat" }));
    fireEvent.click(id("review-split"));
    const sheet = await find("confirm-split");
    expect(sheet.textContent).toContain("KSh 4,282");
    expect(sheet.textContent).toContain("+254 000 345 678");
    expect(sheet.textContent).toContain("Plansy never touches the money");
    expect(h.api.writes(`/plans/${planId}/messages`)).toHaveLength(0);
    fireEvent.click(id("share-split"));

    // B23's rounding: 12,848 / 3 = 4,283 + 4,283 + 4,282 (the extra shillings go to the first in the list).
    await waitFor(() => expect(id("owed").textContent).toBe("KSh 8,565"));
    const posted = h.api.writes(`/plans/${planId}/messages`)[0]!.body as { body: string };
    expect(posted.body).toMatch(/^Square up for .+: KSh 12,848 in all\. .*KSh 4,282.* Please send it to Amani on M-Pesa: \+254 000 345 678\./);
    expect(screen.queryByTestId("not-posted")).toBeNull();
    await h.analytics.flush();
    expect(h.transport.sent.map((e) => e.name)).toContain("bill_split_started");
    expect(id("this-phone")).toBeTruthy();

    // Wanjiru's money arrives.
    fireEvent.click(id(`share-${WANJIRU}`));
    fireEvent.click(await find("confirm-received"));
    await waitFor(() => expect(id("owed").textContent).toBe("KSh 4,282"));
    expect(id(`share-${WANJIRU}`).textContent).toContain("Paid");
  });

  it("by item: the service charge and VAT note reads the same as on the web", async () => {
    const { h, planId, start } = await decidedPlan();
    const squareUps = localSquareUps({ kv: h.kv });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    await find("bill-total");
    fireEvent.click(screen.getByText("By item"));
    expect(await screen.findByText("Fill these in only if they are not already in the prices. Each person pays them in proportion to what they had.")).toBeTruthy();
  });

  it("custom: an amount typed for someone who is then picked as the payer never counts unseen", async () => {
    const { h, planId, start } = await decidedPlan();
    const squareUps = localSquareUps({ kv: h.kv });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.change(await find("bill-total"), { target: { value: "9000" } });
    fireEvent.click(screen.getByText("Custom"));
    // Wanjiru paid, so my line has a fixed-amount field: I type 1,000 for me.
    fireEvent.click((await screen.findAllByText(h.api.plans.get(planId)!.members.find((m) => m.userId === WANJIRU)!.firstName!))[0]!);
    fireEvent.change(await find(`fixed-${me}`), { target: { value: "1000" } });
    await waitFor(() => expect(id(`line-${me}`).textContent).toBe("KSh 1,000"));
    // Then it turns out I paid: my field is gone, so the 1,000 must go too. Everyone pays 3,000.
    fireEvent.click(screen.getByText("I did"));
    await waitFor(() => expect(screen.queryByTestId(`fixed-${me}`)).toBeNull());
    expect(id(`line-${me}`).textContent).toBe("KSh 3,000");
    expect(id(`line-${WANJIRU}`).textContent).toBe("KSh 3,000");
    expect(id(`line-${OTIENO}`).textContent).toBe("KSh 3,000");
  });

  it("custom: an amount that is too high says so and keeps every amount box, so it can be put right (pwalk4 M3)", async () => {
    const { h, planId, start } = await decidedPlan();
    const squareUps = localSquareUps({ kv: h.kv });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.change(await find("bill-total"), { target: { value: "1000" } });
    fireEvent.click(screen.getByText("Custom"));
    const box = (await find(`fixed-${WANJIRU}`)) as HTMLInputElement;
    fireEvent.change(box, { target: { value: "1200" } });
    expect((await find("split-problem")).textContent).toBe("The fixed amounts add up to more than the bill.");
    // The very same box, still being typed in, and nobody's amount is shown while the sum is wrong.
    expect(screen.queryByTestId(`fixed-${WANJIRU}`)).toBe(box);
    expect(box.value).toBe("1200");
    expect(screen.queryByTestId(`fixed-${OTIENO}`)).toBeTruthy();
    expect(screen.queryByTestId(`line-${OTIENO}`)).toBeNull();

    fireEvent.change(box, { target: { value: "120" } });
    await waitFor(() => expect(screen.queryByTestId("split-problem")).toBeNull());
    expect(id(`line-${WANJIRU}`).textContent).toBe("KSh 120");
    expect(id(`line-${me}`).textContent).toBe("KSh 440");
    expect(id(`line-${OTIENO}`).textContent).toBe("KSh 440");
  });

  it("someone else paid: work out my share, nothing saved", async () => {
    const { h, planId, start } = await decidedPlan();
    const squareUps = localSquareUps({ kv: h.kv });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.click((await screen.findAllByText(h.api.plans.get(planId)!.members.find((m) => m.userId === WANJIRU)!.firstName!))[0]!);
    fireEvent.change(id("bill-total"), { target: { value: "9000" } });
    expect((await find("my-share")).textContent).toContain("KSh 3,000");
    expect(screen.queryByTestId("review-split")).toBeNull();
    expect(id("not-collector")).toBeTruthy();
  });

  it("a payer sees the amount, who gets it and what happens next before tapping I've paid", async () => {
    const { h, planId, start } = await decidedPlan();
        const squareUps = localSquareUps({ kv: h.kv, shared: true });
    await squareUps.create(planId, WANJIRU, [me, WANJIRU, OTIENO], {
      collectorName: "Wanjiru", names: { [WANJIRU]: "Wanjiru", [me]: "Amani", [OTIENO]: "Otieno" }, venue: "Saffron Yard",
      payTo: { kind: "mpesa", number: "+254000000222" }, draft: { mode: "even", total: "9,000", tip: 0, members: [WANJIRU, me, OTIENO], fixed: {}, items: [] },
    });
    env.params = { planId };
    const device = fakeDevice();
    render(withPorts(h, { device, squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    expect((await find("pay-over")).textContent).toBe("You pay Wanjiru");
    expect(id("pay-amount").textContent).toBe("KSh 3,000");
    expect(id("pay-to-number").textContent).toBe("+254 000 000 222");
    expect(id("pay-organiser").textContent).toContain("Wanjiru confirms when it arrives");
    expect(id("pay-organiser").textContent).not.toContain("Ask in the plan how to pay them.");
    fireEvent.click(id("copy-number"));
    await waitFor(() => expect(device.shared.at(-1)).toBe("0000000222")); // no clipboard here: the share sheet (which has Copy), in M-Pesa's local form
    fireEvent.click(id("ive-paid"));
    expect((await find("confirm-paid")).textContent).toContain("Only tap this after M-Pesa confirms");
    fireEvent.click(id("ive-paid-confirm"));
    await waitFor(() => expect(id("pay-over").textContent).toBe("Waiting for Wanjiru"));
    expect((await squareUps.get(planId, WANJIRU))!.shares.find((s) => s.memberId === me)!.state).toBe("marked_paid");
  });

  it("a bill with no number says \"their M-Pesa\", and the payer can still say they paid", async () => {
    const { h, planId, start } = await decidedPlan();
    const kept = localSquareUps({ kv: h.kv, shared: true });
    await kept.create(planId, WANJIRU, [me, WANJIRU, OTIENO], {
      collectorName: "Wanjiru", names: { [WANJIRU]: "Wanjiru", [me]: "Amani", [OTIENO]: "Otieno" }, venue: "Saffron Yard",
      payTo: { kind: "mpesa", number: "+254000000222" }, draft: { mode: "even", total: "9,000", tip: 0, members: [WANJIRU, me, OTIENO], fixed: {}, items: [] },
    });
    const squareUps: typeof kept = { ...kept, get: async (...a) => {
      const su = await kept.get(...a);
      return su && { ...su, payTo: { kind: "mpesa", number: "" } };
    } };
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    expect((await find("pay-to-number")).textContent).toBe("their M-Pesa");
    expect(id("pay-organiser").textContent).toContain("Ask in the plan how to pay them.");
    expect(id("pay-organiser").textContent).toContain("In M-Pesa: Send money, KSh 3,000.");
    expect(screen.queryByTestId("copy-number")).toBeNull();
    expect(id("ive-paid")).toBeTruthy();
    fireEvent.click(id("paid-cash"));
    fireEvent.click(await find("ive-paid-confirm"));
    await waitFor(() => expect(id("pay-over").textContent).toBe("Waiting for Wanjiru"));
  });

  it("a bill with no number on a plan that was called off does not send them to the plan's chat, which is closed", async () => {
    const { h, planId, start } = await decidedPlan();
    const kept = localSquareUps({ kv: h.kv, shared: true });
    await kept.create(planId, WANJIRU, [me, WANJIRU, OTIENO], {
      collectorName: "Wanjiru", names: { [WANJIRU]: "Wanjiru", [me]: "Amani", [OTIENO]: "Otieno" }, venue: "Saffron Yard",
      payTo: { kind: "mpesa", number: "+254000000222" }, draft: { mode: "even", total: "9,000", tip: 0, members: [WANJIRU, me, OTIENO], fixed: {}, items: [] },
    });
    const squareUps: typeof kept = { ...kept, get: async (...a) => {
      const su = await kept.get(...a);
      return su && { ...su, payTo: { kind: "mpesa", number: "" } };
    } };
    h.api.plans.get(planId)!.status = "cancelled";
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    expect((await find("pay-to-number")).textContent).toBe("their M-Pesa");
    expect(id("ive-paid")).toBeTruthy();
    expect(id("pay-organiser").textContent).not.toContain("Ask in the plan");
  });

});

describe("Square up: what can go wrong", () => {
  it("says so when the split didn't reach the plan chat, and posts it again", async () => {
    const { h, planId, start } = await decidedPlan();
    const squareUps = localSquareUps({ kv: h.kv });
    await squareUps.create(planId, me, [me, WANJIRU, OTIENO], {
      collectorName: "Amani", names: { [WANJIRU]: "Wanjiru", [me]: "Amani", [OTIENO]: "Otieno" }, venue: "Saffron Yard",
      payTo: { kind: "mpesa", number: "+254000345678" }, draft: { mode: "even", total: "9,000", tip: 0, members: [me, WANJIRU, OTIENO], fixed: {}, items: [] },
    });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    expect((await find("not-posted")).textContent).toContain("hasn't seen the split");
    fireEvent.click(id("post-again"));
    await waitFor(() => expect(screen.queryByTestId("not-posted")).toBeNull());
    expect((h.api.writes(`/plans/${planId}/messages`)[0]!.body as { body: string }).body).toContain("KSh 3,000");
  });

  it("a double tap on Send a reminder sends one reminder, not two", async () => {
    const { h, planId, start } = await decidedPlan();
    const squareUps = localSquareUps({ kv: h.kv });
    await squareUps.create(planId, me, [me, WANJIRU], {
      collectorName: "Amani", names: { [WANJIRU]: "Wanjiru", [me]: "Amani" }, venue: null,
      payTo: { kind: "mpesa", number: "+254000345678" }, draft: { mode: "even", total: "6,000", tip: 0, members: [me, WANJIRU], fixed: {}, items: [] },
    });
    const device = fakeDevice();
    env.params = { planId };
    render(withPorts(h, { device, squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.click(await find(`share-${WANJIRU}`));
    const remind = await find("remind");
    fireEvent.click(remind);
    fireEvent.click(remind);
    await waitFor(() => expect(device.opened.filter((u) => u.includes("wa.me") || u.includes("whatsapp"))).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 100));
    expect((await squareUps.get(planId, me))!.shares.find((s) => s.memberId === WANJIRU)!.remindersSent).toBe(1);
    expect(device.opened).toHaveLength(1);
  });

});

describe("home safe", () => {
  it("'I'm home' with no connection is kept, says the crew wasn't told, and is sent once Plansy can be reached", async () => {
    const { h, planId, start, night } = await decidedPlan();
    const device = fakeDevice();
    env.params = { planId };
    const wrap = withPorts(h, { device, now: () => start + 2 * H });
    render(wrap(<HomeSafeScreen />));
    await find("home-safe");
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    await waitFor(() => expect(device.alerts.get(planId)).toBeTruthy());
    night.setOffline(true);
    fireEvent.click(await find("im-home"));
    expect((await find("home-note")).textContent).toContain("hasn't been told yet");
    expect(id("home-done").textContent).toContain("hasn't been told yet");
    expect(night.callsTo("nightHomeSafe").length).toBeGreaterThan(0);
    expect(night.squareUpNow()).toBeNull();
    cleanup();

    // The app restarts with a connection: the waiting "I'm home" goes out as soon as a night screen opens.
    stopHomeSafeRetries();
    night.setOffline(false);
    const before = night.callsTo("nightHomeSafe").length;
    render(wrap(<HomeSafeScreen />));
    await waitFor(() => expect(night.callsTo("nightHomeSafe").length).toBe(before + 1));
    expect((await find("home-done")).textContent).toContain("Your crew can see it");
    expect(night.as(ME).call("getNight", { params: { planId } })).toMatchObject({ homeSafe: [{ userId: ME }] });
  });

  it("a failed 'I'm home' shows the error and 'Try again now' sends it, once", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    night.failNext("nightHomeSafe", undefined, 1);
    render(withPorts(h, { device: fakeDevice(), now: () => start + 2 * H })(<HomeSafeScreen />));
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    fireEvent.click(await find("im-home"));
    expect((await find("home-note")).textContent).toContain("hasn't been told yet");
    fireEvent.click(await find("tell-again"));
    await waitFor(() => expect(id("home-note").textContent).toContain("Your crew knows you're home"));
    expect(night.callsTo("nightHomeSafe")).toHaveLength(2); // the failed one, then the retry
    expect(screen.queryByTestId("tell-again")).toBeNull();
    // Nothing more goes out once told.
    await new Promise((r) => setTimeout(r, 50));
    expect(night.callsTo("nightHomeSafe")).toHaveLength(2);
  });

  it("'I'm home' with no answer stops saying Sending after 30 seconds, and 'Try again now' sends a new one", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    const open = holdRoute(night, "nightHomeSafe");
    render(withPorts(h, { device: fakeDevice(), now: () => start + 2 * H })(<HomeSafeScreen />));
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    const btn = await find("im-home");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      fireEvent.click(btn);
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      expect(id("home-done-line").textContent).toBe("Sending to your crew…");
      await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    } finally {
      vi.useRealTimers();
    }
    expect(id("home-done-line").textContent).toContain("hasn't been told yet");
    fireEvent.click(id("tell-again"));
    await waitFor(() => expect(id("home-done-line").textContent).toBe("Sending to your crew…"));
    await open();
    expect(night.callsTo("nightHomeSafe")).toHaveLength(2);
    await waitFor(() => expect(id("home-done-line").textContent).toContain("Your crew can see it"));
  });

  it("409 on 'I'm home' says the plan isn't on right now (never 'called off'), and sends nothing more by itself", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    // The organiser opened the plan again: the route answers 409, as it does for a plan called off.
    night.failNext("nightHomeSafe", new ApiCallError(409, "conflict" as never, "This Plan isn't decided yet."), 1);
    render(withPorts(h, { device: fakeDevice(), now: () => start + 2 * H })(<HomeSafeScreen />));
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    fireEvent.click(await find("im-home"));
    expect((await find("home-note")).textContent).toContain("This plan isn't on right now");
    expect(id("home-note").textContent).not.toContain("couldn't reach");
    expect(id("home-note").textContent).not.toContain("called off");
    expect(id("home-done").textContent).toContain("This plan isn't on right now");
    expect(id("home-done").textContent).not.toContain("called off");
    expect(id("home-done").textContent).toContain("Your crew wasn't told");
    // One button: "Check again", not the retry for a lost connection.
    expect(screen.queryByTestId("tell-again")).toBeNull();
    expect(id("check-again").textContent).toBe("Check again");
    await new Promise((r) => setTimeout(r, 50));
    expect(night.callsTo("nightHomeSafe")).toHaveLength(1);
  });

  it.each([403, 404])("%i on 'I'm home' says the person is no longer on the plan, with no retry by itself", async (status) => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    night.failNext("nightHomeSafe", new ApiCallError(status, (status === 403 ? "forbidden" : "not_found") as never, "Not yours."), 1);
    render(withPorts(h, { device: fakeDevice(), now: () => start + 2 * H })(<HomeSafeScreen />));
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    fireEvent.click(await find("im-home"));
    expect((await find("home-note")).textContent).toContain("You're no longer on this plan");
    expect(id("home-note").textContent).not.toContain("couldn't reach");
    expect(screen.queryByTestId("tell-again")).toBeNull();
    expect(id("check-again").textContent).toBe("Check again");
    await new Promise((r) => setTimeout(r, 50));
    expect(night.callsTo("nightHomeSafe")).toHaveLength(1);
  });

  it("after a refusal 'Check again' stays, also when the screen is opened again, and each tap is one route call", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    const wrap = withPorts(h, { device: fakeDevice(), now: () => start + 2 * H });
    night.failNext("nightHomeSafe", new ApiCallError(409, "conflict" as never, "This Plan isn't decided yet."), 2);
    render(wrap(<HomeSafeScreen />));
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    fireEvent.click(await find("im-home"));
    await find("check-again");
    cleanup();

    // The screen opens again in the same run of the app: the button is still there, and nothing was sent by itself.
    render(wrap(<HomeSafeScreen />));
    expect((await find("check-again")).textContent).toBe("Check again");
    expect(id("home-done").textContent).toContain("Your crew wasn't told");
    await new Promise((r) => setTimeout(r, 50));
    expect(night.callsTo("nightHomeSafe")).toHaveLength(1);

    // Still refused: one more call, the same words, the button stays, no background retry.
    fireEvent.click(id("check-again"));
    await waitFor(() => expect(night.callsTo("nightHomeSafe")).toHaveLength(2));
    await waitFor(() => expect(id("home-note").textContent).toContain("This plan isn't on right now"));
    expect(id("check-again")).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(night.callsTo("nightHomeSafe")).toHaveLength(2);

    // The plan is decided again: the next tap tells the crew, and the button goes.
    fireEvent.click(id("check-again"));
    await waitFor(() => expect(id("home-note").textContent).toContain("Your crew knows you're home"));
    expect(night.callsTo("nightHomeSafe")).toHaveLength(3);
    expect(id("home-done").textContent).toContain("Your crew can see it");
    expect(screen.queryByTestId("check-again")).toBeNull();
    expect(screen.queryByTestId("tell-again")).toBeNull();
    expect(night.as(ME).call("getNight", { params: { planId } })).toMatchObject({ homeSafe: [{ userId: ME }] });
  });

  it("refused after the person left the screen: kept to be said on every screen", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    await loadNotTold(h.deps.kv);
    const open = holdRoute(night, "nightHomeSafe");
    night.failNext("nightHomeSafe", new ApiCallError(409, "conflict" as never, "This Plan isn't decided yet."), 1);
    render(withPorts(h, { device: fakeDevice(), now: () => start + 2 * H })(<HomeSafeScreen />));
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    fireEvent.click(await find("im-home"));
    await waitFor(() => expect(id("home-done-line").textContent).toBe("Sending to your crew…"));
    cleanup();
    expect(getNotTold()).toBeNull();
    await open();
    await waitFor(() => expect(notToldText(getNotTold(), ME)?.text).toContain("This plan isn't on right now"));
  });

  it("refused by a retry while the screen is open: the screen stops saying we'll keep trying", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    night.failNext("nightHomeSafe", undefined, 1);
    const wrap = withPorts(h, { device: fakeDevice(), now: () => start + 2 * H });
    render(wrap(<HomeSafeScreen />));
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    fireEvent.click(await find("im-home"));
    await find("tell-again");
    night.failNext("nightHomeSafe", new ApiCallError(403, "forbidden" as never, "Not yours."), 1);
    await act(async () => void (await retryHomeSafe(night.routed(h.client, ME), h.deps.kv, ME)));
    expect(id("home-done-line").textContent).toContain("You're no longer on this plan");
    expect(id("home-done-line").textContent).not.toContain("keep trying");
  });

  it("'Check again' that is itself the end of the session keeps the message", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    await loadNotTold(h.deps.kv);
    night.failNext("nightHomeSafe", new ApiCallError(409, "conflict" as never, "This Plan isn't decided yet."), 1);
    render(withPorts(h, { device: fakeDevice(), now: () => start + 2 * H })(<HomeSafeScreen />));
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    fireEvent.click(await find("im-home"));
    await find("check-again");
    // The server ends the session during the call, before the note of it is written.
    night.failNext("nightHomeSafe", new ApiCallError(401, "unauthorised" as never, "Sign in first."), 1);
    await keepNotTold(memoryKv(), ME);
    vi.spyOn(h.deps.session, "accountId").mockReturnValue(null);
    fireEvent.click(id("check-again"));
    await waitFor(() => expect(getNotTold()?.homes.map((x) => x.planId)).toEqual([planId]));
  });

  it("a tap over 12 hours old is not sent from here either, and no button offers it", async () => {
    const { h, planId, night } = await decidedPlan();
    env.params = { planId };
    await saveHomeSafe(h.deps.kv, ME, planId, { on: true, at: 1, homeAt: Date.now() - 13 * H, snoozedAt: null, told: false });
    render(withPorts(h, { device: fakeDevice(), now: Date.now })(<HomeSafeScreen />));
    await waitFor(() => expect(id("home-done-line").textContent).toMatch(/more than 12 hours.*Your crew wasn't told/));
    expect(screen.queryByTestId("tell-again")).toBeNull();
    expect(screen.queryByTestId("check-again")).toBeNull();
    expect(night.callsTo("nightHomeSafe")).toHaveLength(0);
  });

  it("the night card says the crew wasn't told after a refusal, and 'not posted yet' only while it is still waiting", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    const wrap = withPorts(h, { device: fakeDevice(), now: () => start + 2 * H });
    night.failNext("nightHomeSafe", new ApiCallError(403, "forbidden" as never, "Not yours."), 1);
    render(wrap(<HomeSafeScreen />));
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    fireEvent.click(await find("im-home"));
    await find("check-again");
    cleanup();

    render(wrap(<PlanDirectionsScreen />));
    await waitFor(() => expect(id("go-home-safe").textContent).toContain("You're home. Your crew wasn't told."));
    expect(id("go-home-safe").textContent).not.toContain("Not posted to your crew yet");
    cleanup();

    // A new run of the app with no connection: nothing was refused in this run, so it is still waiting.
    stopHomeSafeRetries();
    night.setOffline(true);
    render(wrap(<PlanDirectionsScreen />));
    await waitFor(() => expect(id("go-home-safe").textContent).toContain("You're home. Not posted to your crew yet."));
  });

  it("turns the check on, sets two alerts, and 'I'm home' tells the crew with one route call and words only", async () => {
    const { h, planId, start, night } = await decidedPlan();
    const device = fakeDevice();
    let now = start + H;
    env.params = { planId };
    render(withPorts(h, { device, now: () => now })(<HomeSafeScreen />));
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    await waitFor(() => expect(device.alerts.get(planId)).toEqual([start + 2 * H, start + 2.5 * H]));
    expect(id("check-times").textContent).toContain("First check at 10pm");
    cleanup();

    now = start + 2 * H + 60_000;
    render(withPorts(h, { device, now: () => now })(<HomeSafeScreen />));
    fireEvent.click(await find("im-home"));
    await waitFor(() => expect(id("home-done")).toBeTruthy());
    expect(night.callsTo("nightHomeSafe")).toHaveLength(1);
    expect(night.callsTo("nightHomeSafe")[0]!.req).toEqual({ params: { planId } }); // no body, no place
    expect(h.api.writes(`/plans/${planId}/messages`)).toHaveLength(0);
    expect(device.alerts.has(planId)).toBe(false);
    await h.analytics.flush();
    expect(h.transport.sent.map((e) => e.name)).toContain("home_safe_confirmed");
  });

  it("switched on after the night has ended: the first check is now, no time already gone, and no 'you didn't answer' (pxwalk11)", async () => {
    const { h, planId, start } = await decidedPlan();
    const device = fakeDevice();
    env.params = { planId };
    // Two hours ahead of the start is when the night ends (10pm); this is an hour and a half after that.
    const late = start + 3.5 * H;
    render(withPorts(h, { device, now: () => late })(<HomeSafeScreen />));
    fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
    await waitFor(() => expect(device.alerts.get(planId)).toEqual([late, late + 0.5 * H]));
    expect((await find("check-times")).textContent).toMatch(/The first check is now\. We ask once more at ([A-Z][a-z]{2} )?12am\./);
    expect(id("check-times").textContent).not.toContain("First check at");
    // The times already gone are not offered.
    expect(id("check-times").textContent).not.toContain("When it ends");
    expect(id("check-times").textContent).not.toContain("1 h later");
    expect(id("check-times").textContent).toContain("2 h later");
    expect(id("home-check").textContent).not.toContain("You didn't answer the check");
  });

  it("once the first check has passed it is said as past, and the chosen time stays in view (pxwalk11)", async () => {
    const { h, planId, start } = await decidedPlan();
    env.params = { planId };
    await saveHomeSafe(h.deps.kv, ME, planId, { on: true, at: start + 2 * H, homeAt: null, snoozedAt: null, told: false });
    render(withPorts(h, { device: fakeDevice(), now: () => start + 3.25 * H })(<HomeSafeScreen />));
    expect((await find("check-times")).textContent).toContain("The first check was at 10pm");
    expect(id("check-times").textContent).toContain("When it ends (10pm)");
  });

  // The night ends at 10pm (two hours after the start).
  it.each([
    [2.5, [["1 h later", "11pm", 3], ["2 h later", "12am", 4]]],
    [3.5, [["2 h later", "12am", 4]]],
  ] as const)("switched on %s hours after the start: each later choice names the time it sets, over midnight too (pxwalk11)", async (hours, choices) => {
    for (const [label, clock, end] of choices) {
      const { h, planId, start } = await decidedPlan();
      const device = fakeDevice();
      env.params = { planId };
      render(withPorts(h, { device, now: () => start + hours * H })(<HomeSafeScreen />));
      fireEvent.click(await screen.findByRole("switch", { name: "Ask if I got home" }));
      const chip = await screen.findByText(new RegExp(`^${label} \\(([A-Z][a-z]{2} )?${clock}\\)$`));
      fireEvent.click(chip);
      await waitFor(() => expect(device.alerts.get(planId)).toEqual([start + end * H, start + (end + 0.5) * H]));
      expect(id("check-times").textContent).toMatch(new RegExp(`First check at ([A-Z][a-z]{2} )?${clock}\\.`));
      cleanup();
    }
  });

  it("a tap on the chosen time that has gone does nothing: the check is not started again (pxwalk11)", async () => {
    const { h, planId, start } = await decidedPlan();
    const device = fakeDevice();
    env.params = { planId };
    const saved = { on: true, at: start + 2 * H, homeAt: null, snoozedAt: null, told: false };
    await saveHomeSafe(h.deps.kv, ME, planId, saved);
    render(withPorts(h, { device, now: () => start + 3.25 * H })(<HomeSafeScreen />));
    fireEvent.click(await screen.findByText("When it ends (10pm)"));
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(await loadHomeSafe(h.deps.kv, ME, planId)).toEqual(saved);
    expect(id("check-times").textContent).toContain("The first check was at 10pm");
    expect(id("home-check").textContent).toContain("You didn't answer the check");
    expect(device.alerts.has(planId)).toBe(false);
  });

  it.each([
    [1, /^The first check is now\. We ask once more at 10:30pm\.$/],
    [29, /^The first check was at 10pm\. We ask once more at 10:30pm\.$/],
  ] as const)("%s minutes after the first check it is said rightly (pxwalk11)", async (minutes, words) => {
    const { h, planId, start } = await decidedPlan();
    env.params = { planId };
    await saveHomeSafe(h.deps.kv, ME, planId, { on: true, at: start + 2 * H, homeAt: null, snoozedAt: null, told: false });
    render(withPorts(h, { device: fakeDevice(), now: () => start + 2 * H + minutes * MIN })(<HomeSafeScreen />));
    expect(await screen.findByText(words)).toBeTruthy();
  });

  /** The check set for 10pm, and a friend asking "Home safe?" while the clock is `now.at`. */
  async function askedWithCheckOn(now: { at: number }) {
    const { h, planId, start, night } = await nightAt((s) => s + H);
    night.as(WANJIRU).call("nightAskHomeSafe", { params: { planId } });
    env.params = { planId };
    await saveHomeSafe(h.deps.kv, ME, planId, { on: true, at: start + 2 * H, homeAt: null, snoozedAt: null, told: false });
    const device = fakeDevice();
    now.at = start + H;
    const wrap = withPorts(h, { device, now: () => now.at });
    render(wrap(<HomeSafeScreen />));
    await find("not-yet");
    return { h, planId, start, device, wrap };
  }
  const notYetAt = async (now: { at: number }, at: number) => {
    now.at = at;
    fireEvent.click(await find("not-yet"));
    const ask = new Date(at + 30 * MIN + 3 * H).toISOString().slice(11, 16).split(":").map(Number) as [number, number];
    expect((await find("home-note")).textContent).toBe(`We'll ask again at ${ask[0] % 12 || 12}${ask[1] ? `:${String(ask[1]).padStart(2, "0")}` : ""}${ask[0] < 12 ? "am" : "pm"}.`);
  };

  it("'Not yet' before the first check keeps that check's alerts, twice over, until 'I'm home' clears them all (pxwalk11)", async () => {
    const now = { at: 0 };
    const { planId, start, device, wrap } = await askedWithCheckOn(now);
    const first = start + 2 * H;
    await notYetAt(now, start + H);
    await waitFor(() => expect(device.alerts.get(planId)).toEqual([start + 1.5 * H, first, first + 30 * MIN]));
    expect(id("check-times").textContent).toContain("First check at 10pm");
    await notYetAt(now, start + 1.25 * H);
    await waitFor(() => expect(device.alerts.get(planId)).toEqual([start + 1.75 * H, first, first + 30 * MIN]));
    // Opened again between that ask and the first check: it asks, and still promises 10pm.
    cleanup();
    now.at = start + 1.9 * H;
    render(wrap(<HomeSafeScreen />));
    expect((await find("check-times")).textContent).toContain("First check at 10pm");
    fireEvent.click(await find("im-home"));
    await find("home-done");
    await waitFor(() => expect(device.alerts.has(planId)).toBe(false));
  });

  it.each([
    ["at the first check", 0],
    ["after the first check", 10],
  ] as const)("'Not yet' %s asks once, 30 minutes later, and 'I'm home' leaves no alert (pxwalk11)", async (_, minutes) => {
    const now = { at: 0 };
    const { planId, start, device } = await askedWithCheckOn(now);
    const tapped = start + 2 * H + minutes * MIN;
    await notYetAt(now, tapped);
    await waitFor(() => expect(device.alerts.get(planId)).toEqual([tapped + 30 * MIN]));
    fireEvent.click(id("im-home"));
    await find("home-done");
    await waitFor(() => expect(device.alerts.has(planId)).toBe(false));
  });

  it("the check switched off after 'Not yet' leaves no alert and takes the promise to ask again away (pxwalk11)", async () => {
    const now = { at: 0 };
    const { planId, start, device } = await askedWithCheckOn(now);
    await notYetAt(now, start + H);
    await waitFor(() => expect(device.alerts.get(planId)).toHaveLength(3));
    fireEvent.click(screen.getByRole("switch", { name: "Ask if I got home" }));
    await waitFor(() => expect(device.alerts.has(planId)).toBe(false));
    expect(screen.queryByTestId("home-note")).toBeNull();
    expect(screen.queryByTestId("check-times")).toBeNull();
  });

  it("another time chosen after 'Not yet' takes the promise to ask again away with its alert (pxwalk11)", async () => {
    const now = { at: 0 };
    const { planId, start, device } = await askedWithCheckOn(now);
    await notYetAt(now, start + H);
    fireEvent.click(screen.getByText("1 h later (11pm)"));
    await waitFor(() => expect(device.alerts.get(planId)).toEqual([start + 3 * H, start + 3.5 * H]));
    expect(screen.queryByTestId("home-note")).toBeNull();
  });

  it("alerts still being set when 'I'm home' is tapped don't come back after it (pxwalk11)", async () => {
    const now = { at: 0 };
    const { planId, start, device } = await askedWithCheckOn(now);
    const set = device.scheduleAlerts.bind(device);
    let release!: () => void;
    const slow = new Promise<void>((r) => (release = r));
    const held = vi.spyOn(device, "scheduleAlerts").mockImplementationOnce(async (...a) => {
      await slow;
      return set(...a);
    });
    await notYetAt(now, start + H).catch(() => undefined);
    await waitFor(() => expect(held).toHaveBeenCalled());
    fireEvent.click(id("im-home"));
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    await act(async () => release());
    await find("home-done");
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(device.alerts.has(planId)).toBe(false);
  });

  it("keeps a trusted contact on this phone only and checks the number", async () => {
    const { h, planId, start } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start })(<HomeSafeScreen />));
    fireEvent.change(await find("contact-phone"), { target: { value: "12" } });
    fireEvent.click(id("contact-save"));
    expect(await screen.findByText("Type a phone number, like 0712 345 678.")).toBeTruthy();
    fireEvent.change(id("contact-name"), { target: { value: "Mum" } });
    fireEvent.change(id("contact-phone"), { target: { value: "0000 345 678" } });
    fireEvent.click(id("contact-save"));
    expect((await find("contact")).textContent).toContain("Mum · +254 000 345 678");
    expect(h.api.calls.some((c: { body: unknown }) => JSON.stringify(c.body ?? "").includes("345678"))).toBe(false);
    await act(async () => undefined);
  });
});

// ---------------------------------------------------------------------------------------------------
// plnight-mobile: the night and Square up on the real routes. The night fake checks every request and
// answer against packages/contracts, so these run the screens through the shared typed client.
// ---------------------------------------------------------------------------------------------------

const MIN = 60_000;

describe("the night card from the routes", () => {
  it("shows the plan from the plan routes and who is here and home safe from getNight", async () => {
    const { h, planId, start, venue, night } = await decidedPlan();
    night.as(WANJIRU).call("nightHere", { params: { planId } });
    night.as(OTIENO).call("nightHere", { params: { planId } });
    night.as(OTIENO).call("nightHomeSafe", { params: { planId } });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 30 * MIN })(<PlanDirectionsScreen />));
    expect((await find("night-venue")).textContent).toBe(venue);
    await waitFor(() => expect(id("here-list").textContent).toMatch(/^Here now: /));
    expect(id("here-list").textContent).toContain("Wanjiru");
    expect(id("home-safe-list").textContent).toContain("Otieno");
    expect(night.callsTo("getNight")).toHaveLength(1);
    // Words and times only: nothing the phone sends carries a place.
    expect(JSON.stringify(night.log.map((l) => l.req))).not.toMatch(/lat|lng|location/i);
  });

  it("the saved card opens with no network and asks the night routes nothing", async () => {
    const { h, planId, start, venue, night } = await decidedPlan();
    env.params = { planId };
    const wrap = withPorts(h, { device: fakeDevice(), now: () => start - 2 * H });
    render(wrap(<PlanDirectionsScreen />));
    await waitFor(() => expect(id("booking-code").textContent).toMatch(/^PLS-/));
    const code = id("booking-code").textContent;
    await cardSaved(h, planId);
    cleanup();
    forgetPlanMemory();
    h.api.setOffline(true);
    night.setOffline(true);
    env.net = { isConnected: false, isInternetReachable: false };
    const before = night.log.length;
    render(wrap(<PlanDirectionsScreen />));
    expect((await find("night-venue")).textContent).toBe(venue);
    expect(id("booking-code").textContent).toBe(code);
    expect(id("saved-copy").textContent).toContain("You're offline");
    expect(night.log.length).toBe(before);
  });

  it("when the marks can't be read it says so and reading again works", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.setOffline(true);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 30 * MIN })(<PlanDirectionsScreen />));
    expect((await find("marks-error")).textContent).toContain("Can't check who's here");
    night.setOffline(false);
    night.as(WANJIRU).call("nightHere", { params: { planId } });
    fireEvent.click(id("marks-retry"));
    await waitFor(() => expect(id("here-list").textContent).toContain("Wanjiru"));
    expect(screen.queryByTestId("marks-error")).toBeNull();
  });
});

describe("leave now, from the trip time", () => {
  /** Opens the card with the clock set `minBefore` minutes before the 8pm start. */
  async function openAt(minBefore: number, o: { travel?: number } = {}) {
    const p = await decidedPlan();
    if (o.travel) await p.h.kv.set(`tonightly.night.travel.${ME}.${p.planId}`, String(o.travel));
    env.params = { planId: p.planId };
    const device = fakeDevice();
    render(withPorts(p.h, { device, now: () => p.start - minBefore * MIN })(<PlanDirectionsScreen />));
    await find("night-venue");
    return { ...p, device };
  }

  it("with no answer, uses 45 minutes: an hour before it says when to leave", async () => {
    await openAt(60);
    expect((await find("phase-line")).textContent).toBe("Leave in about 15 min, at 7:15pm, to be there on time");
    expect(screen.queryByTestId("leave-now-go")).toBeNull();
  });

  it("at the leave time it says Leave now and the button opens directions to the venue's place", async () => {
    const { device, h } = await openAt(44);
    expect((await find("phase-line")).textContent).toBe("Leave now. Starts in 44 min.");
    await placeRead();
    tap(id("leave-now-go"));
    tap(await find("maps-google"));
    await waitFor(() => expect(device.opened.at(-1)).toBe("https://www.google.com/maps/dir/?api=1&destination=-1.26%2C36.8"));
    await h.analytics.flush();
    expect(h.transport.sent.map((e) => e.name)).toContain("leave_now_tapped");
  });

  it("a 20 minute trip moves it: the same clock still has 24 minutes to go", async () => {
    await openAt(44, { travel: 20 });
    // The stored trip time loads after the card shows: until then the line uses the default.
    await waitFor(() => expect(id("phase-line").textContent).toBe("Leave in about 24 min, at 7:40pm, to be there on time"));
  });

  it("a 90 minute trip says Leave now an hour and a half before", async () => {
    await openAt(90, { travel: 90 });
    // The stored trip time loads after the card shows: until then the line uses the default.
    await waitFor(() => expect(id("phase-line").textContent).toBe("Leave now. Starts in 1 h 30 min."));
  });

  it("picking the trip time changes the line at once and is kept on this phone for this plan", async () => {
    const { h, planId, start } = await openAt(50);
    expect((await find("phase-line")).textContent).toBe("Leave in about 5 min, at 7:15pm, to be there on time"); // the 45 minute default
    expect(id("travel").textContent).toContain("Until you say, we use 45 minutes.");
    fireEvent.click(screen.getByText("20 min"));
    await waitFor(() => expect(id("phase-line").textContent).toBe("Leave in about 30 min, at 7:40pm, to be there on time"));
    await waitFor(async () => expect(await h.kv.get(`tonightly.night.travel.${ME}.${planId}`)).toBe("20"));
    cleanup();
    render(withPorts(h, { device: fakeDevice(), now: () => start - 50 * MIN })(<PlanDirectionsScreen />));
    await waitFor(() => expect(id("phase-line").textContent).toBe("Leave in about 30 min, at 7:40pm, to be there on time"));
  });

  it("more than two hours out there is no leave line, only when it starts; once it's on there is none either", async () => {
    await openAt(5 * 60);
    expect((await find("phase-line")).textContent).toBe("Starts in 5 h");
    cleanup();
    await openAt(-30);
    expect((await find("phase-line")).textContent).toBe("It's on now. Have a good one.");
  });
});

describe("directions and ride links", () => {
  it("open the venue's own place in the map and ride apps as plain links, and call no paid service", async () => {
    const { h, planId, start } = await decidedPlan();
    const device = fakeDevice();
    env.params = { planId };
    render(withPorts(h, { device, now: () => start - 90 * MIN })(<PlanDirectionsScreen />));
    await find("act-directions");
    await placeRead();
    tap(id("act-directions"));
    tap(await find("maps-google"));
    tap(id("maps-apple"));
    tap(id("act-ride"));
    tap(await find("ride-uber"));
    tap(id("ride-bolt"));
    tap(id("ride-little"));
    await waitFor(() => expect(device.opened).toHaveLength(5));
    const [google, apple, uber, bolt, little] = device.opened;
    expect(google).toBe("https://www.google.com/maps/dir/?api=1&destination=-1.26%2C36.8");
    expect(apple).toMatch(/^https:\/\/maps\.apple\.com\/\?daddr=-1\.26%2C36\.8&q=/);
    expect(uber).toMatch(/^https:\/\/m\.uber\.com\/ul\/\?action=setPickup&pickup=my_location&dropoff\[latitude\]=-1\.26&dropoff\[longitude\]=36\.8&dropoff\[nickname\]=/);
    expect(bolt).toBe("https://bolt.eu/");
    expect(little).toBe("https://little.africa/");
    // The phone never calls those hosts itself: its only calls go to Plansy's own API.
    expect(h.api.calls.every((c: { path: string }) => c.path.startsWith("/"))).toBe(true);
    for (const url of device.opened) expect(url).not.toMatch(/api[_-]?key|token|maps\.googleapis|developer|\/v\d\//i);
  });
});

describe("We're here", () => {
  it("is not offered until the night is close, then sends its route call once even on a double tap", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start - 3 * 24 * H })(<PlanDirectionsScreen />));
    await find("night-venue");
    expect(screen.queryByTestId("were-here")).toBeNull();
    cleanup();

    render(withPorts(h, { device: fakeDevice(), now: () => start - 30 * MIN })(<PlanDirectionsScreen />));
    const btn = await find("were-here");
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(screen.getByText("You're here. Your crew can see it.")).toBeTruthy());
    expect(night.callsTo("nightHere")).toHaveLength(1);
    expect(night.callsTo("nightHere")[0]!.req).toEqual({ params: { planId } });
    expect(screen.queryByTestId("were-here")).toBeNull();
    expect(id("here-list").textContent).toBe("Here now: You");
  });

  it("a failed call shows the error and the same button tries again", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.failNext("nightHere");
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 10 * MIN })(<PlanDirectionsScreen />));
    fireEvent.click(await find("were-here"));
    expect((await find("here-error")).textContent).toContain("Try again in a moment");
    expect(id("were-here").textContent).toContain("Try again");
    expect(night.as(ME).call("getNight", { params: { planId } })).toMatchObject({ here: [] });
    fireEvent.click(id("were-here"));
    await waitFor(() => expect(screen.getByText("You're here. Your crew can see it.")).toBeTruthy());
    expect(night.callsTo("nightHere")).toHaveLength(2);
    expect(screen.queryByTestId("here-error")).toBeNull();
  });

  it("with no connection says so in plain words and keeps the button", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 10 * MIN })(<PlanDirectionsScreen />));
    await find("were-here");
    night.setOffline(true);
    fireEvent.click(id("were-here"));
    expect((await find("here-error")).textContent).toContain("can't reach");
    expect(id("were-here")).toBeTruthy();
  });
});

describe("Square up with guests who came by the plan link", () => {
  const GUEST = "66666666-0000-4000-8000-000000000001";
  const MAYBE = "66666666-0000-4000-8000-000000000002";
  const LINK_GUESTS = [
    { guestId: GUEST, firstName: "Testguest", state: "in" as const },
    { guestId: MAYBE, firstName: "Latecomer", state: "invited" as const },
    { guestId: "66666666-0000-4000-8000-000000000003", firstName: "Gone", state: "out" as const },
    { guestId: "66666666-0000-4000-8000-000000000004", firstName: "Waiting", state: "in" as const, approved: false },
  ];
  async function withGuests() {
    const p = await decidedPlan();
    const night = fakeNightApi({ members: [ME, WANJIRU, OTIENO], linkGuests: LINK_GUESTS });
    nights.set(p.h, night);
    env.params = { planId: p.planId };
    return { ...p, night };
  }

  it("the organiser's split starts with the guests who are in, and says how they see it", async () => {
    const { h, planId, start, night } = await withGuests();
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.change(await find("bill-total"), { target: { value: "8,000" } });
    await waitFor(() => expect(id("split-lines").textContent).toContain("Testguest (guest)"));
    expect(screen.getByText("Who's in the split · 4")).toBeTruthy();
    expect(screen.getByText("Latecomer (guest) isn't in the split.")).toBeTruthy();
    expect(document.body.textContent).not.toContain("Gone");
    expect(document.body.textContent).not.toContain("Waiting (guest)");
    // A guest can owe a share but cannot have paid the bill.
    expect(screen.getByLabelText("Who paid the bill").textContent).not.toContain("Testguest");
    expect(document.body.textContent).toContain("Guests in the split see it on the plan link.");
    fireEvent.change(id("pay-number"), { target: { value: "0000 345 678" } });
    fireEvent.click(screen.getByRole("switch", { name: "Post this number in the plan chat" }));
    fireEvent.click(id("review-split"));
    expect((await find("confirm-split")).textContent).toContain("Guests don't see the chat: send them the plan link, where they see their amount and this number.");
    fireEvent.click(id("share-split"));
    await waitFor(() => expect(id(`share-${GUEST}`).textContent).toContain("Testguest (guest)"));
    expect((night.callsTo("createSquareUp")[0]!.req as { body: { split: { members: string[] } } }).body.split.members).toEqual([ME, WANJIRU, OTIENO, GUEST]);
    const posted = h.api.writes(`/plans/${planId}/messages`);
    expect((posted[0]!.body as { body: string }).body).toContain("Testguest KSh 2,000");
    expect((posted[0]!.body as { body: string }).body).not.toContain("(guest)");
  });

  it("says when the guests did not load, and Reload adds them", async () => {
    const { h, start, night } = await withGuests();
    night.failNext("listPlanGuests");
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    expect((await find("guests-error")).textContent).toContain("Guests who joined by the link didn't load, so they aren't listed. That didn't work on our side. Try again in a moment. Reload this screen to add them.");
    expect(screen.getByText("Who's in the split · 3")).toBeTruthy();
    fireEvent.click(id("reload-guests"));
    await waitFor(() => expect(screen.getByText("Who's in the split · 4")).toBeTruthy());
    expect(screen.queryByTestId("guests-error")).toBeNull();
  });

  it("a member is told what to do about guests who aren't in the split, by who paid the bill", async () => {
    const { h, start, night } = await withGuests();
    // The same plan, organised by Wanjiru, with the server's count of who is coming.
    const names = [{ firstName: "Amani", guest: false }, { firstName: "Testguest", guest: true }];
    nights.set(h, { ...night, routed: (base, as) => {
      const api = night.routed(base, as);
      return { call: async (name: never, req: never) => {
        const out = (await api.call(name, req)) as { plan?: { members: Array<{ userId: string; role: string }> } };
        return name !== "getPlan" ? out : { plan: { ...out.plan, organiserId: WANJIRU, myRole: "member", coming: { count: 4, maybe: 0, setByHand: false, names },
          members: out.plan!.members.map((m) => ({ ...m, role: m.userId === WANJIRU ? "organiser" : "member" })) } };
      } } as unknown as typeof api;
    } });
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    const pay = (name: string) => fireEvent.click(within(screen.getByLabelText("Who paid the bill")).getByText(name));
    const iPaid = "Guest Testguest isn't in this split. Take their part off the bill first, or everyone else pays too much. Then ask them for it directly.";
    expect((await find("guests-left-out")).textContent).toBe(iPaid);
    pay("Wanjiru");
    expect(id("guests-left-out").textContent).toBe("Guest Testguest isn't in this split. Only Wanjiru can add them: ask Wanjiru to share the split.");
    pay("Otieno");
    expect(id("guests-left-out").textContent).toBe("Guest Testguest isn't in this split. Take their part off the bill to see your right share. Otieno needs to do the same, and ask them for it directly.");
    pay("I did");
    expect(id("guests-left-out").textContent).toBe(iPaid);
    expect(night.callsTo("listPlanGuests")).toHaveLength(0);
  });

  it("a payer sees which line is a guest's", async () => {
    const { h, planId, start, night } = await withGuests();
    night.as(WANJIRU).call("createSquareUp", {
      params: { planId },
      body: { split: { mode: "even", members: [WANJIRU, ME, GUEST], totalCents: 900_000 }, payToNumber: "+254000000222", shareNumber: true },
    });
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    await waitFor(() => expect(id(`share-${GUEST}`).textContent).toContain("Testguest (guest)"));
    expect(id(`share-${WANJIRU}`).textContent).not.toContain("(guest)");
  });
});

describe("Square up on the routes", () => {
  it("the person who paid sends one create call with the split, posts it in the plan chat, and sees a payer's I paid tick", async () => {
    const { h, planId, start, night, venue } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H, pollMs: 40 })(<SquareUpScreen />));
    fireEvent.change(await find("bill-total"), { target: { value: "11,680" } });
    await waitFor(() => expect(id("split-total").textContent).toContain("Total KSh 11,680"));
    fireEvent.change(id("pay-number"), { target: { value: "0000 345 678" } });
    fireEvent.click(screen.getByRole("switch", { name: "Post this number in the plan chat" }));
    fireEvent.click(id("review-split"));
    const share = await find("share-split");
    fireEvent.click(share);
    fireEvent.click(share);
    await waitFor(() => expect(id("owed").textContent).toBe("KSh 7,786"));
    expect(night.callsTo("createSquareUp")).toHaveLength(1);
    expect(night.callsTo("createSquareUp")[0]!.req).toEqual({
      params: { planId },
      body: { split: { mode: "even", members: [ME, WANJIRU, OTIENO], totalCents: 1_168_000, tip: { kind: "none" } }, payToNumber: "+254000345678", shareNumber: true, venueName: venue },
    });
    const posted = h.api.writes(`/plans/${planId}/messages`);
    expect(posted).toHaveLength(1);
    expect((posted[0]!.body as { body: string }).body).toContain("Please send it to Amani on M-Pesa");
    await waitFor(() => expect(night.callsTo("squareUpPosted")).toHaveLength(1));
    expect(screen.queryByTestId("not-posted")).toBeNull();
    expect(id("ticks-note")).toBeTruthy();

    // Wanjiru, on her own phone, taps "I've paid". The organiser sees the tick without doing anything.
    night.as(WANJIRU).call("squareUpShare", { params: { planId, userId: WANJIRU }, body: { action: "mark_paid" } });
    await waitFor(() => expect(id(`share-${WANJIRU}`).textContent).toContain("Says paid"), { timeout: 3000 });
    expect(id(`share-${OTIENO}`).textContent).toContain("Not paid yet");
    expect(id("owed").textContent).toBe("KSh 7,786"); // a tick is not money: still owed until the organiser confirms

    fireEvent.click(id(`share-${WANJIRU}`));
    fireEvent.click(await find("confirm-received"));
    await waitFor(() => expect(id("owed").textContent).toBe("KSh 3,893"));
    expect(night.callsTo("squareUpShare").filter((c) => (c.req as { body: { action: string } }).body.action === "confirm")).toHaveLength(1);
    expect(night.squareUpNow()!.shares.find((s) => s.memberId === WANJIRU)!.state).toBe("confirmed");
  });

  it("a payer sees the amount and the organiser's number, copies each, and I've paid sends one call that the organiser then sees", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.as(WANJIRU).call("createSquareUp", {
      params: { planId },
      body: { split: { mode: "even", members: [WANJIRU, ME, OTIENO], totalCents: 900_000 }, payToNumber: "+254000000222", shareNumber: true, venueName: "Saffron Yard" },
    });
    const device = fakeDevice({ clipboard: true });
    env.params = { planId };
    render(withPorts(h, { device, now: () => start + 4 * H })(<SquareUpScreen />));
    expect((await find("pay-over")).textContent).toBe("You pay Wanjiru");
    expect(id("pay-amount").textContent).toBe("KSh 3,000");
    expect(id("pay-to-number").textContent).toBe("+254 000 000 222");
    expect(id("pay-organiser").textContent).toContain("never touches the money and never asks for your PIN");
    tap(id("copy-number"));
    await waitFor(() => expect(device.copied).toEqual(["0000000222"]));
    tap(id("copy-amount"));
    await waitFor(() => expect(device.copied).toEqual(["0000000222", "3000"]));
    await waitFor(() => expect(id("copy-amount").textContent).toBe("Copied"));

    tap(id("ive-paid"));
    const sure = await find("confirm-paid");
    expect(sure.textContent).toContain("Only tap this after M-Pesa confirms");
    const yes = id("ive-paid-confirm");
    tap(yes);
    fireEvent.click(yes);
    await waitFor(() => expect(id("pay-over").textContent).toBe("Waiting for Wanjiru"));
    const paid = night.callsTo("squareUpShare");
    expect(paid).toHaveLength(1);
    expect(paid[0]!.req).toEqual({ params: { planId, userId: ME }, body: { action: "mark_paid", seen: { squareUpId: night.squareUpNow()!.id, due: 3000 } } });
    // The organiser's own phone reads the same Square up.
    const seen = night.as(WANJIRU).call("getSquareUp", { params: { planId } }) as { squareUp: { lines: Array<{ userId: string; state: string }> } };
    expect(seen.squareUp.lines.find((l) => l.userId === ME)!.state).toBe("marked_paid");
  });

  it("the payer sees the reason after \"It hasn't arrived\" (pwfix7)", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    night.as(WANJIRU).call("createSquareUp", {
      params: { planId }, body: { split: { mode: "even", members: [WANJIRU, ME, OTIENO], totalCents: 900_000 }, payToNumber: "+254000000222", shareNumber: true },
    });
    night.as(ME).call("squareUpShare", { params: { planId, userId: ME }, body: { action: "mark_paid" } });
    night.as(WANJIRU).call("squareUpShare", { params: { planId, userId: ME }, body: { action: "not_received" } });
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    expect((await find("not-arrived")).textContent).toBe("Wanjiru says it hasn't arrived. Check your M-Pesa message before you send it again.");
  });

  it("a settled bill has no waiting line (pwfix7)", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    night.as(ME).call("createSquareUp", {
      params: { planId }, body: { split: { mode: "even", members: [ME, WANJIRU], totalCents: 900_000 }, payToNumber: "+254000000222", shareNumber: true },
    });
    night.as(ME).call("squareUpPosted", { params: { planId } });
    night.as(ME).call("squareUpShare", { params: { planId, userId: WANJIRU }, body: { action: "waive" } });
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    await find("collector-head");
    expect(screen.queryByTestId("ticks-note")).toBeNull();
    expect(screen.queryByTestId("this-phone")).toBeNull();
    expect(document.body.textContent).not.toContain("Tap their name");
  });

  it("someone who owed deleted their account: the payer sees the part, is told, and can only confirm it or let it off (pxleftshare)", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    const part = "77777777-0000-4000-8000-000000000001";
    night.as(ME).call("createSquareUp", {
      params: { planId }, body: { split: { mode: "even", members: [ME, WANJIRU, OTIENO], totalCents: 900_000 }, payToNumber: "+254000000222", shareNumber: true },
    });
    night.deletesAccount(OTIENO, part);
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    expect((await find("left-note")).textContent).toBe("Someone in this split deleted their account. Their KSh 3,000 is still in the bill. Ask them for it yourself, or let them off.");
    expect(id("collector-head").textContent).toContain("split evenly by 3");
    expect(id("owed").textContent).toBe("KSh 6,000");
    expect(id(`share-${part}`).textContent).toContain("Someone who left");
    expect(id(`share-${part}`).textContent).toContain("KSh 3,000");
    fireEvent.click(id(`share-${part}`));
    await find("share-actions");
    expect(screen.queryByTestId("remind")).toBeNull();
    fireEvent.click(id("waive"));
    fireEvent.click(await find("waive-yes"));
    await waitFor(() => expect(screen.queryByTestId("left-note")).toBeNull());
    expect(id("owed").textContent).toBe("KSh 3,000");
  });

  it("the payer is gone: everyone else still reads the bill, nobody can pay on it, and anyone can start a new one (pf37a)", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    night.as(WANJIRU).call("createSquareUp", {
      params: { planId }, body: { split: { mode: "even", members: [WANJIRU, ME, OTIENO], totalCents: 900_000 }, payToNumber: "+254000000222", shareNumber: true },
    });
    night.as(OTIENO).call("squareUpShare", { params: { planId, userId: OTIENO }, body: { action: "mark_paid" } });
    night.payerGoes();
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    expect((await find("payer-gone")).textContent).toContain("left the plan or deleted their account");
    expect(id("payer-gone").textContent).not.toContain("no longer in the plan"); // wrong once they come back (pxbill)
    expect(screen.queryByTestId("guests-organiser-only")).toBeNull(); // no guests in this one
    expect(id("my-part").textContent).toBe("Your part: KSh 3,000. Not paid yet.");
    expect(id(`share-${OTIENO}`).textContent).toContain("Says paid, not confirmed");
    expect(screen.queryByTestId("ive-paid")).toBeNull();
    expect(document.body.textContent).not.toContain("+254");
    fireEvent.click(id("start-new"));
    fireEvent.change(await find("bill-total"), { target: { value: "6,000" } });
    fireEvent.change(id("pay-number"), { target: { value: "0000 345 678" } });
    fireEvent.click(screen.getByRole("switch", { name: "Post this number in the plan chat" }));
    fireEvent.click(id("review-split"));
    fireEvent.click(await find("share-split"));
    await waitFor(() => expect(id("collector-head")).toBeTruthy());
    expect(night.callsTo("createSquareUp")).toHaveLength(2);
  });

  it.each([[true, "the organiser"], [false, "another member"]])("the payer is gone from a bill with a guest by link, organiser %s: %s reads who can include the guest (pxbill)", async (organiser) => {
    const { h, planId, start } = await decidedPlan();
    const guest = "66666666-0000-4000-8000-000000000001";
    const night = fakeNightApi({ members: [ME, WANJIRU, OTIENO], linkGuests: [{ guestId: guest, firstName: "Testguest", state: "in" }] });
    nights.set(h, night);
    env.params = { planId };
    if (!organiser) for (const m of h.api.plans.get(planId)!.members) m.role = m.userId === WANJIRU ? "organiser" : "member";
    night.as(WANJIRU).call("createSquareUp", {
      params: { planId }, body: { split: { mode: "even", members: [WANJIRU, ME, guest], totalCents: 900_000 }, payToNumber: "+254000000222", shareNumber: true },
    });
    night.payerGoes();
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    await find("payer-gone");
    expect(id(`share-${guest}`).textContent).toContain("Testguest (guest)");
    if (organiser) expect(screen.queryByTestId("guests-organiser-only")).toBeNull();
    else expect(id("guests-organiser-only").textContent).toBe("Only the organiser can include guests who came by the link. Ask them to start the new one.");
  });

  it("a failed I've paid shows the error in the sheet and Try again sends it", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.as(WANJIRU).call("createSquareUp", { params: { planId }, body: { split: { mode: "even", members: [WANJIRU, ME], totalCents: 600_000 }, payToNumber: "+254000000222", shareNumber: true } });
    night.failNext("squareUpShare");
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    tap(await find("ive-paid"));
    tap(await find("ive-paid-confirm"));
    await waitFor(() => expect(id("confirm-paid").textContent).toContain("Try again in a moment"));
    expect(id("ive-paid-confirm").textContent).toBe("Try again");
    expect(night.squareUpNow()!.shares.find((s) => s.memberId === ME)!.state).toBe("owed");
    tap(id("ive-paid-confirm"));
    await waitFor(() => expect(id("pay-over").textContent).toBe("Waiting for Wanjiru"));
    expect(night.callsTo("squareUpShare")).toHaveLength(2);
  });

  it("splits by item and the shares add up to the bill exactly", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.click(await screen.findByText("By item"));
    fireEvent.change(await find("item-price-0"), { target: { value: "1000.50" } });
    fireEvent.click(id("add-item"));
    fireEvent.change(await find("item-price-1"), { target: { value: "600" } });
    // The second item is shared by two of the three.
    const second = screen.getAllByText("Shared by everyone. Tap names to pick.")[1]!.parentElement!;
    const pick = (name: string) => fireEvent.click(Array.from(second.querySelectorAll("[role=button]")).find((b) => b.textContent === name)!);
    pick("You");
    pick("Wanjiru");
    // 1,000.50 + 600 = 1,600.50, rounded up to KSh 1,601.
    await waitFor(() => expect(id("split-total").textContent).toContain("Total KSh 1,601"));
    const parts = [ME, WANJIRU, OTIENO].map((m) => Number(id(`line-${m}`).textContent!.replace(/[^0-9]/g, "")));
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1601);
    expect(parts[2]).toBeLessThan(parts[0]!); // Otieno didn't share the 600 item
    fireEvent.change(id("pay-number"), { target: { value: "0000 345 678" } });
    fireEvent.click(screen.getByRole("switch", { name: "Post this number in the plan chat" }));
    fireEvent.click(id("review-split"));
    fireEvent.click(await find("share-split"));
    await waitFor(() => expect(night.callsTo("createSquareUp")).toHaveLength(1));
    const body = (night.callsTo("createSquareUp")[0]!.req as { body: { split: { mode: string; items: Array<{ unitPriceCents: number; sharedBy: string[] }> } } }).body;
    expect(body.split.mode).toBe("by_item");
    expect(body.split.items.map((i) => i.unitPriceCents)).toEqual([100_050, 60_000]);
    expect([...body.split.items[1]!.sharedBy].sort()).toEqual([ME, WANJIRU].sort());
    // What the server worked out is what the organiser's screen shows, and it adds up to the bill.
    expect(night.squareUpNow()!.shares.reduce((a, s) => a + s.amount, 0)).toBe(1601);
  });

  it("shares a service charge and VAT in proportion to what each person had", async () => {
    const { h, planId, start } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.click(await screen.findByText("By item"));
    fireEvent.change(await find("item-price-0"), { target: { value: "3,000" } });
    fireEvent.change(id("service-charge"), { target: { value: "300" } });
    fireEvent.change(id("vat"), { target: { value: "480" } });
    await waitFor(() => expect(id("split-total").textContent).toContain("Total KSh 3,780"));
    const parts = [ME, WANJIRU, OTIENO].map((m) => Number(id(`line-${m}`).textContent!.replace(/[^0-9]/g, "")));
    expect(parts).toEqual([1260, 1260, 1260]);
    fireEvent.change(id("vat"), { target: { value: "lots" } });
    await waitFor(() => expect(id("split-problem").textContent).toBe("Type the VAT as an amount, like 450."));
  });

  it("a payer can say they paid in cash", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.as(WANJIRU).call("createSquareUp", { params: { planId }, body: { split: { mode: "even", members: [WANJIRU, ME], totalCents: 600_000 }, payToNumber: "+254000000222", shareNumber: true } });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.click(await find("paid-cash"));
    expect((await find("confirm-paid")).textContent).toContain("Only tap this after you have handed Wanjiru KSh 3,000 in cash. They'll see it and confirm.");
    fireEvent.click(id("ive-paid-confirm"));
    await waitFor(() => expect(id(`share-${ME}`).textContent).toContain("Says paid in cash"));
    expect(night.callsTo("squareUpShare")[0]!.req).toEqual({ params: { planId, userId: ME }, body: { action: "paid_cash", seen: { squareUpId: night.squareUpNow()!.id, due: 3000 } } });
  });

  it("I've paid for a bill that changed meanwhile saves nothing and says so; the next answer is for the new one (pwfix M1)", async () => {
    const { h, planId, start, night } = await decidedPlan();
    const bill = (totalCents: number) => night.as(WANJIRU).call("createSquareUp", { params: { planId }, body: { split: { mode: "even", members: [WANJIRU, ME], totalCents }, payToNumber: "+254000000222", shareNumber: true } });
    bill(550_200);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    tap(await find("ive-paid"));
    expect((await find("confirm-paid")).textContent).toContain("KSh 2,751");
    night.as(WANJIRU).call("discardSquareUp", { params: { planId } });
    bill(1_000_000);
    tap(id("ive-paid-confirm"));
    await waitFor(() => expect(id("pay-box").textContent).toContain("The bill changed. Your part is now KSh 5,000. Have a look, then answer."));
    expect(screen.queryByTestId("ive-paid-confirm")).toBeNull();
    const mine = () => night.squareUpNow()!.shares.find((s) => s.memberId === ME)!.state;
    expect(mine()).toBe("owed");
    tap(id("ive-paid"));
    expect((await find("confirm-paid")).textContent).not.toContain("The bill changed");
    tap(id("ive-paid-confirm"));
    await waitFor(() => expect(mine()).toBe("marked_paid"));
  });

  it("a bill taken back while they were answering: nothing is saved and the calculator says why (pwfix M1)", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.as(WANJIRU).call("createSquareUp", { params: { planId }, body: { split: { mode: "even", members: [WANJIRU, ME], totalCents: 600_000 }, payToNumber: "+254000000222", shareNumber: true } });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.click(await find("ive-paid"));
    await find("confirm-paid");
    night.as(WANJIRU).call("discardSquareUp", { params: { planId } });
    fireEvent.click(id("ive-paid-confirm"));
    await waitFor(() => expect(id("square-up").textContent).toContain("That bill was taken back, so nothing is saved."));
  });

  it("the organiser can say a share was handed to them in cash", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.as(ME).call("createSquareUp", { params: { planId }, body: { split: { mode: "even", members: [ME, WANJIRU], totalCents: 600_000 }, payToNumber: "+254000000333", shareNumber: true } });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.click(await find(`share-${WANJIRU}`));
    fireEvent.click(await find("got-cash"));
    await waitFor(() => expect(id(`share-${WANJIRU}`).textContent).toContain("Paid in cash"));
    expect(night.squareUpNow()!.shares.find((s) => s.memberId === WANJIRU)!.state).toBe("confirmed");
  });

  it("tells the organiser when a payer says they paid in cash, not to check M-Pesa", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.as(ME).call("createSquareUp", { params: { planId }, body: { split: { mode: "even", members: [ME, WANJIRU], totalCents: 600_000 }, payToNumber: "+254000000333", shareNumber: true } });
    night.as(WANJIRU).call("squareUpShare", { params: { planId, userId: WANJIRU }, body: { action: "paid_cash" } });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.click(await find(`share-${WANJIRU}`));
    const sheet = await find("share-actions");
    expect(sheet.textContent).toContain("Wanjiru says they paid you in cash.");
    expect(sheet.textContent).not.toContain("Check your M-Pesa messages first.");
  });

  it("an item can be ordered more than once: How many multiplies the price, from 1 to 100", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.click(await screen.findByText("By item"));
    const many = () => screen.getByLabelText("How many") as HTMLInputElement;
    fireEvent.change(await find("item-price-0"), { target: { value: "400" } });
    expect(many().value).toBe("1");
    fireEvent.change(many(), { target: { value: "" } });
    expect(many().value).toBe("1");
    fireEvent.change(many(), { target: { value: "250" } });
    expect(many().value).toBe("100");
    fireEvent.change(many(), { target: { value: "3" } });
    await waitFor(() => expect(id("split-total").textContent).toContain("Total KSh 1,200"));
    fireEvent.change(id("pay-number"), { target: { value: "0000 345 678" } });
    fireEvent.click(screen.getByRole("switch", { name: "Post this number in the plan chat" }));
    fireEvent.click(id("review-split"));
    fireEvent.click(await find("share-split"));
    await waitFor(() => expect(night.callsTo("createSquareUp")).toHaveLength(1));
    const body = (night.callsTo("createSquareUp")[0]!.req as { body: { split: { items: Array<{ unitPriceCents: number; quantity: number }> } } }).body;
    expect(body.split.items.map((i) => [i.unitPriceCents, i.quantity])).toEqual([[40_000, 3]]);
  });

  it("when it can't be reached shows an error that retries, and never offers a second Square up on top", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.as(WANJIRU).call("createSquareUp", { params: { planId }, body: { split: { mode: "even", members: [WANJIRU, ME], totalCents: 600_000 }, payToNumber: "+254000000222", shareNumber: true } });
    night.setOffline(true);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    expect(await find("square-up-error")).toBeTruthy();
    expect(screen.queryByTestId("review-split")).toBeNull();
    expect(screen.queryByTestId("bill-total")).toBeNull();
    night.setOffline(false);
    fireEvent.click(screen.getByText("Try again"));
    expect((await find("pay-over")).textContent).toBe("You pay Wanjiru");
    expect(screen.queryByTestId("square-up-error")).toBeNull();
  });

  it("when one was already made (a lost reply, or another phone) the refusal is shown and the existing Square up opens", async () => {
    const { h, planId, start, night } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    fireEvent.change(await find("bill-total"), { target: { value: "9000" } });
    fireEvent.change(id("pay-number"), { target: { value: "0000 345 678" } });
    fireEvent.click(screen.getByRole("switch", { name: "Post this number in the plan chat" }));
    // It gets made on the other phone before this one shares.
    night.as(ME).call("createSquareUp", { params: { planId }, body: { split: { mode: "even", members: [ME, WANJIRU, OTIENO], totalCents: 900_000 }, payToNumber: "+254000345678", shareNumber: true } });
    fireEvent.click(id("review-split"));
    fireEvent.click(await find("share-split"));
    expect(await find("owed")).toBeTruthy();
    expect(night.callsTo("createSquareUp")).toHaveLength(2); // the other phone's, then this refused one
    expect(h.api.writes(`/plans/${planId}/messages`)).toHaveLength(0); // nothing was posted for the refused one
  });

  it("with no Square up yet (empty) it opens the calculator", async () => {
    const { h, planId, start } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<SquareUpScreen />));
    expect(await find("bill-total")).toBeTruthy();
    expect(id("split-problem").textContent).toBe("Type the bill total.");
  });
});

describe("pt41: the shared album on the night screen", () => {
  /** The plan client answers getAlbum as the API does with no Storage set up. */
  function withAlbum(h: Harness) {
    const base = h.client;
    const asked: string[] = [];
    (h as { client: typeof base }).client = {
      call: (async (name: string, req: unknown) => {
        if (name === "getAlbum") {
          asked.push(name);
          return { planId: "p", switchedOn: false, canAdd: false, photos: [], limits: { perPerson: 20, perPlan: 200, maxBytes: 5242880 } };
        }
        return base.call(name as never, req as never);
      }) as typeof base.call,
    } as typeof base;
    return asked;
  }

  it("a plan that has happened shows the album (here: photos not switched on, no crash)", async () => {
    const { h, planId, start } = await decidedPlan();
    h.api.plans.get(planId)!.status = "happened";
    const asked = withAlbum(h);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 14 * H })(<PlanDirectionsScreen />));
    expect((await find("album-off")).textContent).toContain("Photos are not switched on here yet.");
    expect(asked).toEqual(["getAlbum"]);
  });

  it("a plan that has not happened has no album, and the album is never asked for", async () => {
    const { h, planId, start } = await decidedPlan();
    const asked = withAlbum(h);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 14 * H })(<PlanDirectionsScreen />));
    // Square up is there from 6am on.
    expect(await find("go-square-up")).toBeTruthy();
    expect(screen.queryByTestId("album")).toBeNull();
    expect(asked).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------
// pt42 (T42): getting home safe is more than a ride link. Going home, share my trip, and "Home safe?".
// ---------------------------------------------------------------------------------------------------

/** The plan of decidedPlan, with a night fake on the same clock as the screen. */
async function nightAt(at: (start: number) => number, o: { states?: Record<string, "in" | "maybe" | "out">; guests?: string[] } = {}) {
  const p = await decidedPlan();
  const clock = at(p.start);
  const night = fakeNightApi({ members: [ME, WANJIRU, OTIENO], now: () => clock, startsAt: p.start, states: o.states, guests: o.guests });
  nights.set(p.h, night);
  return { ...p, night, clock };
}

describe("going home and share my trip", () => {
  it("once the night is on, offers Uber, Bolt and Little with no drop-off and no made-up parameter", async () => {
    const { h, planId, clock } = await nightAt((s) => s + 30 * MIN);
    const device = fakeDevice();
    env.params = { planId };
    render(withPorts(h, { device, now: () => clock })(<PlanDirectionsScreen />));
    await find("going-home");
    for (const k of ["uber", "bolt", "little"]) fireEvent.click(id(`going-home-ride-${k}`));
    await waitFor(() => expect(device.opened).toHaveLength(3));
    expect(device.opened).toEqual(["https://m.uber.com/ul/?action=setPickup&pickup=my_location", "https://bolt.eu/", "https://little.africa/"]);
  });

  it("is not shown days before the night", async () => {
    const { h, planId, start } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start - 3 * 24 * H })(<PlanDirectionsScreen />));
    await find("night-venue");
    expect(screen.queryByTestId("going-home")).toBeNull();
    expect(screen.queryByTestId("share-trip")).toBeNull();
  });

  it("share my trip names the venue being left, with no address, pin or map link, from the person's own WhatsApp", async () => {
    const { h, planId, clock, venue } = await nightAt((s) => s + 2 * H);
    const device = fakeDevice();
    env.params = { planId };
    render(withPorts(h, { device, now: () => clock })(<PlanDirectionsScreen />));
    expect((await find("share-trip-text")).textContent).toBe(`Amani here: I'm leaving ${venue} now and heading home. I'll message you when I'm home. Sent from Plansy.`);
    fireEvent.click(await find("trip-whatsapp"));
    await waitFor(() => expect(device.opened.at(-1)).toMatch(/^https:\/\/wa\.me\/\?text=/));
    const sent = decodeURIComponent(device.opened.at(-1)!.split("text=")[1]!);
    expect(sent).toContain(venue);
    expect(sent).not.toMatch(/maps|https?:|-1\.26|36\.8|location/i);
    fireEvent.click(id("trip-sms"));
    await waitFor(() => expect(device.opened.at(-1)).toMatch(/^sms:\?body=/));
  });
});

describe("Home safe? asks the crew", () => {
  it("once the night is on, one tap asks the friends still in, and the next ask waits 30 minutes", async () => {
    const { h, planId, clock, night } = await nightAt((s) => s + 2 * H);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock })(<PlanDirectionsScreen />));
    const go = await find("ask-crew-go");
    fireEvent.click(go);
    fireEvent.click(go);
    expect((await find("ask-note")).textContent).toBe("Sent to 2 friends with the Plansy app. It reaches them only if their Plansy notifications are on. Guests without the app aren't asked: message them yourself.");
    expect(night.callsTo("nightAskHomeSafe")).toHaveLength(1);
    expect(night.callsTo("nightAskHomeSafe")[0]!.req).toEqual({ params: { planId } }); // no body, no place
    expect(night.notified.sort()).toEqual([WANJIRU, OTIENO].sort()); // never the asker
    expect(screen.queryByTestId("ask-crew")).toBeNull();
  });

  it("a guest who is in is not counted or asked, and the words never say they get a notification", async () => {
    const { h, planId, clock, night } = await nightAt((s) => s + 2 * H, { guests: [OTIENO] });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock })(<PlanDirectionsScreen />));
    const go = await find("ask-crew-go");
    const caption = id("ask-crew").textContent ?? "";
    expect(caption).toContain("notification to the friend with the app still in");
    expect(caption).toContain("Guests without the app aren't asked: message them yourself.");
    expect(caption).not.toMatch(/they get a notification/i);
    fireEvent.click(go);
    expect((await find("ask-note")).textContent).toBe("Sent to 1 friend with the Plansy app. It reaches them only if their Plansy notifications are on. Guests without the app aren't asked: message them yourself.");
    expect(night.notified).toEqual([WANJIRU]);
  });

  it("when the only others still in are guests, no ask is offered and the screen says to message them", async () => {
    const { h, planId, clock, night } = await nightAt((s) => s + 2 * H, { guests: [WANJIRU, OTIENO] });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock })(<PlanDirectionsScreen />));
    expect((await find("ask-guests")).textContent).toBe("Guests without the app aren't asked: message them yourself.");
    expect(screen.queryByTestId("ask-crew")).toBeNull();
    expect(night.notified).toEqual([]);
  });

  it("when everyone else is home, the ask is not offered", async () => {
    const { h, planId, clock, night } = await nightAt((s) => s + 2 * H);
    night.as(WANJIRU).call("nightHomeSafe", { params: { planId } });
    night.as(OTIENO).call("nightHomeSafe", { params: { planId } });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock })(<PlanDirectionsScreen />));
    await waitFor(() => expect(id("home-safe-list").textContent).toContain("Otieno"));
    expect(screen.queryByTestId("ask-crew")).toBeNull();
  });

  it("someone who left is never asked, and inside the limit the screen says when the next ask can go", async () => {
    const { h, planId, clock, night } = await nightAt((s) => s + 2 * H, { states: { [OTIENO]: "out" } });
    night.as(WANJIRU).call("nightAskHomeSafe", { params: { planId } });
    expect(night.notified).toEqual([ME]);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock + 10 * MIN })(<PlanDirectionsScreen />));
    expect((await find("ask-wait")).textContent).toMatch(/^Your crew was asked at .+\. You can ask again at .+\.$/);
    expect(screen.queryByTestId("ask-crew")).toBeNull();
  });

  it("is not offered before the night starts", async () => {
    const { h, planId, clock } = await nightAt((s) => s - 30 * MIN);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock })(<PlanDirectionsScreen />));
    await find("were-here");
    expect(screen.queryByTestId("ask-crew")).toBeNull();
  });

  it("the notification opens Home safe, where 'I'm home' is one tap even with the check off", async () => {
    const { h, planId, clock, night } = await nightAt((s) => s + 30 * MIN);
    night.as(WANJIRU).call("nightAskHomeSafe", { params: { planId } });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock + MIN })(<HomeSafeScreen />));
    fireEvent.click(await find("im-home"));
    await waitFor(() => expect(night.callsTo("nightHomeSafe")).toHaveLength(1));
    expect(night.callsTo("nightHomeSafe")[0]!.req).toEqual({ params: { planId } });
    await act(async () => undefined);
  });

  it("without an ask, Home safe during the night has \"I'm home\", and asks for no \"Not yet\"", async () => {
    const { h, planId, clock } = await nightAt((s) => s + 30 * MIN);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock })(<HomeSafeScreen />));
    await find("contact-form");
    expect(id("im-home").getAttribute("aria-disabled")).not.toBe("true");
    expect(id("home-check").textContent).not.toContain("Someone in your crew asked");
    expect(screen.queryByTestId("not-yet")).toBeNull();
  });
});

/* ---------------- premium feel, group P6: M3-15, M8-05, M9-05 ---------------- */

/** A screen with the haptics the app would play written down. */
function felt(played: (k: string) => void, ui: ReactNode, reduced = false) {
  return <HapticsProvider engine={played}><ReduceMotionProvider on={reduced}>{ui}</ReduceMotionProvider></HapticsProvider>;
}
/** Holds the named night route until `open()`, so the screen can be read while it waits. */
function holdRoute(night: ReturnType<typeof fakeNightApi>, route: string) {
  let open!: () => void;
  const gate = new Promise<void>((r) => (open = r));
  const routed = night.routed;
  night.routed = (base, as) => {
    const c = routed(base, as);
    return { ...c, call: (async (name: string, req: never) => { if (name === route) await gate; return (c.call as (n: string, q: never) => Promise<unknown>)(name, req); }) as typeof c.call };
  };
  return () => act(async () => open());
}
/** The button once a tap on it will be heard: drawn, the night read, and the screen's effects run. */
async function hereButton(night: ReturnType<typeof fakeNightApi>) {
  const btn = await find("were-here");
  await waitFor(() => expect(night.callsTo("getNight").length).toBeGreaterThan(0));
  await act(async () => undefined);
  return btn;
}
/** The same for any other button that was just drawn. */
async function tappable(testID: string) {
  const el = await find(testID);
  await act(async () => undefined);
  return el;
}
const press = (el: HTMLElement) => fireEvent.mouseDown(el, { button: 0 });
const release = (el: HTMLElement) => fireEvent.mouseUp(el, { button: 0 });
const dim = (el: HTMLElement) => Number(el.style.opacity || "1");
const shrink = (el: HTMLElement) => Number(/scale\(([\d.]+)\)/.exec(el.style.transform)?.[1] ?? "1");
/** A row just found may not be listening yet: a press made then is dropped. */
const settled = async () => {
  await act(async () => {});
  wired();
};
/** Pressed: dimmed, and shrunk unless it is a full-width row. Let go: back. */
async function answersTouch(el: HTMLElement, scales = true) {
  await settled();
  press(el);
  await waitFor(() => expect(dim(el)).toBeCloseTo(MOTION.pressOpacity, 2));
  expect(shrink(el)).toBeCloseTo(scales ? MOTION.pressScale : 1, 2);
  release(el);
  await waitFor(() => expect(dim(el)).toBeCloseTo(1, 2));
}

describe("M3-15: the night answers a touch", () => {
  it("action tiles, with no haptic; under Reduce Motion they dim and do not shrink", async () => {
    const { h, planId, start } = await decidedPlan();
    const played = vi.fn();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start - 2 * H })(felt(played, <PlanDirectionsScreen />)));
    await answersTouch(await find("act-directions"));
    fireEvent.click(id("act-directions"));
    // The one tap felt is the directions sheet opening (design/MOTION.md), not the tile.
    await find("directions-sheet");
    expect(played.mock.calls.map((c) => c[0])).toEqual(["light"]);
    cleanup();
    render(withPorts(h, { device: fakeDevice(), now: () => start - 2 * H })(felt(played, <PlanDirectionsScreen />, true)));
    const tile = await find("act-ride");
    await settled();
    press(tile);
    await waitFor(() => expect(dim(tile)).toBeCloseTo(MOTION.pressOpacity, 2));
    expect(shrink(tile)).toBe(1);
    release(tile);
  });

  it("the morning-after stars, with a selection tap", async () => {
    const { h, planId, start } = await decidedPlan();
    const played = vi.fn();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 14 * H })(felt(played, <PlanDirectionsScreen />)));
    await answersTouch(await find("star-4"));
    fireEvent.click(id("star-4"));
    expect(played.mock.calls.map((c) => c[0])).toEqual(["selection"]);
  });

  it("a Square up row highlights and keeps its size", async () => {
    const { h, planId, start } = await decidedPlan();
    const squareUps = localSquareUps({ kv: h.kv });
    await squareUps.create(planId, me, [me, WANJIRU], {
      collectorName: "Amani", names: { [WANJIRU]: "Wanjiru", [me]: "Amani" }, venue: null,
      payTo: { kind: "mpesa", number: "+254000345678" }, draft: { mode: "even", total: "6,000", tip: 0, members: [me, WANJIRU], fixed: {}, items: [] },
    });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    const row = await find(`share-${WANJIRU}`);
    const rest = row.style.backgroundColor;
    await settled();
    press(row);
    await waitFor(() => expect(row.style.backgroundColor).not.toBe(rest));
    expect(shrink(row)).toBe(1);
    release(row);
  });
});

describe("M8-05: the tap shows at once", () => {
  it("We're here ticks with one success tap before the server answers, and only then says the crew sees it", async () => {
    const { h, planId, start, night } = await decidedPlan();
    const open = holdRoute(night, "nightHere");
    const played = vi.fn();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 10 * MIN })(felt(played, <PlanDirectionsScreen />)));
    const btn = await find("were-here");
    await waitFor(() => expect(night.callsTo("getNight")).toHaveLength(1));
    await act(async () => undefined);
    fireEvent.click(btn);
    expect(screen.queryByTestId("were-here")).toBeNull();
    expect(screen.getByText("You're here.")).toBeTruthy();
    expect(screen.queryByText(/Your crew can see it/)).toBeNull();
    expect(id("here-list").textContent).toBe("Here now: You");
    expect(played.mock.calls.map((c) => c[0])).toEqual(["success"]);
    await open();
    expect(await screen.findByText("You're here. Your crew can see it.")).toBeTruthy();
    expect(id("here-list").textContent).toBe("Here now: You");
    expect(played).toHaveBeenCalledTimes(1);
  });

  it("is taken back with an error tap when the server says no", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.failNext("nightHere");
    const open = holdRoute(night, "nightHere");
    const played = vi.fn();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 10 * MIN })(felt(played, <PlanDirectionsScreen />)));
    fireEvent.click(await hereButton(night));
    expect(screen.getByText("You're here.")).toBeTruthy();
    await open();
    expect((await find("here-error")).textContent).toContain("Try again in a moment");
    expect(screen.queryByText("You're here.")).toBeNull();
    expect(screen.queryByTestId("here-list")).toBeNull();
    expect(id("were-here").textContent).toContain("Try again");
    expect(played.mock.calls.map((c) => c[0])).toEqual(["success", "error"]);
  });

  it("asking the crew says Sending until the server has it", async () => {
    const { h, planId, clock, night } = await nightAt((s) => s + 30 * MIN);
    const open = holdRoute(night, "nightAskHomeSafe");
    const played = vi.fn();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock })(felt(played, <PlanDirectionsScreen />)));
    fireEvent.click(await find("ask-crew-go"));
    expect(id("ask-sending").textContent).toBe("Sending to your crew…");
    expect(screen.queryByTestId("ask-note")).toBeNull();
    expect(played).not.toHaveBeenCalled();
    await open();
    await find("ask-note");
    expect(screen.queryByTestId("ask-sending")).toBeNull();
    expect(played.mock.calls.map((c) => c[0])).toEqual(["success"]);
  });

  it("home safe says Sending, never that the crew was told, until the server has it", async () => {
    const { h, planId, clock, night } = await nightAt((s) => s + 30 * MIN);
    night.as(WANJIRU).call("nightAskHomeSafe", { params: { planId } });
    const open = holdRoute(night, "nightHomeSafe");
    const played = vi.fn();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock + MIN })(felt(played, <HomeSafeScreen />)));
    fireEvent.click(await find("im-home"));
    await waitFor(() => expect(id("home-done-line").textContent).toBe("Sending to your crew…"));
    expect(screen.queryByTestId("tell-again")).toBeNull();
    expect(screen.queryByTestId("home-note")).toBeNull();
    expect(played.mock.calls.map((c) => c[0])).not.toContain("success");
    await open();
    await waitFor(() => expect(id("home-done-line").textContent).toContain("Your crew can see it"));
    expect(played.mock.calls.map((c) => c[0]).filter((k) => k === "success")).toHaveLength(1);
  });

  it("home safe with no success tap when it could not be sent", async () => {
    const { h, planId, clock, night } = await nightAt((s) => s + 30 * MIN);
    night.as(WANJIRU).call("nightAskHomeSafe", { params: { planId } });
    night.failNext("nightHomeSafe");
    const played = vi.fn();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock + MIN })(felt(played, <HomeSafeScreen />)));
    fireEvent.click(await find("im-home"));
    await find("tell-again");
    expect(id("home-done-line").textContent).toContain("hasn't been told yet");
    expect(played.mock.calls.map((c) => c[0])).not.toContain("success");
  });
});

describe("M9-05: loading shapes, not spinners", () => {
  it.each([
    ["the night", <PlanDirectionsScreen key="n" />, "night-skeleton", "night-venue"],
    ["home safe", <HomeSafeScreen key="h" />, "home-safe-skeleton", "contact-form"],
    ["square up", <SquareUpScreen key="s" />, "square-up-skeleton", "bill-total"],
  ])("%s", async (_name, ui, shape, content) => {
    const { h, planId, start } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(ui));
    expect(id(shape).getAttribute("role")).toBe("progressbar");
    expect(screen.queryByTestId(content)).toBeNull();
    await find(content);
    expect(screen.queryByTestId(shape)).toBeNull();
  });

  it("home safe keeps the shape until the phone has read its settings, with the emergency numbers already there", async () => {
    const { h, planId, start } = await decidedPlan();
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const get = h.kv.get.bind(h.kv);
    h.kv.get = async (k: string) => { if (k.startsWith("tonightly.night.homesafe.")) await gate; return get(k); };
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<HomeSafeScreen />));
    await screen.findByText("Home safe?");
    await new Promise((r) => setTimeout(r, 100));
    expect(id("home-safe-skeleton")).toBeTruthy();
    // Nothing of the check is said before it is known. The numbers, the contact and the rides do not wait for it.
    expect(screen.queryByTestId("home-check")).toBeNull();
    expect(screen.queryByText("The check")).toBeNull();
    expect(id("emergency")).toBeTruthy();
    expect(id("home-ride-uber")).toBeTruthy();
    await act(async () => open());
    await find("home-check");
    expect(id("contact-form")).toBeTruthy();
    expect(screen.getAllByTestId("emergency")).toHaveLength(1);
    expect(screen.queryByTestId("home-safe-skeleton")).toBeNull();
  });
});

/* ---------------- phone night, fix round (.review/pfp6-r1.md) ---------------- */

/** Holds every read of the phone's storage whose key starts with `prefix`. It never answers. */
function hangReads(h: Harness, prefix: string) {
  const get = h.kv.get.bind(h.kv);
  h.kv.get = async (k: string) => { if (k.startsWith(prefix)) await new Promise<never>(() => undefined); return get(k); };
}

describe("emergency numbers never wait", () => {
  it("can be tapped while the phone's storage never answers", async () => {
    const { h, planId, start } = await decidedPlan();
    hangReads(h, "tonightly.night.");
    const device = fakeDevice();
    env.params = { planId };
    render(withPorts(h, { device, now: () => start + 4 * H })(<HomeSafeScreen />));
    await find("call-999");
    // Tapped again until heard: the block is drawn once while the plan is read and again with the plan.
    await waitFor(() => {
      fireEvent.click(id("call-999"));
      expect(device.opened.at(-1)).toBe("tel:999");
    });
  });

  it("show while the plan itself is still being read", async () => {
    const { h, planId, start } = await decidedPlan();
    hangReads(h, "tonightly.night.");
    h.deps = { ...h.deps, api: { ...h.deps.api, call: (() => new Promise<never>(() => undefined)) as typeof h.deps.api.call } };
    nights.delete(h);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<HomeSafeScreen />));
    expect(await find("home-safe-skeleton")).toBeTruthy();
    expect(id("emergency")).toBeTruthy();
  });
});

describe("We're here, when it does not get through", () => {
  const onTheNight = async () => {
    const p = await decidedPlan();
    env.params = { planId: p.planId };
    const played = vi.fn();
    const app = () => withPorts(p.h, { device: fakeDevice(), now: () => p.start + 10 * MIN })(felt(played, <PlanDirectionsScreen />));
    return { ...p, played, app };
  };

  it("says Sending while it is on its way", async () => {
    const { night, app } = await onTheNight();
    const open = holdRoute(night, "nightHere");
    render(app());
    fireEvent.click(await hereButton(night));
    expect(id("here-sending").textContent).toBe("Sending to your crew…");
    await open();
    await screen.findByText("You're here. Your crew can see it.");
    expect(screen.queryByTestId("here-sending")).toBeNull();
  });

  it("says so plainly on return, after the person left before the answer, with no buzz elsewhere", async () => {
    const { night, app, played } = await onTheNight();
    night.failNext("nightHere");
    const open = holdRoute(night, "nightHere");
    const first = render(app());
    fireEvent.click(await hereButton(night));
    first.unmount();
    await open();
    expect(played.mock.calls.map((c) => c[0])).toEqual(["success"]);
    render(app());
    expect((await find("here-error")).textContent).toMatch(/We're here.*(didn't|wasn't)/);
    expect(id("were-here").textContent).toContain("Try again");
  });

  it("shows Sending to a person who comes back first, then the failure, and never sends twice", async () => {
    const { night, app } = await onTheNight();
    night.failNext("nightHere");
    const open = holdRoute(night, "nightHere");
    const first = render(app());
    fireEvent.click(await hereButton(night));
    first.unmount();
    render(app());
    expect((await find("here-sending")).textContent).toBe("Sending to your crew…");
    await open();
    expect((await find("here-error")).textContent).toContain("Try again in a moment");
    expect(night.callsTo("nightHere")).toHaveLength(0 + 1);
  });

  it("stops saying Sending when no answer comes, says so, and a later answer still counts", async () => {
    const { night, app } = await onTheNight();
    const open = holdRoute(night, "nightHere");
    render(app());
    const btn = await hereButton(night);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      fireEvent.click(btn);
      await act(async () => { await vi.advanceTimersByTimeAsync(HERE_WAIT_MS); });
    } finally {
      vi.useRealTimers();
    }
    expect(screen.queryByTestId("here-sending")).toBeNull();
    expect(id("here-error").textContent).toContain("hasn't reached Plansy yet");
    expect(id("were-here").textContent).toContain("Try again");
    await open();
    await screen.findByText("You're here. Your crew can see it.");
    expect(screen.queryByTestId("here-error")).toBeNull();
  });

  it("keeps the mark when the first answer arrives late", async () => {
    const { night, app } = await onTheNight();
    let late!: () => void;
    const gate = new Promise<void>((r) => (late = r));
    const routed = night.routed;
    night.routed = (base, as) => {
      const c = routed(base, as);
      return { ...c, call: (async (name: string, req: never) => {
        // The first read is worked out before the tap and only arrives after it.
        const answer = (c.call as (n: string, q: never) => Promise<unknown>)(name, req);
        if (name === "getNight") await gate;
        return answer;
      }) as typeof c.call };
    };
    render(app());
    fireEvent.click(await hereButton(night));
    await screen.findByText("You're here. Your crew can see it.");
    await act(async () => late());
    expect(screen.getByText("You're here. Your crew can see it.")).toBeTruthy();
    expect(screen.queryByTestId("were-here")).toBeNull();
  });
});

describe.each(["ios", "android"] as const)("spoken by the screen reader on %s", (os) => {
  const was = Platform.OS;
  let say: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    Platform.OS = os;
    say = vi.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  });
  afterEach(() => {
    Platform.OS = was;
    say.mockRestore();
  });
  const said = () => say.mock.calls.map((c: unknown[]) => c[0] as string);

  it("We're here: sending, then that the crew can see it, once each", async () => {
    const { h, planId, start, night } = await decidedPlan();
    const open = holdRoute(night, "nightHere");
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 10 * MIN })(<PlanDirectionsScreen />));
    fireEvent.click(await hereButton(night));
    await waitFor(() => expect(said()).toEqual(["You're here. Sending to your crew…"]));
    await open();
    await waitFor(() => expect(said()).toEqual(["You're here. Sending to your crew…", "You're here. Your crew can see it."]));
  });

  it("We're here: that it did not get through", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.failNext("nightHere");
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 10 * MIN })(<PlanDirectionsScreen />));
    fireEvent.click(await hereButton(night));
    const shown = (await find("here-error")).textContent!;
    await waitFor(() => expect(said().at(-1)).toBe(shown));
  });

  it("says nothing just for opening a night already marked", async () => {
    const { h, planId, start, night } = await decidedPlan();
    night.as(ME).call("nightHere", { params: { planId } });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 10 * MIN })(<PlanDirectionsScreen />));
    await screen.findByText("You're here. Your crew can see it.");
    expect(said()).toEqual([]);
  });

  it("Ask the crew and home safe", async () => {
    const { h, planId, clock } = await nightAt((s) => s + 30 * MIN);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock })(<PlanDirectionsScreen />));
    fireEvent.click(await tappable("ask-crew-go"));
    const note = (await find("ask-note")).textContent!;
    await waitFor(() => expect(said()).toEqual(["Sending to your crew…", note]));
    cleanup();
    say.mockClear();
    const other = await nightAt((s) => s + 30 * MIN);
    other.night.as(WANJIRU).call("nightAskHomeSafe", { params: { planId: other.planId } });
    env.params = { planId: other.planId };
    render(withPorts(other.h, { device: fakeDevice(), now: () => other.clock + MIN })(<HomeSafeScreen />));
    await find("contact-form");
    expect(said()).toEqual([]);
    fireEvent.click(await tappable("not-yet"));
    await waitFor(() => expect(said().at(-1)).toMatch(/^We'll ask again at \d{1,2}(:\d\d)?[ap]m\.$/));
  });

  it("home safe: that the crew can see it", async () => {
    const { h, planId, clock, night } = await nightAt((s) => s + 30 * MIN);
    night.as(WANJIRU).call("nightAskHomeSafe", { params: { planId } });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock + MIN })(<HomeSafeScreen />));
    fireEvent.click(await tappable("im-home"));
    await waitFor(() => expect(said().at(-1)).toContain("Your crew can see it"));
    expect(said().filter((x: string) => x.includes("Your crew can see it"))).toHaveLength(1);
  });
});

describe("walk 4: a place that closes after the decision, and a booked time", () => {
  const closing = (h: Harness, status: string) => {
    const real = h.client;
    const call = (async (n: string, req: unknown) => {
      const r = await real.call(n as never, req as never);
      if (n !== "listPitches") return r;
      const { pitches } = r as { pitches: { target: object | null }[] };
      return { pitches: pitches.map((p) => ({ ...p, target: { ...p.target, placeStatus: status } })) };
    }) as typeof real.call;
    h.client = { ...real, call };
  };

  it.each([["closed_temporarily", "closed for now"], ["closed_permanently", "closed for good"]])("%s: the card says so and nobody is told to leave", async (status, word) => {
    const { h, planId, start, venue } = await decidedPlan();
    closing(h, status);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start - 30 * 60_000 })(<PlanDirectionsScreen />));
    expect((await find("place-closed")).textContent).toContain(`We have ${venue} as ${word}.`);
    expect(screen.queryByTestId("phase-line")).toBeNull();
    expect(screen.queryByTestId("travel")).toBeNull();
    expect(screen.queryByTestId("act-ride")).toBeNull();
  });

  it("a friend whose phone holds no booking still sees the table's time", async () => {
    const { h, planId, start, day } = await decidedPlan({ book: false });
    h.api.plans.get(planId)!.agreedWindow = { start: isoAt(day, 20 * 60 + 30), end: isoAt(day, 22 * 60) };
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start - 5 * H })(<PlanDirectionsScreen />));
    const when = (await find("night-when")).textContent!;
    expect(when).toContain("8:30");
    expect(when).not.toContain("From");
  });
});

describe("Home safe: help where a person in need finds it", () => {
  const FILLED = "rgb(36, 87, 245)";
  const filled = () => screen.getAllByRole("button").filter((b) => getComputedStyle(b).backgroundColor === FILLED).map((b) => b.getAttribute("data-testid"));
  const before = (a: HTMLElement, b: HTMLElement) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const light = (rgb: string) => {
    const [r, g, b] = rgb.match(/[\d.]+/g)!.map((x) => { const v = Number(x) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  it("the numbers stand first once the night has started, 44 high or more and 4.5 to 1 or more", async () => {
    const { h, planId, start } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + 4 * H })(<HomeSafeScreen />));
    const main = await find("im-home");
    expect(screen.getAllByTestId("emergency")).toHaveLength(1);
    expect(before(id("emergency"), main)).toBe(true);
    for (const t of ["call-999", "call-112"]) {
      const s = getComputedStyle(id(t));
      expect(parseFloat(s.minHeight)).toBeGreaterThanOrEqual(44);
      const [a, b] = [light(getComputedStyle(within(id(t)).getByText(/^Call/)).color), light(s.backgroundColor)].sort((x, y) => y - x) as [number, number];
      expect((a + 0.05) / (b + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
    expect(filled()).toEqual(["im-home"]);
  });

  const PHASES = [["a day before", -24], ["on its day", -5], ["close to the start", -1], ["on", 1], ["after the planned end", 4], ["the morning after", 14], ["days later", 60]] as const;
  it.each(PHASES)("%s: they stand right under the header from the first drawing on, and never move", async (_name, hours) => {
    const { h, planId, start } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + hours * H })(<HomeSafeScreen />));
    /** What stands above the numbers, and whether the line under the name has its room. */
    const above = () => {
      const box = id("emergency");
      const row = box.parentElement!;
      return { place: [...row.children].indexOf(box), lines: row.children[0]!.querySelectorAll('[dir="auto"], [role="heading"]').length };
    };
    const first = above();
    expect(first).toEqual({ place: 1, lines: 2 });
    expect(screen.queryByTestId("contact-form")).toBeNull();
    await find("contact-form");
    expect(above()).toEqual(first);
    expect(screen.getAllByTestId("emergency")).toHaveLength(1);
  });

  it("they stand there too when the plan cannot be read, and for somebody who is not in it", async () => {
    const { h, planId, start } = await decidedPlan();
    env.params = { planId };
    vi.spyOn(h.client, "call").mockRejectedValue(new ApiCallError(500, "internal", "no"));
    render(withPorts(h, { device: fakeDevice(), now: () => start })(<HomeSafeScreen />));
    const again = await screen.findByRole("button", { name: "Try again" });
    expect(before(id("emergency"), again)).toBe(true);
    cleanup();
    forgetPlanMemory();
    vi.spyOn(h.client, "call").mockRejectedValue(new ApiCallError(404, "not_found", "no"));
    render(withPorts(h, { device: fakeDevice(), now: () => start })(<HomeSafeScreen />));
    expect(before(id("emergency"), await screen.findByRole("button", { name: "Your plans" }))).toBe(true);
  });

  it("what lands under them takes no tap for a moment, and the numbers always do", async () => {
    const { h, planId, start } = await decidedPlan();
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start + H })(<HomeSafeScreen />));
    await find("im-home");
    const takes = (e: HTMLElement) => { for (let x: HTMLElement | null = e; x; x = x.parentElement) if (getComputedStyle(x).pointerEvents === "none") return false; return true; };
    expect(takes(id("im-home"))).toBe(false);
    expect(takes(id("call-999"))).toBe(true);
    await waitFor(() => expect(takes(id("im-home"))).toBe(true), { timeout: 2000 });
  });

  it("\"I'm home\" stands above the words that change, so a friend's ask does not move it", async () => {
    const { h, planId, clock, night } = await nightAt((x) => x + H);
    night.as(WANJIRU).call("nightAskHomeSafe", { params: { planId } });
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => clock })(<HomeSafeScreen />));
    await waitFor(() => expect(id("home-check").textContent).toContain("Someone in your crew asked"));
    expect([...id("home-check").children].indexOf(id("im-home"))).toBe(1);
    expect(before(id("im-home"), id("not-yet"))).toBe(true);
  });
});

describe("the night offers a booking only where the place takes them (F4)", () => {
  it.each([["whatsapp", true], ["call", true], ["partner", true], ["walk_in", false], ["tickets", false], [null, false]] as const)("%s", async (method, book) => {
    const { h, planId, start } = await decidedPlan({ book: false });
    h.api.plans.get(planId)!.status = "locked";
    Object.assign(PLACES[0]!, { contact: { bookingMethod: method } });
    try {
      env.params = { planId };
      render(withPorts(h, { device: fakeDevice(), now: () => start - 3 * H })(<PlanDirectionsScreen />));
      await placeRead();
      expect(screen.queryByTestId("go-booking") !== null).toBe(book);
      if (method === "walk_in") expect(id("not-booked").textContent).toBe("Walk-ins only: just turn up.");
    } finally {
      delete (PLACES[0] as { contact?: unknown }).contact;
    }
  });
});

describe("the night is on until 6am", () => {
  const FILLED = "rgb(36, 87, 245)";
  const filled = () => screen.getAllByRole("button").filter((b) => getComputedStyle(b).backgroundColor === FILLED).map((b) => b.getAttribute("data-testid"));
  const order = (a: string, b: string) => !!(id(a).compareDocumentPosition(id(b)) & Node.DOCUMENT_POSITION_FOLLOWING);
  const show = async (at: (start: number) => number, screenOf: "night" | "home" = "night", o: Parameters<typeof nightAt>[1] = {}, before?: (p: Awaited<ReturnType<typeof nightAt>>) => void) => {
    const p = await nightAt(at, o);
    before?.(p);
    env.params = { planId: p.planId };
    const device = fakeDevice();
    render(withPorts(p.h, { device, now: () => p.clock })(screenOf === "night" ? <PlanDirectionsScreen /> : <HomeSafeScreen />));
    return { ...p, device };
  };

  it("on: We're here is filled, I'm home safe right under it, both before the card", async () => {
    const { night } = await show((s) => s + 30 * MIN);
    await find("night-im-home");
    expect(filled()).toEqual(["were-here"]);
    expect(order("were-here", "night-im-home") && order("night-im-home", "night-card")).toBe(true);
    // Said: "I'm home safe" leads, in the same place.
    const at = () => [...id("night-now").children].findIndex((x) => x.contains(id("night-im-home")));
    const place = at();
    fireEvent.click(id("were-here"));
    await waitFor(() => expect(id("night-now").textContent).toContain("You're here. Your crew can see it."));
    expect(filled()).toEqual(["night-im-home"]);
    expect(at()).toBe(place);
    fireEvent.click(id("night-im-home"));
    await waitFor(() => expect(id("night-home-done").textContent).toBe("You're home. Your crew can see it on the night card. Sleep well."));
    expect(night.callsTo("nightHomeSafe")).toHaveLength(1);
    // Two friends are not home yet: asking them leads now.
    expect(filled()).toEqual(["ask-crew-go"]);
  });

  it("past the planned end it is still on: I'm home safe leads, and nothing says it is over", async () => {
    await show((s) => s + 4 * H);
    await find("night-im-home");
    expect(filled()).toEqual(["night-im-home"]);
    expect(id("were-here")).toBeTruthy();
    expect(id("phase-line").textContent).toMatch(/Get home safe\.$|^It's on now/);
    expect(document.body.textContent).not.toContain("That's a wrap");
    expect(screen.queryByTestId("go-square-up")).toBeNull();
    expect(screen.queryByTestId("take-prompt")).toBeNull();
    expect(id("going-home")).toBeTruthy();
  });

  it("from 6am: That's a wrap and Square up, and a quiet way to say you are home", async () => {
    await show((s) => s + 11 * H);
    await waitFor(() => expect(id("phase-line").textContent).toBe("That's a wrap."));
    expect(id("go-square-up")).toBeTruthy();
    expect(screen.queryByTestId("night-now")).toBeNull();
    expect(id("go-home-safe").textContent).toContain("You can still tell your crew.");
  });

  it("I'm home safe that does not get through says so here, and the same place tries again", async () => {
    const { night } = await show((s) => s + H, "night", {}, (p) => p.night.failNext("nightHomeSafe"));
    fireEvent.click(await find("night-im-home"));
    await waitFor(() => expect(id("night-home-note").textContent).toContain("your crew hasn't been told yet"));
    fireEvent.click(id("night-tell-again"));
    await waitFor(() => expect(id("night-home-done").textContent).toContain("Your crew can see it"));
    expect(night.callsTo("nightHomeSafe")).toHaveLength(2);
  });

  it("somebody is there before the start: the way there stays, and the crew is not asked yet", async () => {
    const p = await nightAt((s) => s - H);
    p.h.api.plans.get(p.planId)!.status = "happened";
    env.params = { planId: p.planId };
    render(withPorts(p.h, { device: fakeDevice(), now: () => p.clock })(<PlanDirectionsScreen />));
    await find("night-im-home");
    await waitFor(() => expect(id("phase-line").textContent).toMatch(/^Leave /));
    expect(id("travel")).toBeTruthy();
    expect(filled()).toEqual(["were-here"]);
    expect(screen.queryByTestId("ask-crew-go")).toBeNull();
  });

  it.each([["on", 1, true], ["after the planned end", 4, true], ["after 6am", 11, false], ["two days later", 48, false]] as const)("Home safe, %s, nobody asked: I'm home is there and tells the crew", async (_n, hours, lead) => {
    const { night } = await show((s) => s + hours * H, "home");
    const b = await find("im-home");
    expect(getComputedStyle(b).backgroundColor === FILLED).toBe(lead);
    fireEvent.click(b);
    await waitFor(() => expect(id("home-done-line").textContent).toContain("Your crew can see it"));
    expect(night.callsTo("nightHomeSafe")).toHaveLength(1);
  });

  it("Home safe, before the night: no I'm home yet", async () => {
    await show((s) => s - 5 * H, "home");
    await find("contact-form");
    expect(screen.queryByTestId("im-home")).toBeNull();
  });

  it.each([["on the night", 1], ["two days later", 48]])("said on the website, seen here %s: Home safe says so, and does not ask again", async (_n, hours) => {
    await show((s) => s + hours * H, "home", {}, (p) => p.night.as(ME).call("nightHomeSafe", { params: { planId: p.planId } }));
    expect((await find("home-done-line")).textContent).toBe("Your crew can see it on the night card. Sleep well.");
    expect(screen.queryByTestId("im-home")).toBeNull();
  });
});

describe("the night page, smaller things", () => {
  const withContact = async (contact: object, run: () => Promise<void>) => {
    Object.assign(PLACES[0]!, { contact });
    try {
      await run();
    } finally {
      delete (PLACES[0] as { contact?: unknown }).contact;
    }
  };
  it("a venue with only WhatsApp has WhatsApp where Call stands", () => withContact({ phone: null }, async () => {
    const { h, planId, start } = await decidedPlan();
    const device = fakeDevice();
    env.params = { planId };
    render(withPorts(h, { device, now: () => start + H })(<PlanDirectionsScreen />));
    fireEvent.click(await find("act-whatsapp"));
    await waitFor(() => expect(device.opened.at(-1)).toMatch(/^https:\/\/wa\.me\/254000000111/));
    expect(screen.queryByTestId("act-call")).toBeNull();
  }));

  it("a friend is not offered Book it: the organiser books", () => withContact({ bookingMethod: "whatsapp" }, async () => {
    const { h, planId, start } = await decidedPlan({ book: false });
    h.api.plans.get(planId)!.status = "locked";
    h.api.asFriendOf(planId, WANJIRU);
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start - 3 * H })(<PlanDirectionsScreen />));
    expect((await find("organiser-books")).textContent).toBe("The organiser books it. You'll see it here.");
    expect(document.body.textContent).not.toContain("Book it");
  }));

  it("called off: nothing about a night that will not happen, and the way to Home safe", async () => {
    const { h, planId, start } = await decidedPlan();
    h.api.plans.get(planId)!.status = "cancelled";
    env.params = { planId };
    render(withPorts(h, { device: fakeDevice(), now: () => start - 3 * H })(<PlanDirectionsScreen />));
    await waitFor(() => expect(id("phase-line").textContent).toBe("This plan was called off."));
    for (const t of ["travel", "address", "go-square-up", "night-now"]) expect(screen.queryByTestId(t), t).toBeNull();
    fireEvent.click(await find("go-home-safe"));
    expect(router.push).toHaveBeenCalledWith(`/plan/${planId}/home-safe`);
  });
});

describe("a plan that ends in the day", () => {
  /** Lunch, 12:30 to 2pm, with no table saved. */
  const lunch = async (hour: number, status: string, o: { friend?: boolean } = {}) => {
    const { h, planId, day } = await decidedPlan({ book: false });
    const p = h.api.plans.get(planId)!;
    p.proposedWindow = { start: isoAt(day, 12 * 60 + 30), end: isoAt(day, 14 * 60) };
    p.agreedWindow = null;
    p.status = status as never;
    if (o.friend) h.api.asFriendOf(planId, WANJIRU);
    env.params = { planId };
    return { h, now: () => Date.parse(isoAt(day, hour * 60)) };
  };
  const NOT_PAST = /tonight|\bon now\b|It's on|Who's coming|\d going|Coming/i;

  it.each([[14, "locked", false], [15, "happened", false], [19, "locked", true], [25, "happened", true], [29.75, "happened", false]] as const)("%s o'clock, %s: past words, and every way home", async (hour, status, friend) => {
    const { h, now } = await lunch(hour, status, { friend });
    render(withPorts(h, { device: fakeDevice(), now })(<PlanDirectionsScreen />));
    await find("night-im-home");
    expect(id("phase-line").textContent).toBe("The planned end has passed. Get home safe.");
    expect(document.body.textContent).toContain("Who was in");
    expect(document.body.textContent).not.toMatch(NOT_PAST);
    expect(getComputedStyle(id("night-im-home")).backgroundColor).toBe("rgb(36, 87, 245)");
    for (const way of ["were-here", "act-call", "act-ride", "going-home", "share-trip", "go-home-safe"]) expect(id(way), way).toBeTruthy();
    // These wait for 6am, as for every plan.
    for (const later of ["go-square-up", "take-prompt"]) expect(screen.queryByTestId(later), later).toBeNull();
    cleanup();
    render(withPorts(h, { device: fakeDevice(), now })(<HomeSafeScreen />));
    expect((await find("im-home")).getAttribute("aria-disabled")).not.toBe("true");
    expect(id("call-999") && id("call-112")).toBeTruthy();
  });

  it("before its planned end it is on; from 6am it is a wrap", async () => {
    const a = await lunch(13.9, "happened");
    render(withPorts(a.h, { device: fakeDevice(), now: a.now })(<PlanDirectionsScreen />));
    await find("night-im-home");
    expect(id("phase-line").textContent).toBe("It's on now. Have a good one.");
    cleanup();
    forgetPlanMemory();
    const b = await lunch(30, "happened");
    render(withPorts(b.h, { device: fakeDevice(), now: b.now })(<PlanDirectionsScreen />));
    await waitFor(() => expect(id("phase-line").textContent).toBe("That's a wrap."));
    expect(id("go-square-up")).toBeTruthy();
  });
});
