// Home safe: after each tap the page's words and the phone's alerts agree, whatever the phone does with its alerts:
// notifications off, turned on later, an answer that comes late or never. The page is driven through orders of two and
// three taps before, at and after the first check, over midnight too. NIGHT_ORDERS=640 NIGHT_PART=0 drives more of them.
import { ThemeProvider } from "@tonightly/ui-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { BookingPortProvider } from "../../plan/data/bookingPort";
import { localBookings } from "../../plan/data/booking";
import { forgetPlanMemory } from "../../plan/data/usePlan";
import { addDays, dayOf, isoAt } from "../../plan/logic/time";
import { CREW_ID, ME, OTIENO, PLACES, WANJIRU } from "../../plan/__tests__/fakePlanApi";
import { planHarness } from "../../plan/__tests__/harness";
import { fakeNightApi } from "./fakeNightApi";
import { fakeDevice, phoneDevice } from "../data/device";
import { bootShell, ShellProvider } from "@/src/shell/Shell";
import { memoryKv } from "@/src/shell/kv";
import { takeAwayDone } from "../data/homeAlerts";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { HOME_SAFE_OFF } from "../logic/homeSafe";
import { PHONE_WAIT_MS } from "../data/homeAlerts";
import { stopHomeSafeRetries } from "../data/homeSafeTell";
import { NightPortsProvider } from "../data/ports";
import { loadHomeSafe, saveHomeSafe } from "../data/store";
import { forgetNightSends } from "../data/useNightMarks";
import { whenText } from "../logic/reminders";
import { HomeSafeScreen } from "../screens/HomeSafe";
import { PlanDirectionsScreen } from "../screens/Night";

const env = vi.hoisted(() => ({ params: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => env.params, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]), usePathname: () => "/", Stack: Object.assign(() => null, { Screen: () => null }) };
});
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("expo-notifications", () => ({ SchedulableTriggerInputTypes: { DATE: "date" } }));
vi.setConfig({ testTimeout: 60_000 });

const MIN = 60_000;
const H = 60 * MIN;
const NEVER = Infinity;
const at = (t: string) => screen.queryByTestId(t);

/** The page on a night that ends at 10pm (`end`), with a phone whose alerts can be slow, off or silent. The clock is ours. */
async function openNight(o: { from: number; checkOn?: boolean; off?: boolean; delay?: number; consent?: boolean; asked?: boolean }) {
  vi.useRealTimers();
  const bookings = localBookings({ seenAfterMs: 10 });
  const h = await planHarness({ bookings });
  const day = addDays(dayOf(new Date()), 7);
  const { plan: { id: planId } } = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(planId);
  h.api.as(OTIENO).join(planId);
  const pitch = await h.client.call("createPitch", { params: { planId }, body: { placeId: PLACES[0]!.id, source: "search" } });
  h.api.lock(planId);
  h.api.plans.get(planId)!.status = "booked";
  await bookings.send(planId, pitch.pitch.id, { venue: PLACES[0]!.name, planDate: day, time: 20 * 60, window: null, partySize: 3, name: "Amani", notes: "" }, h.api.plans.get(planId)!.result!.lockedAt as string);
  bookings.preview(planId, "confirmed");
  if (o.consent !== false) await h.client.call("recordConsent", { body: { type: "notifications", granted: true, wordingVersion: "c-not-1", surface: "web.privacy" } });
  const start = Date.parse(isoAt(day, 20 * 60));
  const end = start + 2 * H;
  let clock = end + o.from;
  const night = fakeNightApi({ members: [ME, WANJIRU, OTIENO], now: () => clock, startsAt: start });
  if (o.asked !== false) night.as(WANJIRU).call("nightAskHomeSafe", { params: { planId } });
  if (o.checkOn !== false) await saveHomeSafe(h.deps.kv, ME, planId, { on: true, at: end, homeAt: null, snoozedAt: null, told: false });

  const device = fakeDevice();
  const set = device.scheduleAlerts.bind(device);
  const phone = { off: !!o.off, delay: o.delay ?? 0, asked: 0 };
  device.scheduleAlerts = async (...a) => {
    phone.asked++;
    const { delay } = phone;
    if (delay === NEVER) return new Promise(() => undefined);
    if (delay) await new Promise((r) => setTimeout(r, delay));
    return phone.off ? false : set(...a);
  };
  const cancel = device.cancelAlerts.bind(device);
  device.cancelAlerts = async (...a) => {
    if (phone.delay === NEVER) return new Promise(() => undefined);
    return cancel(...a);
  };
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  const ports = { device, now: () => clock };
  const deps = { ...h.deps, api: night.routed(h.client, ME) };
  env.params = { planId };
  const open = async (page = <HomeSafeScreen />, ms = 1_500) => {
    render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider theme="light" fonts="system"><ShellProvider deps={deps}><BookingPortProvider port={h.bookings}><NightPortsProvider ports={ports}>{page}</NightPortsProvider></BookingPortProvider></ShellProvider></ThemeProvider>
      </SafeAreaProvider>,
    );
    for (let i = 0; i < 10 && ms; i++) await wait(ms / 10);
  };
  /** The clock moves on, and the page's own redraw comes. */
  const goTo = async (t: number) => {
    clock = Math.max(clock, end + t);
    await wait(30_000);
  };
  const front = async () => {
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  };
  return {
    h, planId, start, end, night, device, phone, open, goTo, wait, front,
    time: (t: number) => whenText(t, day, "Africa/Nairobi"),
    now: () => clock,
    tick: (t: number) => { clock = end + t; },
    alerts: () => (device.alerts.get(planId) ?? []).filter((t) => t > clock),
    kept: () => loadHomeSafe(h.deps.kv, ME, planId),
  };
}
type Night = Awaited<ReturnType<typeof openNight>>;

