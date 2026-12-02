import { ThemeProvider } from "@tonightly/ui-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ShellProvider } from "@/src/shell/Shell";
import { BookingPortProvider } from "../../plan/data/bookingPort";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { localBookings } from "../../plan/data/booking";
import { forgetPlanMemory } from "../../plan/data/usePlan";
import { addDays, dayOf, isoAt } from "../../plan/logic/time";
import { CREW_ID, ME, OTIENO, PLACES, WANJIRU } from "../../plan/__tests__/fakePlanApi";
import { fakeNightApi } from "./fakeNightApi";
import { planHarness } from "../../plan/__tests__/harness";
import { fakeDevice } from "../data/device";
import { stopHomeSafeRetries } from "../data/homeSafeTell";
import { NightPortsProvider, type NightPorts } from "../data/ports";
import { localSquareUps } from "../data/squareUp";
import { HomeSafeScreen } from "../screens/HomeSafe";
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
  env.params = {};
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => {
  cleanup();
  stopHomeSafeRetries();
});

describe("the night: plan card", () => {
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
    expect(id("reminder-leave_now")).toBeTruthy();
    expect(id("parking").textContent).toContain("Parking: not known yet");

    fireEvent.click(id("act-directions"));
    fireEvent.click(await find("maps-google"));
    await waitFor(() => expect(device.opened.at(-1)).toBe("https://www.google.com/maps/dir/?api=1&destination=-1.26%2C36.8"));
    fireEvent.click(id("act-ride"));
    fireEvent.click(await find("ride-uber"));
    await waitFor(() => expect(device.opened.at(-1)).toContain("dropoff[latitude]=-1.26"));
    fireEvent.click(id("act-calendar"));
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
    await new Promise((r) => setTimeout(r, 50)); // the save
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
    fireEvent.click(id("copy-number"));
    await waitFor(() => expect(device.shared.at(-1)).toBe("0000000222")); // no clipboard here: the share sheet (which has Copy), in M-Pesa's local form
    fireEvent.click(id("ive-paid"));
    expect((await find("confirm-paid")).textContent).toContain("Only tap this after M-Pesa confirms");
    fireEvent.click(id("ive-paid-confirm"));
    await waitFor(() => expect(id("pay-over").textContent).toBe("Waiting for Wanjiru"));
    expect((await squareUps.get(planId, WANJIRU))!.shares.find((s) => s.memberId === me)!.state).toBe("marked_paid");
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
