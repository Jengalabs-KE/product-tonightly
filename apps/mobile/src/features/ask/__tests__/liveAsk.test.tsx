/**
 * The Ask screen on the real route (apps/api `POST /ask`), with the route mocked: a fake `expo/fetch`
 * that answers with newline-delimited JSON we control, event by event. Made-up venues only.
 * Covers: streamed cards, thinking, nothing found, cap reached, offline, error, tapping a card and
 * the voice button (which must never reach a paid service).
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { router } from "@/src/shell/__tests__/setup";
import type { AskOption, AskQuota, AskStreamEvent } from "../model/contract";

// Not set to "fixture": the screen must pick the real route by itself.
delete process.env.EXPO_PUBLIC_TILLY;

const params: Record<string, string | undefined> = {};
vi.mock("expo-router", async () => {
  const s = await import("@/src/shell/__tests__/setup");
  return { router: s.router, useRouter: () => s.router, useLocalSearchParams: () => params, usePathname: () => "/ask", Redirect: () => null };
});

/** What the fake route does with each call; set per test. */
type Handler = (url: string, init: RequestInit) => Promise<Response> | Response;
let handler: Handler = () => new Response("not set", { status: 500 });
const routeCalls: { url: string; method: string; headers: Record<string, string>; body?: string }[] = [];
vi.mock("expo/fetch", () => ({
  fetch: async (url: string, init: RequestInit = {}) => {
    routeCalls.push({ url, method: init.method ?? "GET", headers: (init.headers ?? {}) as Record<string, string>, body: init.body as string | undefined });
    return handler(url, init);
  },
}));

const { AskScreen } = await import("../AskScreen");

const QUOTA: AskQuota = { asksLeft: 19, asksPerDay: 20, liveLeft: 0, livePerDay: 0 };
const RUN = "0a1b2c3d-0000-4000-8000-000000000001";
const PLACE = "11111111-aaaa-4aaa-8aaa-000000000001";
const PLACE2 = "11111111-aaaa-4aaa-8aaa-000000000002";
const EVENT = "22222222-bbbb-4bbb-8bbb-000000000001";

function card(refId: string, title: string, kind: "place" | "event" = "place"): AskOption {
  return {
    refId, origin: "database", kind, title, category: kind === "event" ? "events" : "drinks", subtitle: kind === "event" ? "Live music" : "Rooftop bar", area: "Westlands",
    why: `${title} fits: Westlands, about KSh 1,500 a head.`, trust: "verified", confidence: 0.9,
    freshness: { checkedAt: "2026-12-01T10:00:00.000Z", label: "checked 1 day ago" }, sources: [], cautions: [],
    actions: [{ kind: "plan_this" }, { kind: "save" }], level: 1,
  };
}

const ev = {
  run: (): AskStreamEvent => ({ type: "run", runId: RUN, quota: QUOTA }),
  understood: (): AskStreamEvent => ({ type: "understood", summary: ["Tonight", "Westlands"] }),
  searching: (step: "ours" | "web"): AskStreamEvent => ({ type: "searching", step }),
  options: (...o: AskOption[]): AskStreamEvent => ({ type: "options", level: 1, options: o }),
  answerOptions: (...o: AskOption[]): AskStreamEvent => ({
    type: "answer", quota: QUOTA,
    answer: { kind: "options", runId: RUN, levelReached: 1, cached: false, intro: "Here are two rooftops in Westlands.", options: o, notes: [], feedback: "Wrong or missing? Tell us", followUps: ["Cheaper"] },
  }),
};

/** A response whose lines the test sends one at a time. */
function liveStream() {
  const enc = new TextEncoder();
  let ctrl!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (ctrl = c) });
  return {
    response: new Response(body, { status: 200, headers: { "content-type": "application/x-ndjson" } }),
    send: (e: AskStreamEvent) => ctrl.enqueue(enc.encode(JSON.stringify(e) + "\n")),
    end: () => ctrl.close(),
  };
}
const ndjson = (...e: AskStreamEvent[]) => new Response(e.map((x) => JSON.stringify(x)).join("\n") + "\n", { status: 200, headers: { "content-type": "application/x-ndjson" } });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Answers the quota read and hands every other call to `ask`. */
function route(ask: Handler): Handler {
  return (url, init) => (url.endsWith("/ask/quota") ? json(200, QUOTA) : ask(url, init));
}
const askCalls = () => routeCalls.filter((c) => c.method === "POST" && c.url.endsWith("/ask"));