const HERE = ", on this page only";
const NOT_SET = "Your phone didn't set the alerts";
/** Every sentence about a coming ask, and the times it names. */
function promises(): Array<{ text: string; times: string[]; hereOnly: boolean }> {
  const text = [at("check-times")?.firstElementChild?.textContent ?? "", at("home-note")?.textContent ?? ""].join(" ");
  return [...text.matchAll(/(?:First check at|We ask (?:once more|again) at|We'll ask again at) ([^.]+)\./g)].map((m) => ({
    text: m[0], hereOnly: m[1]!.endsWith(HERE), times: m[1]!.replace(HERE, "").split(" and "),
  }));
}
const pageText = () => at("home-safe")?.textContent ?? "";

/** What is wrong between the page and the phone now, in words. `settled`: the phone has had its time to answer. */
function disagree(n: Night, settled: boolean): string[] {
  const alerts = n.alerts().map(n.time);
  const said = promises();
  const setting = pageText().includes("Setting the alert on your phone…");
  const wrong: string[] = [];
  if (settled && setting) wrong.push("still setting");
  if (/in 30 minutes/.test(at("home-note")?.textContent ?? "")) wrong.push("an ask without its time");
  for (const p of said) {
    if (p.hereOnly && settled && alerts.length) wrong.push(`"${p.text}" but the phone has ${alerts}`);
    if (!p.hereOnly && !setting) for (const t of p.times) if (!alerts.includes(t)) wrong.push(`"${p.text}" but the phone has ${alerts.join() || "none"}`);
  }
  if (said.some((p) => p.hereOnly) !== pageText().includes(NOT_SET)) wrong.push("the notice and the sentence differ");
  if (alerts.length && settled) {
    if (!said.length) wrong.push(`nothing said, but the phone has ${alerts}`);
    if (pageText().includes("You didn't answer the check")) wrong.push("\"You didn't answer\" with an alert to come");
    if (at("home-done")) wrong.push("an alert after \"I'm home\"");
    if (!screen.queryByRole("switch", { checked: true })) wrong.push("an alert with the check off");
  }
  return wrong;
}
/** The card's own words after "Turn on", against what the phone holds. */
function cardWrong(n: Night): string[] {
  const text = at("consent-notifications")?.textContent ?? "";
  if (text.includes("Your phone will alert you") && !n.alerts().length) return ["the card promises an alert, and the phone has none"];
  // A phone that never answers can't be asked whether it allows them.
  if (text.includes("hasn't allowed notifications") && !n.phone.off && n.phone.delay !== Infinity) return ["the card says not allowed, and they are"];
  return [];
}
const agree = (n: Night, settled = true) => expect(disagree(n, settled)).toEqual([]);

