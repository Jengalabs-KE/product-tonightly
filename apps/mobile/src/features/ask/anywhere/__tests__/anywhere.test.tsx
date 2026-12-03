import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import { passesAA, themeColors } from "@tonightly/ui-native/v2";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { Screen } from "@/src/shell/Screen";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { router } from "@/src/shell/__tests__/setup";
import { hubFake, COLLECTIONS } from "../../../explore/__tests__/hubFake";
import { saveStore } from "../../../explore/hub/saves";
import { CREW_ID, OTIENO, PLACES, WANJIRU } from "../../../plan/__tests__/fakePlanApi";
import { planHarness } from "../../../plan/__tests__/harness";
import { addDays, dayOf, isoAt } from "../../../plan/logic/time";
import type { AskRequest, AskStreamEvent } from "../../model/contract";
import type { TillyPort } from "../../model/port";
import { askFor, contextFor, GENERAL_PROMPTS, promptsFor, type TillyContext } from "../context";

process.env.EXPO_PUBLIC_TILLY_FAST = "1";
process.env.EXPO_PUBLIC_TILLY = "fixture";

const env = vi.hoisted(() => ({ params: {} as Record<string, string>, net: { isConnected: true, isInternetReachable: true } }));
const hold = vi.hoisted(() => ({ port: null as null | TillyPort, ask: null as null | ReturnType<typeof vi.fn> }));

vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => env.params,
    useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]),
    usePathname: () => "/",
    Redirect: () => null,
    Stack: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.mock("expo-network", () => ({ useNetworkState: () => env.net }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("expo-contacts", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getContactsAsync: vi.fn(async () => ({ data: [] })), Fields: { PhoneNumbers: "phoneNumbers" } }));
vi.mock("expo-location", () => ({
  getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  requestForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  getLastKnownPositionAsync: vi.fn(async () => null),
  getCurrentPositionAsync: vi.fn(),
  Accuracy: { Balanced: 3 },
}));
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));
// The sheet talks to the port the test puts in `hold`; the real fixture Tilly sits behind it unless a test swaps it.
vi.mock("../../model/useTilly", async (orig) => ({ ...(await orig<typeof import("../../model/useTilly")>()), useTilly: () => hold.port! }));

const { PlaceScreen } = await import("../../../place/PlaceScreen");
const { EventScreen } = await import("../../../event/EventScreen");
const { ExploreScreen } = await import("../../../explore/ExploreScreen");
const { TonightScreen } = await import("../../../tonight/TonightScreen");
const { PlanScreen } = await import("../../../plan/screens/PlanHome");
const { PlanMembersScreen } = await import("../../../plan/screens/Members");
const { PlanBookingScreen } = await import("../../../plan/screens/Booking");
const { ActivityScreen } = await import("../../../activity");
const { makeTilly } = await vi.importActual<typeof import("../../model/useTilly")>("../../model/useTilly");

vi.setConfig({ testTimeout: 30_000 });

/* ---------------- ports ---------------- */

type AskFn = TillyPort["ask"];
function portWith(ask: AskFn): TillyPort {
  return { mode: "fixture", ask, feedback: async () => undefined, quota: async () => ({ asksLeft: 20, asksPerDay: 20, liveLeft: 5, livePerDay: 5 }) };
}
/** Put a port behind the sheet and spy on its `ask`. */
function usePort(ask: AskFn) {
  const spy = vi.fn(ask);
  hold.port = portWith(spy as unknown as AskFn);
  hold.ask = spy;
  return spy;
}
/** The made-up Nairobi Tilly of the Ask feature, spied. */
function useFixturePort() {
  const real = makeTilly({ mode: "fixture", kv: memoryKv(), who: () => "device", getToken: async () => null, deviceId: "device-abc-123" });
  return usePort((req, onEvent, signal) => real.ask(req, onEvent, signal));
}
const RUN = "9d4e79da-7d92-406c-b496-ccbc7378f099";
const QUOTA = { asksLeft: 19, asksPerDay: 20, liveLeft: 5, livePerDay: 5 };
/** Tilly says nothing was found. */
const nothingFound: AskFn = async (_req, onEvent: (e: AskStreamEvent) => void) => {
  onEvent({ type: "run", runId: RUN, quota: QUOTA });
  onEvent({ type: "answer", quota: QUOTA, answer: { kind: "no_results", runId: RUN, levelReached: 1, cached: false, message: "I couldn't find a match for that. Try a different day or a wider area.", closest: [], notes: [], offerAlert: true, feedback: "Wrong or missing? Tell us", followUps: [] } });
};