async function setup() {
  const api = fakeApi();
  const kv = memoryKv();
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
  return { api, analytics, transport, wrap };
}

beforeEach(() => {
  for (const k of Object.keys(params)) delete params[k];
  routeCalls.length = 0;
  vi.clearAllMocks();
});

describe("a text Ask goes to the real route and cards stream in as they come", () => {
  it("sends the Ask to POST /ask, shows Thinking, then each card the moment it arrives", async () => {
    params.q = "rooftop in Westlands tonight";
    const s = liveStream();
    handler = route(() => s.response);
    const { wrap, analytics, transport } = await setup();
    render(wrap(<AskScreen />));

    // The Ask is sent and nothing is back yet: Tilly is thinking.
    expect(await screen.findByTestId("state-thinking")).toBeTruthy();
    await waitFor(() => expect(askCalls()).toHaveLength(1));
    const call = askCalls()[0]!;
    expect(call.url).toMatch(/\/ask$/);
    expect(call.headers["x-device-id"]).toBe("device-abc-123");
    expect(call.headers.accept).toBe("application/x-ndjson");
    expect(JSON.parse(call.body!)).toEqual({ text: "rooftop in Westlands tonight", mode: "text", conversationId: expect.any(String), channel: "app" });

    act(() => { s.send(ev.run()); s.send(ev.understood()); s.send(ev.searching("ours")); });
    expect(await screen.findByTestId("searching-ours")).toBeTruthy();
    expect(screen.queryByTestId("state-thinking")).toBeNull();
    expect(screen.queryAllByTestId(/^option-/)).toHaveLength(0);

    // The first cards are on screen while the turn is still running.
    act(() => s.send(ev.options(card(PLACE, "Skyline Terrace"), card(PLACE2, "Moonrise Bar"))));
    expect(await screen.findByTestId(`option-${PLACE}`)).toBeTruthy();
    expect(screen.getByTestId(`option-${PLACE2}`)).toBeTruthy();
    expect(screen.getByTestId("turn-streaming")).toBeTruthy();

    // The answer ends the turn with the same cards, its intro and the "wrong or missing" link.
    act(() => { s.send(ev.answerOptions(card(PLACE, "Skyline Terrace"), card(PLACE2, "Moonrise Bar"))); s.end(); });
    expect(await screen.findByText("Here are two rooftops in Westlands.")).toBeTruthy();
    expect(screen.getByTestId("turn-done")).toBeTruthy();
    expect(screen.getAllByTestId(/^option-/)).toHaveLength(2);
    expect(screen.getByTestId("wrong-or-missing")).toBeTruthy();

    // Tracked without the words.
    await analytics.flush();
    expect(transport.sent.find((e) => e.name === "ask_results_shown")!.properties).toMatchObject({ count: 2, level: 1 });
    expect(JSON.stringify(transport.sent)).not.toContain("rooftop");
  });

  it("reads the real route's answer as it is built (requestId, no follow-up list), not dropped", async () => {
    params.q = "live music tonight";
    handler = route(() => ndjson(ev.run(), {
      type: "answer", quota: QUOTA,
      answer: { kind: "options", requestId: RUN, levelReached: 1, cached: false, intro: "Live music tonight.", options: [card(EVENT, "Jazz at the Garden", "event")], notes: [], feedback: "Wrong or missing? Tell us" } as never,
    }));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    expect(await screen.findByText("Live music tonight.")).toBeTruthy();
    expect(screen.getByTestId(`option-${EVENT}`)).toBeTruthy();
  });

  it("a follow-up chip is sent to the route with the same conversation and the run it refines", async () => {
    params.q = "rooftop tonight";
    handler = route(() => ndjson(ev.run(), ev.answerOptions(card(PLACE, "Skyline Terrace"))));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    fireEvent.click(screen.getByText("Cheaper"));
    await waitFor(() => expect(askCalls()).toHaveLength(2));
    const [first, second] = askCalls().map((c) => JSON.parse(c.body!));
    expect(second).toMatchObject({ text: "Cheaper", mode: "text", followUpOf: RUN, conversationId: first.conversationId });
  });
});