const chips = () => [...(at("check-times")?.querySelectorAll<HTMLElement>("[aria-checked], [aria-pressed], [aria-selected]") ?? [])].filter((e) => /later \(|When it ends/.test(e.textContent ?? ""));
const isChosen = (e: HTMLElement) => ["aria-checked", "aria-pressed", "aria-selected"].some((a) => e.getAttribute(a) === "true");
const theSwitch = () => screen.queryByRole("switch", { name: "Ask if I got home" });

beforeEach(() => {
  vi.clearAllMocks();
  router.canGoBack?.mockReturnValue?.(false);
  forgetPlanMemory();
  forgetNightSends();
  // The app is in front: what the page listens to is the change.
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
});
afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  stopHomeSafeRetries();
});

describe("a sentence about a coming ask", () => {
  it("names the time, and goes the moment that ask has come, with nothing more to come", async () => {
    const n = await openNight({ from: 10 * MIN });
    await n.open();
    fireEvent.click(at("not-yet")!);
    await n.wait(0);
    expect(at("home-note")!.textContent).toBe("We'll ask again at 10:40pm.");
    expect(n.alerts()).toEqual([n.end + 40 * MIN]);
    await n.goTo(39.9 * MIN);
    expect(at("home-note")!.textContent).toBe("We'll ask again at 10:40pm.");
    // Six seconds later, well before the page's own half-minute redraw.
    n.tick(40 * MIN);
    await n.wait(6_000);
    expect(n.alerts()).toEqual([]);
    expect(promises()).toEqual([]);
    expect(at("home-note")).toBeNull();
    expect(at("not-yet")).not.toBeNull();
  });

  it("names every ask to come after an early \"Not yet\", when the page is opened again", async () => {
    const n = await openNight({ from: -20 * MIN });
    await n.open();
    fireEvent.click(at("not-yet")!);
    await n.wait(1_000);
    cleanup();
    n.tick(1 * MIN);
    await n.open();
    expect(pageText()).toContain("The first check is now. We ask again at 10:10pm and 10:30pm.");
    agree(n);
    await n.goTo(12 * MIN);
    expect(pageText()).toContain("The first check was at 10pm. We ask once more at 10:30pm.");
    agree(n);
  });

  it("two quick taps leave no word of the first", async () => {
    const n = await openNight({ from: -60 * MIN, delay: 60 });
    await n.open();
    fireEvent.click(at("not-yet")!);
    fireEvent.click(theSwitch()!);
    await n.wait(1_000);
    expect(at("home-note")).toBeNull();
    expect(n.alerts()).toEqual([]);
  });
});

