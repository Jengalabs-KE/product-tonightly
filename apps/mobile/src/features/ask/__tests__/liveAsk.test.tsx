/**
 * The Ask screen on the live route (`POST /ask`), with the route mocked: streamed cards, thinking,
 * nothing found, cap reached, offline and error each have their own state; a tap opens the place or
 * event; no paid service is called. Made-up places only.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { API_URL } from "@/src/shell/config";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { router } from "@/src/shell/__tests__/setup";
import type { AskAnswer, AskOption, AskQuota, AskStreamEvent } from "../model/contract";
import { AskHttpError, failureOf } from "../model/errors";
import { liveTilly } from "../model/liveTilly";
import { EMPTY_THREAD, threadReducer } from "../model/thread";

delete process.env.EXPO_PUBLIC_TILLY; // the app's own setting: live

const params: Record<string, string | undefined> = {};
vi.mock("expo-router", async () => {
  const s = await import("@/src/shell/__tests__/setup");
  return { router: s.router, useRouter: () => s.router, useLocalSearchParams: () => params, usePathname: () => "/ask", useFocusEffect: () => undefined, Redirect: () => null };
});

const net = { connected: true };
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: net.connected, isInternetReachable: net.connected }) }));

vi.mock("../voice/recorder", () => ({
  useRecorder: () => ({ available: false, requestPermission: async () => false, start: async () => undefined, stop: async () => null, cancel: async () => undefined, discard: () => undefined }),
}));

/** The streaming fetch the app uses on phones (expo/fetch), as the test's mocked route. */
type Route = (url: string, init: RequestInit) => Promise<Response> | Response;
const route: { handler: Route; seen: { url: string; init: RequestInit }[] } = { handler: () => json(404, {}), seen: [] };
vi.mock("expo/fetch", () => ({
  fetch: async (url: string, init: RequestInit) => {
    route.seen.push({ url, init });
    return route.handler(url, init);
  },
}));

const { AskScreen } = await import("../AskScreen");

const enc = new TextEncoder();
const QUOTA: AskQuota = { asksLeft: 19, asksPerDay: 20, liveLeft: 5, livePerDay: 5 };
const RUN = "0c9b1d8e-3f6a-4d2b-9a57-1e2f3a4b5c6d";
const PLACE = "a1111111-1111-4111-8111-111111111111";
const EVENT = "b2222222-2222-4222-8222-222222222222";
const PLACE2 = "c3333333-3333-4333-8333-333333333333";

