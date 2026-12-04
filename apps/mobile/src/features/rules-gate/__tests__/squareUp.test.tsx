/**
 * Square up: the two places that post to the plan chat (sharing the split, and posting it again)
 * wait for the community rules. "Not now" loses nothing typed and sends nothing; "I agree" sends once.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShellProvider } from "@/src/shell/Shell";
import { BookingPortProvider } from "../../plan/data/bookingPort";
import { localBookings } from "../../plan/data/booking";
import { forgetPlanMemory } from "../../plan/data/usePlan";
import { addDays, dayOf, isoAt } from "../../plan/logic/time";
import { CREW_ID, ME, OTIENO, PLACES, WANJIRU } from "../../plan/__tests__/fakePlanApi";
import { planHarness } from "../../plan/__tests__/harness";
import { fakeNightApi } from "../../night/__tests__/fakeNightApi";
import { fakeDevice } from "../../night/data/device";
import { NightPortsProvider, type NightPorts } from "../../night/data/ports";
import { localSquareUps } from "../../night/data/squareUp";
import { SquareUpScreen } from "../../night/screens/SquareUp";
import { acceptRulesFor } from "../testing";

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
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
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

const H = 3600_000;
const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);
const sheetOpen = () => screen.queryByTestId("rules-sheet") !== null;

type Harness = Awaited<ReturnType<typeof planHarness>>;

/** A decided plan a week ahead with the crew of three, as the night tests build it. */
async function decidedPlan() {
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
  const lockedAt = h.api.plans.get(planId)!.result!.lockedAt as string;
  await bookings.send(planId, pitch.pitch.id, { venue: PLACES[0]!.name, planDate: day, time: 20 * 60, window: null, partySize: 3, name: "Amani", notes: "" }, lockedAt);
  bookings.preview(planId, "confirmed");
  const start = Date.parse(isoAt(day, 20 * 60));
  const night = fakeNightApi({ members: [ME, WANJIRU, OTIENO] });
  return { h, planId, start, night };
}

function withPorts(h: Harness, night: ReturnType<typeof fakeNightApi>, ports: NightPorts, session?: Harness["deps"]["session"]) {
  const deps = { ...h.deps, api: night.routed(h.client, ME), ...(session ? { session } : {}) };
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
});
afterEach(() => cleanup());

describe("Square up: sharing the split in the plan chat (postMessage)", () => {
  const confirmOpen = () => screen.queryByTestId("confirm-split") !== null;

  /** Typed in, with "Share the split" not yet tapped. */
  async function typed(o: { accepted?: boolean; session?: (h: Harness) => Harness["deps"]["session"] } = {}) {
    const { h, planId, start, night } = await decidedPlan();
    if (o.accepted) await acceptRulesFor(h.deps);
    const squareUps = localSquareUps({ kv: h.kv });
    env.params = { planId };
    render(withPorts(h, night, { device: fakeDevice(), squareUps, now: () => start + 4 * H }, o.session?.(h))(<SquareUpScreen />));
    fireEvent.change(await find("bill-total"), { target: { value: "9,000" } });
    fireEvent.change(id("pay-number"), { target: { value: "0712 345 678" } });
    fireEvent.click(screen.getByRole("switch", { name: "Post this number in the plan chat" }));
    return { h, planId, squareUps, posts: () => h.api.writes(`/plans/${planId}/messages`) };
  }

  it("the first tap on Share the split shows only the rules: no Before you share sheet, nothing made or posted", async () => {
    const { planId, squareUps, posts } = await typed();
    fireEvent.click(id("review-split"));
    expect(await find("rules-sheet")).toBeTruthy();
    expect(confirmOpen()).toBe(false);
    expect(posts()).toHaveLength(0);
    expect(await squareUps.get(planId, ME)).toBeNull();
  });

  it("Not now keeps the typed total and number, sends nothing, and the next tap asks again", async () => {
    const { h, planId, squareUps, posts } = await typed();
    fireEvent.click(id("review-split"));
    await find("rules-sheet");
    fireEvent.click(id("rules-not-now"));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(confirmOpen()).toBe(false);
    expect(posts()).toHaveLength(0);
    expect(await squareUps.get(planId, ME)).toBeNull();
    expect((id("bill-total") as HTMLInputElement).value).toBe("9,000");
    expect((id("pay-number") as HTMLInputElement).value).toBe("0712 345 678");
    expect(Object.keys(h.kv.data).filter((k) => k.startsWith("tonightly.rules."))).toEqual([]);
    fireEvent.click(id("review-split"));
    expect(await find("rules-sheet")).toBeTruthy();
    expect(confirmOpen()).toBe(false);
    expect(posts()).toHaveLength(0);
  });

  it("I agree closes the rules and opens no other sheet; the next tap opens Before you share, and sharing posts once, even on a double tap", async () => {
    const { posts, squareUps, planId } = await typed();
    fireEvent.click(id("review-split"));
    fireEvent.click(id("review-split"));
    await find("rules-sheet");
    expect(screen.getAllByTestId("rules-sheet")).toHaveLength(1);
    fireEvent.click(id("rules-agree"));
    fireEvent.click(id("rules-agree"));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(confirmOpen()).toBe(false);
    expect(posts()).toHaveLength(0);
    expect(await squareUps.get(planId, ME)).toBeNull();
    fireEvent.click(id("review-split"));
    await find("confirm-split");
    expect(sheetOpen()).toBe(false);
    fireEvent.click(id("share-split"));
    fireEvent.click(id("share-split"));
    await waitFor(() => expect(posts()).toHaveLength(1));
    await waitFor(() => expect(id("owed").textContent).toBe("KSh 6,000"));
    expect(posts()).toHaveLength(1);
    expect(sheetOpen()).toBe(false);
  });

  it("a person who already said yes goes straight to Before you share, with no rules sheet", async () => {
    const { posts } = await typed({ accepted: true });
    fireEvent.click(id("review-split"));
    await find("confirm-split");
    expect(sheetOpen()).toBe(false);
    expect(posts()).toHaveLength(0);
    fireEvent.click(id("share-split"));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(sheetOpen()).toBe(false);
  });

  it("without a yes for the account signed in now, Share in the plan chat makes and posts nothing", async () => {
    // Said yes, opened Before you share, then another account signed in on the phone.
    let other = false;
    const { posts, squareUps, planId } = await typed({
      accepted: true,
      session: (h) => {
        const s = Object.create(h.deps.session) as Harness["deps"]["session"];
        s.getState = () => (other ? ({ status: "signedIn", user: { id: "someone-else", kind: "member" }, isNewAccount: false } as ReturnType<typeof h.deps.session.getState>) : h.deps.session.getState());
        return s;
      },
    });
    fireEvent.click(id("review-split"));
    await find("confirm-split");
    other = true;
    fireEvent.click(id("share-split"));
    expect(await find("rules-sheet")).toBeTruthy();
    expect(posts()).toHaveLength(0);
    expect(await squareUps.get(planId, ME)).toBeNull();
    fireEvent.click(id("rules-not-now"));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(posts()).toHaveLength(0);
    expect(await squareUps.get(planId, ME)).toBeNull();
  });
});