describe("notifications off", () => {
  it("the page says so, and goes on saying so after it is closed and opened", async () => {
    const n = await openNight({ from: -60 * MIN, checkOn: false, off: true });
    await n.open();
    fireEvent.click(theSwitch()!);
    await n.wait(100);
    for (let i = 0; i < 2; i++) {
      expect(pageText()).toContain("First check at 10pm, on this page only.");
      expect(pageText()).toContain("Your phone didn't set the alerts, so the check waits here in Plansy.");
      agree(n);
      cleanup();
      await n.open();
    }
    // "Not yet" does not promise an alert either, not even for a moment.
    fireEvent.click(at("not-yet")!);
    expect(at("home-note")!.textContent).toBe("We'll ask again at 9:30pm, on this page only.");
  });

  it("turned on from this page: the alerts are set, and the page and the card say so", async () => {
    const n = await openNight({ from: -60 * MIN, off: true, consent: false });
    await n.open();
    expect(pageText()).toContain(NOT_SET);
    n.phone.off = false;
    fireEvent.click(at("consent-notifications-yes")!);
    await n.wait(1_000);
    expect(n.alerts()).toEqual([n.end, n.end + 30 * MIN]);
    expect(pageText()).not.toContain(NOT_SET);
    expect(pageText()).toContain("Saved. Your phone will alert you for this check.");
    expect(pageText()).not.toContain("hasn't allowed notifications");
    agree(n);
  });

  it("a yes that the phone refuses: no alert, and both the page and the card say so", async () => {
    const n = await openNight({ from: -60 * MIN, off: true, consent: false });
    await n.open();
    fireEvent.click(at("consent-notifications-yes")!);
    await n.wait(1_000);
    expect(pageText()).toContain("Your phone hasn't allowed notifications yet");
    expect(pageText()).toContain(NOT_SET);
    agree(n);
  });

  it("turned on in the phone's settings: set when the person comes back, or by a tap on the chosen time", async () => {
    for (const how of ["back", "tap"]) {
      const n = await openNight({ from: -60 * MIN, off: true });
      await n.open();
      n.phone.off = false;
      if (how === "back") await n.front();
      else fireEvent.click(chips().find(isChosen)!);
      await n.wait(500);
      expect(n.alerts()).toEqual([n.end, n.end + 30 * MIN]);
      expect(pageText()).not.toContain(NOT_SET);
      agree(n);
      cleanup();
    }
  });

  it("opened with the check on and no alert on the phone: the alerts are set", async () => {
    const n = await openNight({ from: -60 * MIN });
    expect(n.alerts()).toEqual([]);
    await n.open();
    expect(n.alerts()).toEqual([n.end, n.end + 30 * MIN]);
    agree(n);
  });

  it("switched off or opened after the last ask: nothing is set by itself", async () => {
    const n = await openNight({ from: -60 * MIN, checkOn: false });
    await n.open();
    await n.front();
    await n.wait(500);
    expect(n.phone.asked).toBe(0);
    cleanup();
    const late = await openNight({ from: 61 * MIN });
    await late.open();
    expect(late.phone.asked).toBe(0);
    expect(pageText()).toContain("You didn't answer the check");
    expect(pageText()).not.toContain(NOT_SET);
  });
});