function json(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

const line = (e: AskStreamEvent) => JSON.stringify(e) + "\n";

function option(over: Partial<AskOption> & { refId: string; title: string }): AskOption {
  return {
    origin: "database", kind: "place", category: "drinks", subtitle: "Rooftop bar", area: "Westlands", why: "Rooftop in Westlands, about KSh 1,800 a head.", trust: "verified", confidence: 0.9,
    freshness: { checkedAt: "2026-12-01T08:00:00.000Z", label: "checked 6h ago" }, sources: [], cautions: [], actions: [{ kind: "plan_this" }, { kind: "save" }], level: 1, ...over,
  };
}
const SKY = option({ refId: PLACE, title: "Sundowner Sky Deck" });
const COMEDY = option({ refId: EVENT, kind: "event", category: "events", subtitle: "Comedy", title: "Laugh Lab Live", startsAt: "2026-12-04T18:00:00.000Z", actions: [{ kind: "plan_this" }] });
const CLOSE = option({ refId: PLACE2, title: "Tokyo Tides", subtitle: "Sushi", area: "Westlands" });

function optionsAnswer(options: AskOption[]): AskAnswer {
  return { kind: "options", runId: RUN, levelReached: 1, cached: false, intro: "Two good ones for tonight.", options, notes: [], feedback: "Wrong or missing? Tell us", followUps: ["Cheaper"] };
}

/** A body the test feeds by hand, so it can look at the screen between two chunks. */
function controlled() {
  const queue: (Uint8Array | null)[] = [];
  let wake: (() => void) | null = null;
  const next = async (): Promise<Uint8Array | null> => {
    while (!queue.length) await new Promise<void>((r) => (wake = r));
    return queue.shift()!;
  };
  const poke = () => wake?.();
  return {
    push(s: string) { queue.push(enc.encode(s)); poke(); },
    end() { queue.push(null); poke(); },
    response: { ok: true, status: 200, body: { getReader: () => ({ read: async () => { const v = await next(); return v ? { done: false, value: v } : { done: true, value: undefined }; }, cancel: async () => undefined }) } } as unknown as Response,
  };
}

/** A route that answers an Ask with these lines and ends the stream. */
function replying(events: AskStreamEvent[]): Route {
  return (url) => {
    if (url.endsWith("/ask/quota")) return json(200, QUOTA);
    const c = controlled();
    c.push(events.map(line).join(""));
    c.end();
    return c.response;
  };
}

/** Signed out, so the C-AI answer lives on the phone; most tests start with a yes to it. */
async function setup(o: { ai?: boolean } = {}) {
  const api = fakeApi();
  const kv = memoryKv(o.ai === false ? {} : { "tonightly.ask.ai.device": "yes:c-ai-1" });
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  const transport = memoryTransport();
  const analytics = createAnalytics({ platform: "ios", transport, strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme="light" fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { wrap, api, transport, kv };
}

const askCalls = () => route.seen.filter((c) => /\/ask$/.test(c.url));

beforeEach(() => {
  for (const k of Object.keys(params)) delete params[k];
  route.seen = [];
  route.handler = () => json(404, {});
  net.connected = true;
  vi.clearAllMocks();
});
afterEach(() => vi.restoreAllMocks());

describe("a text Ask on the live route", () => {
  it("shows Tilly thinking, then streams cards as they arrive, then the answer", async () => {
    params.q = "rooftop in Westlands tonight";
    const body = controlled();
    route.handler = (url) => (url.endsWith("/ask/quota") ? json(200, QUOTA) : body.response);
    const { wrap } = await setup();
    render(wrap(<AskScreen />));

    // The request is on its way and nothing has come back yet.
    expect(await screen.findByTestId("thinking")).toBeTruthy();
    await waitFor(() => expect(askCalls()).toHaveLength(1));
    const sent = askCalls()[0]!;
    expect(sent.url).toBe(`${API_URL}/ask`);
    expect(sent.init.method).toBe("POST");
    expect(JSON.parse(sent.init.body as string)).toMatchObject({ text: "rooftop in Westlands tonight", mode: "text", channel: "app" });
    expect((sent.init.headers as Record<string, string>)["x-device-id"]).toBe("device-abc-123");

    // First chunk ends in the middle of a line: only whole events count.
    const first = line({ type: "run", runId: RUN, quota: QUOTA }) + line({ type: "understood", summary: ["Rooftop", "Westlands", "Tonight"] }) + line({ type: "searching", step: "ours" }) + line({ type: "options", level: 1, options: [SKY, COMEDY] });
    await act(async () => body.push(first.slice(0, first.length - 20)));
    expect(screen.queryByTestId(`option-${COMEDY.refId}`)).toBeNull();
    await act(async () => body.push(first.slice(first.length - 20)));
    expect(await screen.findByTestId(`option-${PLACE}`)).toBeTruthy();
    expect(screen.getByTestId(`option-${EVENT}`)).toBeTruthy();
    // Cards are on screen while the turn is still running: this is the stream, not one answer at the end.
    expect(screen.getByTestId("turn-streaming")).toBeTruthy();
    expect(screen.queryByTestId("thinking")).toBeNull();
    expect(screen.getByTestId("searching-ours")).toBeTruthy();

    await act(async () => {
      body.push(line({ type: "answer", answer: optionsAnswer([SKY, COMEDY]), quota: QUOTA }));
      body.end();
    });
    await screen.findByTestId("turn-done");
    expect(screen.getByText("Two good ones for tonight.")).toBeTruthy();
    expect(screen.getByText("My pick")).toBeTruthy();
    expect(screen.getByText("Sundowner Sky Deck")).toBeTruthy();
    expect(screen.getByText("Laugh Lab Live")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cheaper" })).toBeTruthy();
  });

  it("tapping a place opens its page; tapping an event opens the event", async () => {
    params.q = "something fun tonight";
    route.handler = replying([{ type: "run", runId: RUN, quota: QUOTA }, { type: "options", level: 1, options: [SKY, COMEDY] }, { type: "answer", answer: optionsAnswer([SKY, COMEDY]), quota: QUOTA }]);
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    fireEvent.click(screen.getByTestId(`option-${PLACE}`));
    expect(router.push).toHaveBeenLastCalledWith(`/place/${PLACE}`);
    fireEvent.click(screen.getByTestId(`option-${EVENT}`));
    expect(router.push).toHaveBeenLastCalledWith(`/event/${EVENT}`);
  });
});

describe("each state has its own screen", () => {
  it("nothing found: says so, offers the closest record, never calls it 'My pick'", async () => {
    params.q = "sushi in Karen";
    const answer: AskAnswer = { kind: "no_results", runId: RUN, levelReached: 1, cached: false, message: "Nothing on our list yet for sushi in Karen. Closest on our list: Tokyo Tides (Westlands).", closest: [CLOSE], notes: [], offerAlert: true, feedback: "Wrong or missing? Tell us", followUps: [] };
    route.handler = replying([{ type: "run", runId: RUN, quota: QUOTA }, { type: "answer", answer, quota: QUOTA }]);
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    expect(screen.getByTestId("state-nothing-found").textContent).toContain("Nothing on our list yet for sushi in Karen");
    expect(screen.getByTestId("closest-label")).toBeTruthy();
    expect(screen.getByTestId(`option-${PLACE2}`)).toBeTruthy();
    expect(screen.queryByText("My pick")).toBeNull();
    expect(screen.getByTestId("wrong-or-missing")).toBeTruthy();
    expect(screen.queryByTestId("state-error")).toBeNull();
  });

  it("nothing found with no close record: the message alone, no cards", async () => {
    params.q = "vegan sushi in Karen";
    const answer: AskAnswer = { kind: "no_results", runId: RUN, levelReached: 1, cached: false, message: "Nothing on our list yet for vegan sushi in Karen. Try another area or day.", closest: [], notes: [], offerAlert: true, feedback: "Wrong or missing? Tell us", followUps: [] };
    route.handler = replying([{ type: "run", runId: RUN, quota: QUOTA }, { type: "answer", answer, quota: QUOTA }]);
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    expect(screen.getByTestId("state-nothing-found").textContent).toContain("Try another area or day");
    expect(screen.queryAllByTestId(/^option-/)).toHaveLength(0);
    expect(screen.queryByTestId("closest-label")).toBeNull();
  });

  it("a food need left nothing: the places to check are under their own label, not the closest", async () => {
    params.q = "halal dinner in Westlands";
    const answer: AskAnswer = { kind: "no_results", runId: RUN, levelReached: 1, cached: false, message: "No place on our list for food in Westlands is confirmed halal yet.", closest: [], toCheck: [{ ...CLOSE, cautions: ["Halal not confirmed. Ask them first."] }], notes: [], offerAlert: true, feedback: "Wrong or missing? Tell us", followUps: [] };
    route.handler = replying([{ type: "run", runId: RUN, quota: QUOTA }, { type: "answer", answer, quota: QUOTA }]);
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    expect(screen.getByTestId("to-check-label").textContent).toContain("Places to check");
    expect(screen.getByTestId(`option-${PLACE2}`)).toBeTruthy();
    expect(screen.queryByTestId("closest-label")).toBeNull();
  });

  it("a saved food need left nothing: says so, and opens the food needs page", async () => {
    params.q = "dinner in Westlands";
    const answer: AskAnswer = { kind: "no_results", runId: RUN, levelReached: 1, cached: false, message: "I used your saved food need: Halal. Nothing on our list for food in Westlands is confirmed for it.", closest: [], notes: [], offerAlert: true, feedback: "Wrong or missing? Tell us", followUps: [], savedNeeds: ["Halal"] };
    route.handler = replying([{ type: "run", runId: RUN, quota: QUOTA }, { type: "answer", answer, quota: QUOTA }]);
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    expect(screen.getByTestId("state-nothing-found").textContent).toContain("I used your saved food need: Halal.");
    fireEvent.click(screen.getByTestId("change-food-needs"));
    expect(router.push).toHaveBeenCalledWith("/settings?page=food");
  });

  it("cap reached (the answer says so): the cap line, Browse buttons, and the bar says no Asks left", async () => {
    params.q = "brunch on Sunday";
    const answer: AskAnswer = { kind: "rate_limited", runId: RUN, levelReached: 0, cached: false, message: "You have reached today’s limit of finder requests. Come back tomorrow, or browse the feeds." };
    route.handler = replying([{ type: "run", runId: RUN, quota: { ...QUOTA, asksLeft: 0 } }, { type: "answer", answer, quota: { ...QUOTA, asksLeft: 0 } }]);
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    expect(screen.getByTestId("state-cap-reached").textContent).toContain("limit of finder requests");
    expect(screen.queryByTestId(/^option-/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Browse tonight" }));
    expect(router.push).toHaveBeenLastCalledWith("/tonight");
    expect(screen.getByTestId("ask-input").getAttribute("placeholder")).toBe("No Asks left today");
  });

  it("pb2b: the server's refusal opens the limit sheet, the line says no asks left, and sending is off", async () => {
    params.q = "brunch on Sunday";
    const answer: AskAnswer = { kind: "rate_limited", runId: RUN, levelReached: 0, cached: false, message: "You have reached today’s limit of finder requests." };
    // The app thought asks were left (the run said 5); the server refused anyway.
    route.handler = replying([{ type: "run", runId: RUN, quota: { ...QUOTA, asksLeft: 5 } }, { type: "answer", answer, quota: { ...QUOTA, asksLeft: 0 } }]);
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    expect(await screen.findByTestId("tilly-limit")).toBeTruthy();
    expect(screen.getByTestId("asks-left-line").textContent).toContain("No asks left today");
    fireEvent.click(screen.getByRole("button", { name: "Back to my plan" }));
    await waitFor(() => expect(screen.queryByTestId("tilly-limit")).toBeNull());
    // Typing still works; sending opens the sheet again and sends nothing.
    const asked = askCalls().length;
    fireEvent.change(screen.getByTestId("ask-input"), { target: { value: "one more please" } });
    expect(screen.queryByRole("button", { name: "Ask Tilly" })).toBeNull();
    fireEvent.keyDown(screen.getByTestId("ask-input"), { key: "Enter", code: "Enter", keyCode: 13 });
    expect(askCalls()).toHaveLength(asked);
  });

  it("cap reached (HTTP 429 from the burst limit): the same cap state, with the server's plain message", async () => {
    params.q = "brunch on Sunday";
    route.handler = (url) => (url.endsWith("/ask/quota") ? json(200, QUOTA) : json(429, { error: { code: "rate_limited", message: "Too many Asks. Try again in a minute." } }));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    expect(screen.getByTestId("state-cap-reached").textContent).toContain("Too many Asks. Try again in a minute.");
    expect(screen.queryByTestId("state-error")).toBeNull();
  });

  it("offline: the phone has no internet, so it says so and Try again is there", async () => {
    net.connected = false;
    params.q = "live music tonight";
    route.handler = () => {
      throw new TypeError("Network request failed");
    };
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-failed");
    expect(screen.getByTestId("state-offline").textContent).toContain("We can't reach Tilly right now. Check your connection");
    expect(screen.queryByTestId("state-error")).toBeNull();
    expect(screen.getByRole("button", { name: /Try again/ })).toBeTruthy();
  });

  it("offline: the phone says it is online but the request cannot connect: still the offline state", async () => {
    params.q = "live music tonight";
    route.handler = (url) => {
      if (url.endsWith("/ask/quota")) return json(200, QUOTA);
      throw new TypeError("Failed to fetch");
    };
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-failed");
    expect(screen.getByTestId("state-offline")).toBeTruthy();
  });

  it("error: the route sends an error line; the message is shown and Try again asks again", async () => {
    params.q = "live music tonight";
    route.handler = replying([{ type: "run", runId: RUN, quota: QUOTA }, { type: "error", message: "I can't answer right now. You can still search our places and events." }]);
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-failed");
    expect(screen.getByTestId("state-error").textContent).toContain("I can't answer right now. You can still search our places and events.");
    expect(screen.queryByTestId("state-offline")).toBeNull();
    // Search instead leaves for Explore.
    fireEvent.click(screen.getByTestId("search-instead"));
    expect(router.push).toHaveBeenLastCalledWith("/explore");
    // Try again: a second Ask goes out, and this time it works.
    route.handler = replying([{ type: "run", runId: RUN, quota: QUOTA }, { type: "answer", answer: optionsAnswer([SKY]), quota: QUOTA }]);
    fireEvent.click(screen.getByRole("button", { name: /Try again/ }));
    await screen.findByTestId("turn-done");
    expect(askCalls()).toHaveLength(2);
    expect(screen.getByText("Sundowner Sky Deck")).toBeTruthy();
  });

  it("error: a 500 shows our plain line, never the server's text", async () => {
    params.q = "live music tonight";
    route.handler = (url) => (url.endsWith("/ask/quota") ? json(200, QUOTA) : json(500, { error: { message: "TypeError: cannot read properties of undefined at stream.ts:188" } }));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-failed");
    expect(screen.getByTestId("state-error").textContent).toContain("That didn't work on our side. Try again in a moment.");
    expect(screen.queryByText(/stream\.ts/)).toBeNull();
  });

  it("error: a stream that ends with no answer says Tilly stopped", async () => {
    params.q = "live music tonight";
    route.handler = replying([{ type: "run", runId: RUN, quota: QUOTA }, { type: "searching", step: "ours" }]);
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-failed");
    expect(screen.getByText("Tilly stopped before answering. Try again in a moment.")).toBeTruthy();
  });
});

describe("no paid service is called", () => {
  it("every request goes to our own API, on the Ask routes only, and the made-up Tilly is not used", async () => {
    params.q = "rooftop in Westlands tonight";
    route.handler = replying([{ type: "run", runId: RUN, quota: QUOTA }, { type: "options", level: 1, options: [SKY] }, { type: "answer", answer: optionsAnswer([SKY]), quota: QUOTA }]);
    const plain = vi.spyOn(globalThis, "fetch").mockImplementation(async () => json(404, {}));
    const { wrap, api } = await setup();
    api.calls.length = 0;
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    // The mocked route is the only thing the screen reached, and it is our API (the key-free level 1 route).
    expect(route.seen.length).toBeGreaterThan(0);
    for (const c of route.seen) expect([`${API_URL}/ask`, `${API_URL}/ask/quota`]).toContain(c.url);
    // No other host: not through the streaming fetch, not through the plain one, not through the typed client.
    expect(plain).not.toHaveBeenCalled();
    expect(api.calls.filter((c) => !/^\/(me|auth)/.test(c.path))).toEqual([]);
    // Nothing is paid for on the phone: no key is sent, only the visitor's device id.
    for (const c of route.seen) for (const k of Object.keys(c.init.headers as Record<string, string>)) expect(["accept", "content-type", "x-device-id"]).toContain(k);
  });

  it("the Ask carries no model, search or vendor setting; only the words, the mode and the chat id", async () => {
    params.q = "rooftop in Westlands tonight";
    route.handler = replying([{ type: "run", runId: RUN, quota: QUOTA }, { type: "answer", answer: optionsAnswer([SKY]), quota: QUOTA }]);
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    expect(Object.keys(JSON.parse(askCalls()[0]!.init.body as string)).sort()).toEqual(["channel", "conversationId", "mode", "text"]);
  });
});

describe("the live client", () => {
  const ndjson = (events: AskStreamEvent[]) => ({ ok: true, status: 200, text: async () => events.map(line).join("") }) as unknown as Response;

  it("after a 401 it asks the session for a fresh token and sends the Ask once more", async () => {
    const seen: (string | undefined)[] = [];
    const fetchFn = vi.fn(async (_url: string, init?: RequestInit) => {
      const auth = (init!.headers as Record<string, string>).authorization;
      seen.push(auth);
      return auth === "Bearer old" ? json(401, { error: { message: "Sign in again." } }) : ndjson([{ type: "error", message: "stop" }]);
    });
    const refreshToken = vi.fn(async () => "new");
    const t = liveTilly({ baseUrl: "https://api.test", getToken: async () => "old", refreshToken, deviceId: "d", fetch: fetchFn as unknown as typeof fetch });
    const got: AskStreamEvent[] = [];
    await t.ask({ text: "jazz", mode: "text", conversationId: "c", channel: "app" }, (e) => got.push(e));
    expect(seen).toEqual(["Bearer old", "Bearer new"]);
    expect(refreshToken).toHaveBeenCalledWith("old");
    expect(got.map((e) => e.type)).toEqual(["error"]);
  });

  it("a second 401 is an error, not a loop", async () => {
    const fetchFn = vi.fn(async () => json(401, { error: { message: "Sign in again." } }));
    const t = liveTilly({ baseUrl: "https://api.test", getToken: async () => "old", refreshToken: async () => "new", deviceId: "d", fetch: fetchFn as unknown as typeof fetch });
    await expect(t.ask({ text: "jazz", mode: "text", conversationId: "c", channel: "app" }, () => undefined)).rejects.toMatchObject({ status: 401, message: "Sign in again." });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("a request that never connects is status 0; a stopped one stays an abort", async () => {
    const down = liveTilly({ baseUrl: "https://api.test", getToken: async () => null, deviceId: "d", fetch: (async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch });
    await expect(down.quota()).rejects.toMatchObject({ name: "AskHttpError", status: 0 });
    const ctrl = new AbortController();
    const stopped = liveTilly({ baseUrl: "https://api.test", getToken: async () => null, deviceId: "d", fetch: (async () => { ctrl.abort(); throw new DOMException("aborted", "AbortError"); }) as unknown as typeof fetch });
    await expect(stopped.ask({ text: "x", mode: "text", conversationId: "c", channel: "app" }, () => undefined, ctrl.signal)).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("failure reasons", () => {
  it("map to their own state", () => {
    expect(failureOf(new AskHttpError(429, "Too many Asks."), false)).toEqual({ reason: "limited", message: "Too many Asks." });
    expect(failureOf(new AskHttpError(429, "HTTP 429"), false).message).toContain("limit of finder requests");
    expect(failureOf(new AskHttpError(0, "x"), false).reason).toBe("offline");
    expect(failureOf(new AskHttpError(503, "boom"), false)).toMatchObject({ reason: "error", message: "That didn't work on our side. Try again in a moment." });
    expect(failureOf(new AskHttpError(401, "Sign in to ask by voice."), false)).toEqual({ reason: "error", message: "Sign in to ask by voice." });
    expect(failureOf(new Error("boom"), true).reason).toBe("offline");
    expect(failureOf(new TypeError("network lost"), false).reason).toBe("offline");
    expect(failureOf("weird", false).reason).toBe("error");
  });

  it("the reducer keeps the reason, and a limit ends the turn as the cap answer", () => {
    let t = threadReducer(EMPTY_THREAD, { type: "start", id: "t1", text: "a", mode: "text" });
    t = threadReducer(t, { type: "fail", id: "t1", message: "m", reason: "offline" });
    expect(t.turns[0]).toMatchObject({ status: "failed", failure: "offline" });
    let u = threadReducer(EMPTY_THREAD, { type: "start", id: "t2", text: "a", mode: "text" });
    u = threadReducer(u, { type: "limited", id: "t2", message: "Slow down." });
    expect(u.turns[0]).toMatchObject({ status: "done", answer: { kind: "rate_limited", message: "Slow down." } });
  });
});

describe("C-AI: Tilly asks before the first question leaves the phone", () => {
  it("holds the question, names the AI services, and sends nothing after Not now", async () => {
    params.q = "rooftop in Westlands tonight";
    route.handler = replying([{ type: "understood", summary: ["Tonight"] }]);
    const { wrap, kv } = await setup({ ai: false });
    render(wrap(<AskScreen />));
    const card = await screen.findByTestId("ask-ai_assistant");
    expect(card.textContent).toContain("Groq, Cerebras or Google Gemini");
    expect(askCalls()).toHaveLength(0);
    await act(async () => fireEvent.click(screen.getByTestId("ask-ai_assistant-no")));
    expect(await screen.findByText("You can still explore places and plan with friends without Tilly.")).toBeTruthy();
    expect(screen.queryByTestId("ask-ai_assistant")).toBeNull();
    expect(askCalls()).toHaveLength(0);
    expect(await kv.get("tonightly.ask.ai.device")).toBe("no");
  });

  it("sends the held question once the person allows it, and remembers the yes", async () => {
    params.q = "rooftop in Westlands tonight";
    route.handler = replying([{ type: "understood", summary: ["Tonight"] }]);
    const { wrap, kv } = await setup({ ai: false });
    render(wrap(<AskScreen />));
    const yes = await screen.findByTestId("ask-ai_assistant-yes");
    await act(async () => fireEvent.click(yes));
    await waitFor(() => expect(askCalls()).toHaveLength(1));
    expect(JSON.parse(askCalls()[0]!.init.body as string)).toMatchObject({ text: "rooftop in Westlands tonight" });
    expect(await kv.get("tonightly.ask.ai.device")).toBe("yes:c-ai-1");
    expect(screen.queryByTestId("ask-ai_assistant")).toBeNull();
  });
});