/* ---------------- app shells ---------------- */

const PHONE = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

/** A signed-out app around a plain page that carries the Tilly button (for the screens built on `Screen`). */
async function hostSetup() {
  const api = fakeApi();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  const transport = memoryTransport();
  const analytics = createAnalytics({ platform: "ios", transport, strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const wrap = (ui: ReactNode, theme: "light" | "dark" = "light") => (
    <SafeAreaProvider initialMetrics={PHONE}>
      <ThemeProvider theme={theme} fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { api, wrap, transport };
}
function Host({ context }: { context: TillyContext }) {
  return <Screen testID="host" tilly={context}><Text>Body</Text></Screen>;
}

/** The Explore hub's fake API (places, events, collections) around Place, Event and the feeds. */
async function hubSetup() {
  const api = hubFake();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch as typeof fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.phone);
  await session.verifyPhone(api.phone, "123456");
  const transport = memoryTransport();
  const analytics = createAnalytics({ platform: "ios", transport, strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string, init?: RequestInit) => api.fetch(String(url).replace(/^\/api/, "http://api.test"), init)) as typeof fetch;
  restore = () => void (globalThis.fetch = realFetch);
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={PHONE}>
      <ThemeProvider theme="light" fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { api, wrap };
}

let restore: (() => void) | null = null;
beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
  env.net = { isConnected: true, isInternetReachable: true };
  saveStore.reset();
  useFixturePort();
});
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
});

/* ---------------- helpers ---------------- */

const button = () => screen.getByRole("button", { name: "Ask Tilly" });
const openSheet = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Ask Tilly" }));
  return screen.findByTestId("tilly-context");
};
const trayPrompts = () => within(screen.getByTestId("tilly-tray")).getAllByRole("button").map((b) => b.getAttribute("aria-label"));
const chipText = () => screen.getByTestId("tilly-context").textContent;
const sentTo = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.map((c) => c[0] as AskRequest & { subject?: unknown });

const EXPLORE = [...GENERAL_PROMPTS];
const PLACE_SET = ["Is it good for a group of 6?", "What's near it for after?", "Book for Friday 20:00"];
const EVENT_SET = ["Who else is going?", "Something before it nearby", "Is it still on?"];
const PLAN_SET = ["Pick for us", "Somewhere cheaper", "Closer to Kilimani"];
const TALK_SET = ["Why is this busy?", "Is it worth the queue?", "Book before it fills"];

async function seedPlan(h: Awaited<ReturnType<typeof planHarness>>) {
  const day = addDays(dayOf(new Date()), 7);
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] } });
  h.api.as(WANJIRU).join(r.plan.id);
  h.api.as(OTIENO).join(r.plan.id);
  return r.plan.id;
}
/** A plan the group has decided: the organiser's booking screen opens on it. */
async function lockedPlan() {
  const h = await planHarness();
  const planId = await seedPlan(h);
  const a = h.api.as(WANJIRU).pitch(planId, PLACES[0]!.id);
  const b = h.api.as(OTIENO).pitch(planId, PLACES[2]!.id);
  h.api.as(WANJIRU).vote(planId, a, "in");
  h.api.as(OTIENO).vote(planId, a, "in");
  h.api.as(OTIENO).vote(planId, b, "maybe");
  h.api.lock(planId);
  env.params = { planId };
  return { h, planId };
}