describe("Square up: posting it again (postMessage)", () => {
  async function notPosted(o: { accepted?: boolean } = {}) {
    const { h, planId, start, night } = await decidedPlan();
    if (o.accepted) await acceptRulesFor(h.deps);
    const squareUps = localSquareUps({ kv: h.kv });
    await squareUps.create(planId, ME, [ME, WANJIRU, OTIENO], {
      collectorName: "Amani", names: { [WANJIRU]: "Wanjiru", [ME]: "Amani", [OTIENO]: "Otieno" }, venue: "Saffron Yard",
      payTo: { kind: "mpesa", number: "+254000345678" }, draft: { mode: "even", total: "9,000", tip: 0, members: [ME, WANJIRU, OTIENO], fixed: {}, items: [] },
    });
    env.params = { planId };
    render(withPorts(h, night, { device: fakeDevice(), squareUps, now: () => start + 4 * H })(<SquareUpScreen />));
    await find("not-posted");
    return { posts: () => h.api.writes(`/plans/${planId}/messages`) };
  }

  it("the first post shows the rules and posts nothing; Not now leaves the notice in place", async () => {
    const { posts } = await notPosted();
    fireEvent.click(id("post-again"));
    expect(await find("rules-sheet")).toBeTruthy();
    expect(posts()).toHaveLength(0);
    fireEvent.click(id("rules-not-now"));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(posts()).toHaveLength(0);
    expect(screen.queryByTestId("not-posted")).not.toBeNull();
  });

  it("I agree posts it once, even on a double tap", async () => {
    const { posts } = await notPosted();
    fireEvent.click(id("post-again"));
    fireEvent.click(id("post-again"));
    await find("rules-sheet");
    fireEvent.click(id("rules-agree"));
    fireEvent.click(id("rules-agree"));
    await waitFor(() => expect(screen.queryByTestId("not-posted")).toBeNull());
    expect(posts()).toHaveLength(1);
  });

  it("a person who already said yes posts it with no sheet, once on a double tap", async () => {
    const { posts } = await notPosted({ accepted: true });
    fireEvent.click(id("post-again"));
    fireEvent.click(id("post-again"));
    await waitFor(() => expect(screen.queryByTestId("not-posted")).toBeNull());
    expect(posts()).toHaveLength(1);
    expect(sheetOpen()).toBe(false);
  });
});