describe("a phone that answers late or never", () => {
  it("says that it is being set, then that it is not, and takes a late answer", async () => {
    const n = await openNight({ from: -60 * MIN, checkOn: false, delay: PHONE_WAIT_MS + 3_000 });
    await n.open();
    fireEvent.click(theSwitch()!);
    await n.wait(100);
    expect(pageText()).toContain("First check at 10pm. Setting the alert on your phone…");
    await n.wait(PHONE_WAIT_MS);
    expect(pageText()).toContain("First check at 10pm, on this page only.");
    expect(pageText()).toContain(NOT_SET);
    await n.wait(3_000);
    expect(pageText()).not.toContain(NOT_SET);
    agree(n);
  });

  it("\"I'm home\" goes out at once when the phone never answers", async () => {
    const n = await openNight({ from: 5 * MIN, delay: NEVER });
    await n.open();
    fireEvent.click(at("not-yet")!);
    await n.wait(0);
    fireEvent.click(at("im-home")!);
    await n.wait(50);
    expect(n.night.callsTo("nightHomeSafe")).toHaveLength(1);
    expect(at("home-done-line")!.textContent).toContain("Your crew can see it");
  });

  it("an older answer after a newer tap changes nothing: the newest alerts stand", async () => {
    const n = await openNight({ from: -60 * MIN, checkOn: false });
    await n.open();
    n.phone.delay = 2_000;
    fireEvent.click(theSwitch()!);
    await n.wait(100);
    n.phone.delay = 0;
    fireEvent.click(chips().find((e) => /^1 h later/.test(e.textContent!))!);
    await n.wait(3_000);
    expect(n.alerts()).toEqual([n.end + H, n.end + 1.5 * H]);
    agree(n);
  });

  it("a tap while the kept check is being read wins over what was read", async () => {
    const n = await openNight({ from: -60 * MIN });
    await n.open();
    const { kv } = n.h.deps;
    const get = kv.get.bind(kv);
    const slow = vi.spyOn(kv, "get").mockImplementation(async (k) => {
      const v = await get(k);
      await new Promise((r) => setTimeout(r, 200));
      return v;
    });
    await n.front();
    fireEvent.click(theSwitch()!);
    await n.wait(2_000);
    slow.mockRestore();
    expect((await n.kept()).on).toBe(false);
    expect(theSwitch()!.getAttribute("aria-checked")).toBe("false");
    expect(n.alerts()).toEqual([]);
  });

  it("alerts still being set when the person leaves, and \"I'm home\" on the night page: none comes back", async () => {
    const n = await openNight({ from: 5 * MIN });
    await n.open();
    n.phone.delay = 3_000;
    fireEvent.click(at("not-yet")!);
    await n.wait(50);
    cleanup();
    await n.open(<PlanDirectionsScreen />);
    fireEvent.click(at("night-im-home")!);
    await n.wait(10_000);
    expect((await n.kept()).told).toBe(true);
    expect(n.alerts()).toEqual([]);
  });

  it("a failed setting leaves no alert for the time before it", async () => {
    const n = await openNight({ from: -60 * MIN });
    await n.open();
    n.phone.off = true;
    fireEvent.click(chips().find((e) => /^1 h later/.test(e.textContent!))!);
    await n.wait(500);
    expect(n.alerts()).toEqual([]);
    expect(pageText()).toContain("First check at 11pm, on this page only.");
    agree(n);
  });
});

const WILL_ALERT = "Saved. Your phone will alert you for this check.";
const NOT_ALLOWED = "Your phone hasn't allowed notifications yet";
const card = () => at("consent-notifications")?.textContent ?? "";

describe("the card after \"Turn on\" says no more than the phone holds", () => {
  const turnedOn = async (from: number, o: { off?: boolean } = {}) => {
    const n = await openNight({ from, consent: false, ...o });
    await n.open();
    fireEvent.click(at("consent-notifications-yes")!);
    await n.wait(1_000);
    return n;
  };

  it("drops the promise once the last alert has come", async () => {
    const n = await turnedOn(-60 * MIN);
    expect(card()).toContain(WILL_ALERT);
    await n.goTo(31 * MIN);
    expect(n.alerts()).toEqual([]);
    expect(card()).not.toContain(WILL_ALERT);
    expect(card()).toContain("Saved. Change it any time in Settings.");
  });

  it("drops it when notifications are taken back in the phone's settings", async () => {
    const n = await turnedOn(-60 * MIN);
    n.phone.off = true;
    await n.front();
    await n.wait(500);
    expect(pageText()).toContain(NOT_SET);
    expect(card()).not.toContain(WILL_ALERT);
  });

  it("drops it when the phone won't set another time", async () => {
    const n = await turnedOn(-60 * MIN);
    n.phone.off = true;
    fireEvent.click(chips().find((e) => /^1 h later/.test(e.textContent!))!);
    await n.wait(500);
    expect(pageText()).toContain(NOT_SET);
    expect(card()).not.toContain(WILL_ALERT);
  });

  it("does not say that notifications aren't allowed when only no ask is left", async () => {
    await turnedOn(61 * MIN);
    expect(card()).toContain("Saved. Change it any time in Settings.");
    expect(card()).not.toContain(NOT_ALLOWED);
  });

  it("nor after they were allowed in the phone's settings", async () => {
    const n = await turnedOn(-60 * MIN, { off: true });
    expect(card()).toContain(NOT_ALLOWED);
    n.phone.off = false;
    await n.front();
    await n.wait(500);
    expect(n.alerts()).toEqual([n.end, n.end + 30 * MIN]);
    expect(card()).not.toContain(NOT_ALLOWED);
  });
});