describe("tapping a card opens its page", () => {
  it("a place opens /place/<id> and an event opens /event/<id>", async () => {
    params.q = "tonight in Westlands";
    handler = route(() => ndjson(ev.run(), ev.answerOptions(card(PLACE, "Skyline Terrace"), card(EVENT, "Jazz at the Garden", "event"))));
    const { wrap, analytics, transport } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    fireEvent.click(screen.getByTestId(`option-${PLACE}`));
    expect(router.push).toHaveBeenLastCalledWith(`/place/${PLACE}`);
    fireEvent.click(screen.getByTestId(`option-${EVENT}`));
    expect(router.push).toHaveBeenLastCalledWith(`/event/${EVENT}`);
    await analytics.flush();
    expect(transport.sent.filter((e) => e.name === "ask_result_tapped").map((e) => e.properties)).toEqual([
      expect.objectContaining({ run_id: RUN, position: 1 }),
      expect.objectContaining({ run_id: RUN, position: 2 }),
    ]);
  });
});

describe("nothing found", () => {
  it("says so plainly and shows the closest real places, as their own state", async () => {
    params.q = "sushi in Karen";
    handler = route(() => ndjson(ev.run(), {
      type: "answer", quota: QUOTA,
      answer: { kind: "no_results", runId: RUN, levelReached: 1, cached: false, message: "Nothing on our list yet for sushi in Karen. Closest on our list: Moonrise Bar (Westlands).", closest: [card(PLACE2, "Moonrise Bar")], notes: [], offerAlert: true, feedback: "Wrong or missing? Tell us", followUps: [] },
    }));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    const nothing = await screen.findByTestId("state-nothing");
    expect(nothing.textContent).toContain("Nothing on our list yet for sushi in Karen");
    expect(screen.getByTestId(`option-${PLACE2}`)).toBeTruthy();
    expect(screen.queryByTestId("state-error")).toBeNull();
    expect(screen.queryByTestId("state-capped")).toBeNull();
  });

  it("with no closest place, just the line", async () => {
    params.q = "vegan sushi in Karen";
    handler = route(() => ndjson(ev.run(), {
      type: "answer", quota: QUOTA,
      answer: { kind: "no_results", runId: RUN, levelReached: 1, cached: false, message: "Nothing on our list yet for vegan sushi in Karen. Try another area or day.", closest: [], notes: [], offerAlert: true, feedback: "Wrong or missing? Tell us", followUps: [] },
    }));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    expect((await screen.findByTestId("state-nothing")).textContent).toContain("Try another area or day");
    expect(screen.queryAllByTestId(/^option-/)).toHaveLength(0);
  });
});

describe("cap reached", () => {
  it("the daily cap (a rate_limited answer) shows its line with Browse and Explore", async () => {
    params.q = "brunch sunday";
    handler = route(() => ndjson(ev.run(), {
      type: "answer", quota: { ...QUOTA, asksLeft: 0 },
      answer: { kind: "rate_limited", runId: RUN, levelReached: 0, cached: false, message: "You have reached today’s limit of finder requests. Come back tomorrow, or browse the feeds." },
    }));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    expect((await screen.findByTestId("state-capped")).textContent).toContain("today’s limit of finder requests");
    fireEvent.click(screen.getByText("Browse tonight"));
    expect(router.push).toHaveBeenLastCalledWith("/tonight");
    fireEvent.click(screen.getByText("Explore"));
    expect(router.push).toHaveBeenLastCalledWith("/explore");
    await waitFor(() => expect((screen.getByTestId("ask-input") as HTMLInputElement).placeholder).toBe("No Asks left today"));
  });

  it("the server's 'too many' (HTTP 429) is the same cap state, with how long to wait", async () => {
    params.q = "brunch sunday";
    handler = route(() => json(429, { error: { code: "rate_limited", message: "Slow down.", retryAfterSeconds: 20 } }));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    expect((await screen.findByTestId("state-capped")).textContent).toContain("Too many tries. Try again in 20 seconds.");
    expect(screen.queryByTestId("state-error")).toBeNull();
    expect(screen.getByText("Browse tonight")).toBeTruthy();
  });
});