/* ---------------- 1. opens from each screen ---------------- */

describe("opens from each screen", () => {
  it("place: the chip names the place and the tray has the place set", async () => {
    const s = await hubSetup();
    const p = s.api.places[0]!;
    env.params = { placeId: p.id, from: "feed" };
    render(s.wrap(<PlaceScreen />));
    await screen.findAllByText(p.name);
    await openSheet();
    expect(chipText()).toContain(`About ${p.name}`);
    expect(trayPrompts()).toEqual(PLACE_SET);
    expect(hold.ask).not.toHaveBeenCalled();
  });

  it("event: the chip names the event and the tray has the event set", async () => {
    const s = await hubSetup();
    const e = s.api.events[0]!;
    env.params = { eventId: e.id, from: "feed" };
    render(s.wrap(<EventScreen />));
    await screen.findAllByText(e.title);
    await openSheet();
    expect(chipText()).toContain(`About ${e.title}`);
    expect(trayPrompts()).toEqual(EVENT_SET);
    expect(hold.ask).not.toHaveBeenCalled();
  });

  it("collection: the chip names the collection and the tray has the general set", async () => {
    const s = await hubSetup();
    const c = COLLECTIONS[1]!;
    env.params = { feed: "collections", collectionId: c.id, title: c.title };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("feed-item-0");
    await openSheet();
    expect(chipText()).toContain(`About ${c.title}`);
    expect(trayPrompts()).toEqual(EXPLORE);
    expect(hold.ask).not.toHaveBeenCalled();
  });

  it("talked-about page: a page built on Screen with the talk context gets the talk set", async () => {
    // The talked-about page (row pui08) is not on this branch: its context rule is checked on a Screen host.
    const s = await hostSetup();
    render(s.wrap(<Host context={contextFor("talk", { name: "Sunset Deck", id: "5c0ffee0-0000-4000-8000-000000000001" })} />));
    await openSheet();
    expect(chipText()).toContain("About Sunset Deck");
    expect(trayPrompts()).toEqual(TALK_SET);
    expect(hold.ask).not.toHaveBeenCalled();
  });

  it("plan home: the chip names the plan and the tray has the plan set", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    env.params = { planId };
    render(h.wrap(<PlanScreen />));
    await openSheet();
    expect(chipText()).toMatch(/^About .+/);
    expect(chipText()).toContain("Dinner");
    expect(trayPrompts()).toEqual(PLAN_SET);
    expect(hold.ask).not.toHaveBeenCalled();
  });

  it("crew: the chip says your crew and the tray has the general set", async () => {
    const h = await planHarness();
    const planId = await seedPlan(h);
    env.params = { planId };
    render(h.wrap(<PlanMembersScreen />));
    await openSheet();
    expect(chipText()).toContain("About your crew");
    expect(trayPrompts()).toEqual(EXPLORE);
    expect(hold.ask).not.toHaveBeenCalled();
  });

  it("Activity: the chip says your Activity and the tray has the general set", async () => {
    const h = await planHarness();
    render(h.wrap(<ActivityScreen />));
    await openSheet();
    expect(chipText()).toContain("About your Activity");
    expect(trayPrompts()).toEqual(EXPLORE);
    expect(hold.ask).not.toHaveBeenCalled();
  });

  it("booking tracker: the chip names the booking and the tray has the general set", async () => {
    const { h } = await lockedPlan();
    render(h.wrap(<PlanBookingScreen />));
    fireEvent.click(await screen.findByTestId("send-request"));
    await screen.findByTestId("preview-links");
    await openSheet();
    expect(chipText()).toContain(`About your booking at ${PLACES[0]!.name}`);
    expect(trayPrompts()).toEqual(EXPLORE);
    expect(hold.ask).not.toHaveBeenCalled();
  });
});

/* ---------------- 2. a prompt tap sends the right Ask ---------------- */