describe("a check that is answered or off", () => {
  /** An alert the phone did not take away when it was told to. */
  const left = (n: Night) => n.device.alerts.set(n.planId, [n.end, n.end + 30 * MIN]);
  const answered = (n: Night) => saveHomeSafe(n.h.deps.kv, ME, n.planId, { on: true, at: n.end, homeAt: n.now(), snoozedAt: null, told: true });
  const off = (n: Night) => saveHomeSafe(n.h.deps.kv, ME, n.planId, HOME_SAFE_OFF);

  it.each([["answered", answered], ["off", off]] as const)("%s: what is still on the phone goes when the page opens, and when the app comes back", async (_name, keep) => {
    const n = await openNight({ from: -60 * MIN, checkOn: false });
    await keep(n);
    left(n);
    await n.open();
    expect(n.alerts()).toEqual([]);
    left(n);
    await n.front();
    await n.wait(500);
    expect(n.alerts()).toEqual([]);
    expect(n.phone.asked).toBe(0);
  });

  it.each([["answered", answered], ["off", off]] as const)("%s: it goes when the app opens, with no page", async (_name, keep) => {
    const n = await openNight({ from: -60 * MIN, checkOn: false });
    await keep(n);
    left(n);
    await takeAwayDone(n.h.deps.kv, n.device, ME);
    await n.wait(100);
    expect(n.alerts()).toEqual([]);
  });

  it("a check that is on keeps its alerts when the app opens, also when the phone won't read it", async () => {
    const n = await openNight({ from: -60 * MIN });
    await n.open();
    await takeAwayDone(n.h.deps.kv, n.device, ME);
    await n.wait(100);
    expect(n.alerts()).toEqual([n.end, n.end + 30 * MIN]);
    const { kv } = n.h.deps;
    const get = kv.get.bind(kv);
    const broken = vi.spyOn(kv, "get").mockImplementation((k) => (k.includes(".homesafe.") ? Promise.reject(new Error("locked")) : get(k)));
    await takeAwayDone(kv, n.device, ME);
    await n.front();
    await n.wait(500);
    broken.mockRestore();
    expect(n.alerts()).toEqual([n.end, n.end + 30 * MIN]);
  });

  it("the app asks for that at its start, for whoever is signed in", async () => {
    const api = fakeApi({ firstName: "Amani" });
    const kv = memoryKv();
    const first = await bootShell({ kv, fetch: api.fetch, baseUrl: "http://api.test" });
    await first.session.startPhone(api.phone);
    await first.session.verifyPhone(api.phone, "123456");
    const me = first.session.accountId()!;
    await saveHomeSafe(first.kv, me, "plan-1", HOME_SAFE_OFF);
    const taken = vi.spyOn(phoneDevice, "cancelAlerts");
    await bootShell({ kv, fetch: api.fetch, baseUrl: "http://api.test" });
    await vi.waitFor(() => expect(taken).toHaveBeenCalledWith("plan-1"));
    taken.mockRestore();
  });
});