describe("offline", () => {
  it("a connection that fails is its own state, and Try again asks again", async () => {
    params.q = "comedy tomorrow";
    let down = true;
    handler = route(() => {
      if (down) throw new TypeError("Network request failed");
      return ndjson(ev.run(), ev.answerOptions(card(PLACE, "Skyline Terrace")));
    });
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    const off = await screen.findByTestId("state-offline");
    expect(off.textContent).toContain("We can't reach Tilly right now. Check your connection and try again.");
    expect(screen.queryByTestId("state-error")).toBeNull();
    expect(screen.queryByTestId("state-capped")).toBeNull();
    expect(screen.getByTestId("search-instead")).toBeTruthy();

    down = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId(`option-${PLACE}`)).toBeTruthy();
    expect(screen.queryByTestId("state-offline")).toBeNull();
  });

  it("a connection that drops part-way keeps the cards already shown and says it could not finish", async () => {
    params.q = "comedy tomorrow";
    const enc = new TextEncoder();
    let n = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        n++;
        if (n === 1) c.enqueue(enc.encode(JSON.stringify(ev.run()) + "\n" + JSON.stringify(ev.options(card(PLACE, "Skyline Terrace"))) + "\n"));
        else c.error(new TypeError("network connection was lost"));
      },
    });
    handler = route(() => new Response(body, { status: 200 }));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    expect(await screen.findByTestId("state-offline")).toBeTruthy();
    // The card that arrived before the drop is still there, and still opens.
    fireEvent.click(screen.getByTestId(`option-${PLACE}`));
    expect(router.push).toHaveBeenLastCalledWith(`/place/${PLACE}`);
  });
});

describe("error", () => {
  it("a stream `error` event shows the server's plain words", async () => {
    params.q = "rooftop tonight";
    handler = route(() => ndjson(ev.run(), { type: "error", message: "I can't answer right now. You can still search our places and events." }));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    const err = await screen.findByTestId("state-error");
    expect(err.textContent).toContain("I can't answer right now. You can still search our places and events.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    fireEvent.click(screen.getByTestId("search-instead"));
    expect(router.push).toHaveBeenLastCalledWith("/explore");
  });

  it("a 500 from the API is the error state, never a stack trace or status code", async () => {
    params.q = "rooftop tonight";
    handler = route(() => json(500, { error: { code: "internal", message: "ECONNREFUSED 10.0.0.5:5432 select * from places" } }));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    const err = await screen.findByTestId("state-error");
    expect(err.textContent).toContain("That didn't work on our side. Try again in a moment.");
    expect(err.textContent).not.toMatch(/ECONNREFUSED|select|500/);
  });

  it("an HTML page from a proxy (not JSON) is the error state too", async () => {
    params.q = "rooftop tonight";
    handler = route(() => new Response("<html>Bad gateway</html>", { status: 502 }));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    expect((await screen.findByTestId("state-error")).textContent).toContain("That didn't work on our side");
  });

  it("a stream that ends with no answer says Tilly stopped, and keeps the cards it sent", async () => {
    params.q = "rooftop tonight";
    handler = route(() => ndjson(ev.run(), ev.options(card(PLACE, "Skyline Terrace"))));
    const { wrap } = await setup();
    render(wrap(<AskScreen />));
    const err = await screen.findByTestId("state-error");
    expect(err.textContent).toContain("Tilly stopped before answering");
    expect(screen.getByTestId(`option-${PLACE}`)).toBeTruthy();
  });
});

describe("the voice button never reaches a paid service", () => {
  it("opening it and typing instead makes no voice, upload or speech call at all", async () => {
    const { wrap } = await setup();
    handler = route(() => ndjson(ev.run(), ev.answerOptions(card(PLACE, "Skyline Terrace"))));
    render(wrap(<AskScreen />));
    await screen.findByTestId("ask-empty");
    fireEvent.click(screen.getByRole("button", { name: "Ask by voice" }));
    expect((await screen.findByTestId("voice-soon")).textContent).toContain("Voice is coming soon");
    fireEvent.click(screen.getByTestId("voice-type-instead"));
    fireEvent.change(screen.getByTestId("ask-input"), { target: { value: "rooftop tonight" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask Tilly" }));
    await screen.findByTestId("turn-done");
    // The only calls: the quota read, and the typed Ask. Never /ask/voice-uploads, never a PUT, never an audio type.
    expect(routeCalls.map((c) => `${c.method} ${c.url.replace(/^.*\/ask/, "/ask")}`)).toEqual(["GET /ask/quota", "POST /ask"]);
    expect(routeCalls.some((c) => /voice|audio|speech|transcri/i.test(c.url) || /"voice|audio\//i.test(c.body ?? ""))).toBe(false);
    expect(JSON.parse(askCalls()[0]!.body!).mode).toBe("text");
  });
});