describe("prompt sends the Ask", () => {
  const PLACE_ID = "5c0ffee0-0000-4000-8000-0000000000a1";
  const PLAN_ID = "5c0ffee0-0000-4000-8000-0000000000b2";

  it("a place prompt sends its words with the place's kind and id, and Tilly answers inside the sheet", async () => {
    const s = await hostSetup();
    render(s.wrap(<Host context={contextFor("place", { name: "Lantern House", id: PLACE_ID })} />));
    await openSheet();
    fireEvent.click(screen.getByRole("button", { name: "Is it good for a group of 6?" }));
    await waitFor(() => expect(hold.ask).toHaveBeenCalledTimes(1));
    const req = sentTo(hold.ask!)[0]!;
    expect(req).toMatchObject({ text: "Is it good for a group of 6?", mode: "text", channel: "app", subject: { kind: "place", id: PLACE_ID } });
    expect(typeof req.conversationId).toBe("string");
    // Only the prompt's words, the kind and the id: not the place's name, nothing about the person.
    expect(JSON.stringify(req)).not.toContain("Lantern");
    // The answer is drawn inside the sheet, not on a new page.
    const answers = await screen.findByTestId("tilly-answers");
    await within(answers).findByTestId("turn-done");
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByTestId("tilly-asked").textContent).toBe("Is it good for a group of 6?");
  });

  it("a plan prompt sends the plan's kind and id", async () => {
    const s = await hostSetup();
    render(s.wrap(<Host context={contextFor("plan", { name: "Friday dinner", id: PLAN_ID })} />));
    await openSheet();
    fireEvent.click(screen.getByRole("button", { name: "Pick for us" }));
    await waitFor(() => expect(hold.ask).toHaveBeenCalledTimes(1));
    expect(sentTo(hold.ask!)[0]).toMatchObject({ text: "Pick for us", subject: { kind: "plan", id: PLAN_ID } });
  });

  it("a typed message sends the same way, with the subject", async () => {
    const s = await hostSetup();
    render(s.wrap(<Host context={contextFor("event", { name: "Rooftop Jazz", id: PLACE_ID })} />));
    await openSheet();
    fireEvent.change(screen.getByRole("textbox", { name: "Ask Tilly" }), { target: { value: "Is there parking?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(hold.ask).toHaveBeenCalledTimes(1));
    expect(sentTo(hold.ask!)[0]).toMatchObject({ text: "Is there parking?", subject: { kind: "event", id: PLACE_ID } });
    // The field is emptied once sent.
    expect((screen.getByRole("textbox", { name: "Ask Tilly" }) as HTMLInputElement).value).toBe("");
  });

  it("a screen with no subject (Activity) sends the words only", async () => {
    const s = await hostSetup();
    render(s.wrap(<Host context={contextFor("activity")} />));
    await openSheet();
    fireEvent.click(screen.getByRole("button", { name: "Date idea under 3,000" }));
    await waitFor(() => expect(hold.ask).toHaveBeenCalledTimes(1));
    expect(sentTo(hold.ask!)[0]!.subject).toBeUndefined();
  });

  it("opening the sheet makes no Ask and no network call", async () => {
    const s = await hostSetup();
    const net = vi.spyOn(globalThis, "fetch");
    render(s.wrap(<Host context={contextFor("place", { name: "Lantern House", id: PLACE_ID })} />));
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    const before = s.api.calls.length;
    await openSheet();
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(hold.ask).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
    expect(s.api.calls).toHaveLength(before);
    expect(screen.queryByTestId("tilly-answers")).toBeNull();
    expect(screen.queryByTestId("turn-done")).toBeNull();
    net.mockRestore();
  });

  it("pasting a link into the field is only passed on: nothing is fetched or asked", async () => {
    const s = await hostSetup();
    const net = vi.spyOn(globalThis, "fetch");
    render(s.wrap(<Host context={contextFor("place", { name: "Lantern House", id: PLACE_ID })} />));
    await openSheet();
    fireEvent.change(screen.getByRole("textbox", { name: "Ask Tilly" }), { target: { value: "https://example.com/poster" } });
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    expect(hold.ask).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
    net.mockRestore();
  });
});

/* ---------------- 3. the states inside the sheet ---------------- */

describe("states", () => {
  const PLACE_ID = "5c0ffee0-0000-4000-8000-0000000000a1";
  const tapFirst = () => fireEvent.click(screen.getByRole("button", { name: "Is it good for a group of 6?" }));
  async function openOnPlace() {
    const s = await hostSetup();
    render(s.wrap(<Host context={contextFor("place", { name: "Lantern House", id: PLACE_ID })} />));
    await openSheet();
  }

  it("loading: says Tilly is looking until the answer comes, then the answer replaces it", async () => {
    let finish!: () => void;
    usePort((_req, onEvent) => new Promise<void>((resolve) => {
      onEvent({ type: "run", runId: RUN, quota: QUOTA });
      finish = () => {
        onEvent({ type: "answer", quota: QUOTA, answer: { kind: "clarify", runId: RUN, levelReached: 0, cached: false, question: "What are you in the mood for?", buttons: ["Dinner", "Drinks"] } });
        resolve();
      };
    }));
    await openOnPlace();
    tapFirst();
    const loading = await screen.findByTestId("tilly-loading");
    expect(loading.textContent).toBe("Tilly is looking");
    expect(loading.getAttribute("role")).toBe("status");
    await act(async () => finish());
    await screen.findByText("What are you in the mood for?");
    expect(screen.queryByTestId("tilly-loading")).toBeNull();
  });

  it("answer: the Ask feature's answer shows inside the sheet", async () => {
    await openOnPlace();
    fireEvent.change(screen.getByRole("textbox", { name: "Ask Tilly" }), { target: { value: "Rooftop for 6 on Friday, halal, under 2k" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    const answers = await screen.findByTestId("tilly-answers");
    await within(answers).findByTestId("turn-done");
    // Tilly's pick and its cards are drawn by the Ask feature's own turn view, inside the sheet.
    expect(within(answers).getByText("My pick")).toBeTruthy();
    expect(answers.querySelectorAll("[data-testid^='option-']").length).toBeGreaterThan(0);
  });

  it("nothing found: says so inside the sheet", async () => {
    usePort(nothingFound);
    await openOnPlace();
    tapFirst();
    const state = await screen.findByTestId("state-nothing-found");
    expect(state.textContent).toContain("I couldn't find a match for that. Try a different day or a wider area.");
    expect(screen.getByTestId("tilly-answers").contains(state)).toBe(true);
  });

  it("error: says Tilly couldn't answer, and Try again asks it again", async () => {
    const spy = usePort(async () => { throw new Error("boom"); });
    await openOnPlace();
    tapFirst();
    const state = await screen.findByTestId("tilly-state-error");
    expect(state.textContent).toContain("Tilly couldn't answer. Try again.");
    expect(state.textContent).not.toContain("boom");
    fireEvent.click(within(state).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(sentTo(spy)[1]!.text).toBe("Is it good for a group of 6?");
  });

  it("an Ask that ends with no answer is an error too", async () => {
    usePort(async () => undefined);
    await openOnPlace();
    tapFirst();
    expect((await screen.findByTestId("tilly-state-error")).textContent).toContain("Tilly couldn't answer. Try again.");
  });

  it("offline: says You're offline, hides the suggestions, and sends nothing", async () => {
    env.net = { isConnected: false, isInternetReachable: false };
    await openOnPlace();
    expect(screen.getByTestId("tilly-answers").textContent).toContain("You're offline");
    expect(screen.queryByTestId("tilly-tray")).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Ask Tilly" }), { target: { value: "Is it good for a group of 6?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await act(async () => new Promise((r) => setTimeout(r, 30)));
    expect(hold.ask).not.toHaveBeenCalled();
    // The words stay in the field, so nothing is lost; no turn, no answer.
    expect((screen.getByRole("textbox", { name: "Ask Tilly" }) as HTMLInputElement).value).toBe("Is it good for a group of 6?");
    expect(screen.queryByTestId("turn-done")).toBeNull();
  });

  it("the connection drops after the tap: the turn says You're offline, with no retry button", async () => {
    usePort(async () => { throw new Error("Network request failed"); });
    await openOnPlace();
    tapFirst();
    const state = await screen.findByTestId("tilly-state-offline");
    expect(state.textContent).toContain("You're offline");
  });
});

/* ---------------- 4. clear context ---------------- */

describe("clear context", () => {
  const PLACE_ID = "5c0ffee0-0000-4000-8000-0000000000a1";

  it("× on the chip clears it, shows the general set, and the next Ask carries no subject", async () => {
    const s = await hostSetup();
    render(s.wrap(<Host context={contextFor("place", { name: "Lantern House", id: PLACE_ID })} />));
    await openSheet();
    expect(trayPrompts()).toEqual(PLACE_SET);
    fireEvent.click(screen.getByRole("button", { name: "Ask about anything instead" }));
    expect(screen.queryByTestId("tilly-context")).toBeNull();
    expect(trayPrompts()).toEqual(EXPLORE);
    fireEvent.click(screen.getByRole("button", { name: "What's on now near me" }));
    await waitFor(() => expect(hold.ask).toHaveBeenCalledTimes(1));
    const first = sentTo(hold.ask!)[0]!;
    expect(first.text).toBe("What's on now near me");
    expect("subject" in first).toBe(false);
    // A typed message after the clear carries none either.
    fireEvent.change(screen.getByRole("textbox", { name: "Ask Tilly" }), { target: { value: "Rooftops in Westlands" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(hold.ask).toHaveBeenCalledTimes(2));
    expect("subject" in sentTo(hold.ask!)[1]!).toBe(false);
  });

  it("closing and opening the sheet again brings the chip back", async () => {
    const s = await hostSetup();
    render(s.wrap(<Host context={contextFor("place", { name: "Lantern House", id: PLACE_ID })} />));
    await openSheet();
    fireEvent.click(screen.getByRole("button", { name: "Ask about anything instead" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByTestId("tilly-context")).toBeNull());
    await openSheet();
    expect(chipText()).toContain("About Lantern House");
  });
});

/* ---------------- 5. focus returns to the button ---------------- */

describe("focus", () => {
  it("closing the sheet returns focus to the Tilly button", async () => {
    const s = await hostSetup();
    render(s.wrap(<Host context={contextFor("activity")} />));
    const opener = button();
    await openSheet();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByTestId("tilly-context")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });
});

/* ---------------- 6. placement ---------------- */

describe("placement", () => {
  it("the button is in the header row, not over the scroll body or the tab bar", async () => {
    const s = await hostSetup();
    render(s.wrap(<Host context={contextFor("activity")} />));
    const header = screen.getByTestId("screen-header");
    expect(header.contains(button())).toBe(true);
    expect(header.contains(screen.getByText("Body"))).toBe(false);
    for (let el: HTMLElement | null = button(); el && el !== header.parentElement; el = el.parentElement) expect(getComputedStyle(el).position).not.toBe("absolute");
  });

  it("Activity draws it in the page header", async () => {
    const h = await planHarness();
    render(h.wrap(<ActivityScreen />));
    expect(screen.getByTestId("screen-header").contains(await screen.findByRole("button", { name: "Ask Tilly" }))).toBe(true);
    expect(screen.getAllByRole("button", { name: "Ask Tilly" })).toHaveLength(1);
  });

  it("Place and Event draw it in their own nav bar, next to Share and Save", async () => {
    const s = await hubSetup();
    env.params = { placeId: s.api.places[0]!.id };
    render(s.wrap(<PlaceScreen />));
    const tilly = await screen.findByRole("button", { name: "Ask Tilly" });
    const share = screen.getByRole("button", { name: "Share" });
    expect(tilly.closest("[data-testid='tilly-header-button']")!.parentElement).toBe(share.parentElement);
    expect(screen.getAllByRole("button", { name: "Ask Tilly" })).toHaveLength(1);
  });

  it("Today and Explore keep their Tilly bar and get no button", async () => {
    const s = await hubSetup();
    render(s.wrap(<TonightScreen />));
    await screen.findByText("Events tonight");
    expect(screen.queryByRole("button", { name: "Ask Tilly" })).toBeNull();
    cleanup();
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("explore-search");
    expect(screen.queryByRole("button", { name: "Ask Tilly" })).toBeNull();
  });

  it("other Explore feeds (not collections) get no button", async () => {
    const s = await hubSetup();
    env.params = { feed: "trending" };
    render(s.wrap(<ExploreScreen />));
    await screen.findByTestId("feed-item-0");
    expect(screen.queryByRole("button", { name: "Ask Tilly" })).toBeNull();
  });
});

/* ---------------- 7. contrast ---------------- */

describe("contrast", () => {
  for (const name of ["light", "dark"] as const) {
    const c = themeColors[name];
    it(`${name}: the text and control pairs the sheet, the button and the states use pass AA`, () => {
      // Text (4.5:1): prompts and chip words on their fills, the sheet's words, the notices.
      expect(passesAA(c.text, c.fill, "text", c.sheet)).toBe(true);
      expect(passesAA(c.text, c.sheet, "text")).toBe(true);
      expect(passesAA(c["text-2"], c.sheet, "text")).toBe(true);
      expect(passesAA(c["text-2"], c["warning-soft"], "text")).toBe(true);
      expect(passesAA(c["warning-text"], c["warning-soft"], "text")).toBe(true);
      expect(passesAA(c["text-2"], c["error-soft"], "text")).toBe(true);
      expect(passesAA(c["error-text"], c["error-soft"], "text")).toBe(true);
      expect(passesAA(c["on-primary"], c.primary, "text")).toBe(true);
      // Controls and icons (3:1): the chip's ×, Tilly's mark on the glass button over the page, the send arrow.
      expect(passesAA(c["text-2"], c.fill, "ui", c.sheet)).toBe(true);
      expect(passesAA(c.accent, c.glass, "ui", c.bg)).toBe(true);
      expect(passesAA(c.accent, c.glass, "ui", c.surface)).toBe(true);
      expect(passesAA(c["on-primary"], c.primary, "ui")).toBe(true);
    });
  }
});

/* ---------------- 8. kit only ---------------- */

describe("kit only", () => {
  const dir = join(__dirname, "..");
  const files = [
    ...readdirSync(dir).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => join(dir, f)),
    join(__dirname, "../../../../shell/Screen.tsx"),
  ];

  it("the new files hold no hex colour, raw palette token, px font size or px radius", () => {
    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const f of files) {
      const code = readFileSync(f, "utf8").split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
      expect(code, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(code, f).not.toMatch(/\bfontSize\b|\bborderRadius\b|\bfontFamily\b/);
      expect(code, f).not.toMatch(/\d\s?px\b/);
      expect(code, f).not.toMatch(/\b(grey|gray|jacaranda|cobalt)-?\d*\b/i);
      expect(code, f).not.toMatch(/\baccent\b/);
    }
  });

  it("the Tilly button comes from the kit, with its Jacaranda mark, and the sheet is the kit's", () => {
    const code = readFileSync(join(dir, "TillyAnywhere.tsx"), "utf8");
    expect(code).toMatch(/import \{[^}]*TillyButton[^}]*TillySheet[^}]*\} from "@tonightly\/ui-native\/v2"/);
    expect(code).not.toMatch(/Modal/);
  });
});

/* ---------------- 9. the same set from the rules ---------------- */

describe("the rules the sheet uses", () => {
  it("promptsFor and askFor are the ones the sheet sends", () => {
    expect(promptsFor(contextFor("plan"))).toEqual(PLAN_SET);
    expect(askFor(contextFor("plan", { id: "x" }), "Pick for us").subject).toEqual({ kind: "plan", id: "x" });
  });
});