describe("orders of two and three taps", () => {
  const TIMES = [-60, -20, 0, 10, 40, 130, 170];
  const TAPS = ["not-yet", "im-home", "another", "chosen", "switch", "reopen", "front", "im-home twice", "turn-on", "take back", "allow"] as const;
  const PHONES = ["ok", "ok", "late", "very late", "never", "off", "turned on later"] as const;
  /** The same orders every time. */
  function dice(seed: number) {
    let x = (seed * 2654435761) >>> 0 || 1;
    return (k: number) => {
      x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
      return x % k;
    };
  }

  async function drive(seed: number): Promise<{ looks: number; wrong: string[] }> {
    const roll = dice(seed);
    const phone = PHONES[seed % PHONES.length]!;
    const checkOn = seed % 4 !== 3;
    // Some have not been asked yet: "Turn on" is then on the page.
    const consent = phone !== "turned on later" && seed % 5 > 1;
    const taps = Array.from({ length: 2 + (seed % 2) }, () => ({ tap: TAPS[roll(TAPS.length)]!, at: TIMES[roll(TIMES.length)]!, gap: [0, 60, 20_000][roll(3)]! })).sort((a, b) => a.at - b.at);
    const n = await openNight({
      from: taps[0]!.at * MIN, checkOn, consent,
      off: phone === "off" || phone === "turned on later", delay: phone === "late" ? 150 : phone === "very late" ? 7_000 : phone === "never" ? NEVER : 0,
    });
    const did: string[] = [];
    let home = false;
    const wrong: string[] = [];
    let looks = 0;
    const look = (settled: boolean) => {
      looks++;
      const words = [...disagree(n, settled), ...(settled ? cardWrong(n) : [])];
      wrong.push(...words.map((w) => `#${seed} ${phone}, ${checkOn ? "on" : "off"}: ${did.join(", ")}${settled ? "" : " (at once)"}: ${w}`));
    };
    await n.open();
    look(false);
    for (const [i, t] of taps.entries()) {
      if (n.now() < n.end + t.at * MIN) await n.goTo(t.at * MIN);
      if (phone === "turned on later" && i === 1) {
        n.phone.off = false;
        const yes = at("consent-notifications-yes");
        if (yes) fireEvent.click(yes);
        else await n.front();
        did.push("notifications on");
        await n.wait(1_000);
        look(true);
      }
      did.push(`${t.tap} at ${t.at}`);
      if (t.tap === "take back" || t.tap === "allow") n.phone.off = t.tap === "take back";
      // A phone that no longer allows them shows none of those it holds.
      if (t.tap === "take back") n.device.alerts.clear();
      const el = t.tap === "not-yet" || t.tap === "im-home" ? at(t.tap) : t.tap === "im-home twice" ? at("im-home") : t.tap === "turn-on" ? at("consent-notifications-yes") : t.tap === "switch" ? theSwitch() : t.tap === "chosen" ? chips().find(isChosen) : t.tap === "another" ? chips().filter((e) => !isChosen(e)).at(-1) : null;
      if (t.tap === "reopen") {
        cleanup();
        await n.open();
      } else if (t.tap === "front" || t.tap === "take back" || t.tap === "allow") await n.front();
      else if (el) {
        if (t.tap.startsWith("im-home")) home = true;
        fireEvent.click(el);
        if (t.tap === "im-home twice") fireEvent.click(el);
      }
      else did.push("(not there)");
      await n.wait(0);
      // Taken back a moment ago: the page has not asked the phone yet.
      if (t.tap !== "take back") look(false);
      await n.wait(t.gap);
      if (t.tap !== "take back" || t.gap > 15_000) look(t.gap > 15_000);
    }
    await n.wait(20_000);
    look(true);
    // Until the last ask has come, the words go one after the other.
    for (const m of [175, 205, 260]) {
      await n.goTo(m * MIN);
      look(true);
    }
    if (n.alerts().length) wrong.push(`#${seed}: alerts left`);
    const sent = n.night.callsTo("nightHomeSafe").length;
    if (sent !== (home ? 1 : 0)) wrong.push(`#${seed} ${did.join(", ")}: "I'm home" was sent ${sent} times`);
    cleanup();
    return { looks, wrong };
  }

  const many = Number(process.env.NIGHT_ORDERS ?? 42);
  const first = Number(process.env.NIGHT_PART ?? 0) * many;
  it(`${many} orders: after each tap the words and the alerts agree`, async () => {
    const wrong: string[] = [];
    let looks = 0;
    for (let i = first; i < first + many; i++) {
      const r = await drive(i);
      looks += r.looks;
      wrong.push(...r.wrong);
    }
    if (process.env.NIGHT_ORDERS) console.log(`${many} orders from ${first}, ${looks} looks, ${wrong.length} wrong`);
    expect(wrong.slice(0, 20)).toEqual([]);
    expect(looks).toBeGreaterThan(many * 8);
  }, 600_000);
});
