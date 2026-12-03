/**
 * C-AI: the ask before the first request to Tilly (Apple 5.1.2(i)). On the live route with the route
 * mocked, signed in on the fake API:
 * - before a first request the card shows and nothing is sent (the Ask route is a spy);
 * - Yes and No are equal buttons; the words are the document's;
 * - a Yes is recorded with its version and the Ask goes on; the card is not shown again;
 * - a No is recorded and the Ask still gets an answer (no error screen);
 * - closing the card sends nothing; a save that fails sends nothing and can be retried;
 * - an account that withdrew is not asked again (Settings' one-tap withdrawal: aiConsentSettings.test.tsx).
 * Made-up places only.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { C_AI, ASKS, SETTINGS_LINES } from "@/src/features/settings/consents";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import type { AskAnswer, AskOption, AskQuota, AskStreamEvent } from "../model/contract";

delete process.env.EXPO_PUBLIC_TILLY; // the app's own setting: live

const params: Record<string, string | undefined> = {};
vi.mock("expo-router", async () => {
  const s = await import("@/src/shell/__tests__/setup");
  return { router: s.router, useRouter: () => s.router, useLocalSearchParams: () => params, usePathname: () => "/ask", Redirect: () => null };
});
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("../voice/recorder", () => ({
  useRecorder: () => ({ available: false, requestPermission: async () => false, start: async () => undefined, stop: async () => null, cancel: async () => undefined, discard: () => undefined }),
}));

/** The streaming fetch the app uses on phones, as the test's mocked Ask route. Every call is kept: this is the spy. */
const route: { handler: (url: string) => Response; seen: { url: string; init: RequestInit }[] } = { handler: () => json(404, {}), seen: [] };
vi.mock("expo/fetch", () => ({
  fetch: async (url: string, init: RequestInit) => {
    route.seen.push({ url, init });
    return route.handler(url);
  },
}));

const { AskScreen } = await import("../AskScreen");

const enc = new TextEncoder();
const QUOTA: AskQuota = { asksLeft: 19, asksPerDay: 20, liveLeft: 5, livePerDay: 5 };
const RUN = "0c9b1d8e-3f6a-4d2b-9a57-1e2f3a4b5c6d";
const PLACE = "a1111111-1111-4111-8111-111111111111";
/** The line the server adds to an answer given with AI off (apps/api ask/consent.ts, AI_OFF_NOTE). */
const AI_OFF_NOTE = "AI is off for your Asks, so this answer comes from our own listings only. You can turn it on in Settings > Privacy > Permissions.";

const SKY: AskOption = {
  refId: PLACE, title: "Sundowner Sky Deck", origin: "database", kind: "place", category: "drinks", subtitle: "Rooftop bar", area: "Westlands", why: "Rooftop in Westlands.", trust: "verified", confidence: 0.9,
  freshness: { checkedAt: "2026-12-01T08:00:00.000Z", label: "checked 6h ago" }, sources: [], cautions: [], actions: [{ kind: "plan_this" }, { kind: "save" }], level: 1,
};
const answer = (notes: string[]): AskAnswer => ({ kind: "options", runId: RUN, levelReached: 1, cached: false, intro: "One good one for tonight.", options: [SKY], notes, feedback: "Wrong or missing? Tell us", followUps: [] });

function json(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}
const line = (e: AskStreamEvent) => JSON.stringify(e) + "\n";
/** An Ask route that answers with these notes. */
function replying(notes: string[] = []) {
  route.handler = (url) => {
    if (url.endsWith("/ask/quota")) return json(200, QUOTA);
    const bytes = enc.encode([{ type: "run", runId: RUN, quota: QUOTA } as AskStreamEvent, { type: "answer", answer: answer(notes), quota: QUOTA } as AskStreamEvent].map(line).join(""));
    let sent = false;
    return { ok: true, status: 200, body: { getReader: () => ({ read: async () => (sent ? { done: true, value: undefined } : ((sent = true), { done: false, value: bytes })), cancel: async () => undefined }) } } as unknown as Response;
  };
}
const askCalls = () => route.seen.filter((c) => /\/ask$/.test(c.url));

/** Signed in on the fake API; `seed` writes an earlier answer first, as another session or Settings would. */
async function setup(o: { seed?: ("yes" | "no")[] } = {}) {
  const api = fakeApi({ newAccount: false });
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.phone);
  await session.verifyPhone(api.phone, "123456");
  const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  for (const s of o.seed ?? []) await deps.api.call("recordConsent", { body: { type: "ai_chat", granted: s === "yes", wordingVersion: "c-ai-1", surface: "ios.ask" } });
  api.calls.length = 0;
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme="light" fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { api, wrap };
}
const consentWrites = (api: ReturnType<typeof fakeApi>) => api.callsTo("/me/consents").map((c) => c.body);

beforeEach(() => {
  for (const k of Object.keys(params)) delete params[k];
  route.seen = [];
  route.handler = () => json(404, {});
  vi.clearAllMocks();
});

describe("the words are the document's", () => {
  const doc = readFileSync(resolve(process.cwd(), "../..", "docs/legal/07-consent-wording.md"), "utf8").replace(/\*\*/g, "").replace(/Tonightly/g, "Plansy");
  const start = doc.indexOf("## C-AI v1");
  const section = doc.slice(start, doc.indexOf("\n## ", start + 5));

  it("C-AI: title, body, buttons, if-no line, settings line, version", () => {
    expect(start).toBeGreaterThan(0);
    expect(section).toContain(`Title: ${C_AI.title}`);
    expect(section).toContain(`Body: ${C_AI.body}`);
    expect(section).toContain(`[${C_AI.yes}] [${C_AI.no}]`);
    expect(section).toContain(`If No: ${C_AI.ifNo}`);
    const l = SETTINGS_LINES.find((x) => x.type === "ai_chat")!;
    expect(section).toContain(`Settings line: ${l.label}: your Asks go to an AI provider so Tilly can answer. [On/Off]. ${l.offNote}`);
    expect(C_AI.version).toBe("c-ai-1");
    // Settings shows it with its own card (analytics has no ai_chat value yet), so it is not in ASKS.
    expect(Object.values(ASKS).some((w) => w.type === ("ai_chat" as string))).toBe(false);
  });
  it("says the words go to an AI provider, and does not name one", () => {
    expect(C_AI.body).toMatch(/sends the words of your Ask, typed or spoken, to an AI provider/);
    expect(JSON.stringify(C_AI)).not.toMatch(/anthropic|openai|gemini|claude|gpt|google|mistral|llama/i);
    expect(section).toContain("[PROVIDER NAME:");
    expect(JSON.stringify(C_AI)).not.toMatch(/Tonightly|\[/);
  });
});

describe("before the first request", () => {
  it("shows the card with equal Yes and No, and sends nothing while it waits", async () => {
    params.q = "rooftop in Westlands tonight";
    replying();
    const { wrap, api } = await setup();
    render(wrap(<AskScreen />));
    const yes = await screen.findByTestId("ask-ai_chat-yes");
    const no = screen.getByTestId("ask-ai_chat-no");
    expect(screen.getByTestId("ask-ai_chat").textContent).toContain("AI provider");
    expect(yes.textContent).toBe(C_AI.yes);
    expect(no.textContent).toBe(C_AI.no);
    // Same size, same weight: the two buttons carry the same look.
    expect(yes.getAttribute("class")).toBe(no.getAttribute("class"));
    expect(yes.getAttribute("aria-disabled")).toBe(no.getAttribute("aria-disabled"));
    await new Promise((r) => setTimeout(r, 60));
    expect(askCalls()).toHaveLength(0);
    expect(consentWrites(api)).toEqual([]);
  });

  it("Yes is recorded with its version, the Ask goes on, and the card is not shown again", async () => {
    params.q = "rooftop in Westlands tonight";
    replying();
    const { wrap, api } = await setup();
    const first = render(wrap(<AskScreen />));
    fireEvent.click(await screen.findByTestId("ask-ai_chat-yes"));
    await waitFor(() => expect(consentWrites(api)).toEqual([{ type: "ai_chat", granted: true, wordingVersion: "c-ai-1", surface: "web.ask" }]));
    await waitFor(() => expect(askCalls()).toHaveLength(1));
    expect(JSON.parse(askCalls()[0]!.init.body as string)).toMatchObject({ text: "rooftop in Westlands tonight", mode: "text" });
    await screen.findByTestId("turn-done");
    expect(screen.queryByTestId("ask-ai_chat")).toBeNull();
    expect(screen.queryByText(AI_OFF_NOTE)).toBeNull();

    // Next visit: the account's own answer is read from the server; no card, the request goes straight out.
    first.unmount();
    render(wrap(<AskScreen />));
    await waitFor(() => expect(askCalls()).toHaveLength(2));
    await screen.findByTestId("turn-done");
    expect(screen.queryByTestId("ask-ai_chat")).toBeNull();
    expect(consentWrites(api)).toHaveLength(1);
  });

  it("No is recorded and the person still gets an answer: no error screen", async () => {
    params.q = "rooftop in Westlands tonight";
    replying([AI_OFF_NOTE]);
    const { wrap, api } = await setup();
    render(wrap(<AskScreen />));
    fireEvent.click(await screen.findByTestId("ask-ai_chat-no"));
    await waitFor(() => expect(consentWrites(api)).toEqual([{ type: "ai_chat", granted: false, wordingVersion: "c-ai-1", surface: "web.ask" }]));
    await screen.findByTestId("turn-done");
    // A clear answer from our listings, with the line that says AI is off. No offline, slow or error state.
    expect(screen.getByText("Sundowner Sky Deck")).toBeTruthy();
    expect(screen.getByText(AI_OFF_NOTE)).toBeTruthy();
    expect(screen.queryByTestId("state-error")).toBeNull();
    expect(screen.queryByTestId("state-offline")).toBeNull();
    expect(screen.queryByTestId("state-slow")).toBeNull();
    expect(screen.queryByTestId("ask-ai_chat")).toBeNull();
  });

  it("closing the card without answering sends nothing and records nothing", async () => {
    params.q = "rooftop in Westlands tonight";
    replying();
    const { wrap, api } = await setup();
    render(wrap(<AskScreen />));
    await screen.findByTestId("ask-ai_chat");
    fireEvent.click(screen.getAllByLabelText("Close")[0]!);
    await waitFor(() => expect(screen.queryByTestId("ask-ai_chat")).toBeNull());
    await new Promise((r) => setTimeout(r, 60));
    expect(askCalls()).toHaveLength(0);
    expect(consentWrites(api)).toEqual([]);
  });

  it("an answer that could not be saved sends nothing, says so, and can be given again", async () => {
    params.q = "rooftop in Westlands tonight";
    replying();
    const { wrap, api } = await setup();
    render(wrap(<AskScreen />));
    const yes = await screen.findByTestId("ask-ai_chat-yes");
    api.failNext(500, "internal", "Something went wrong on our side.");
    fireEvent.click(yes);
    expect(await screen.findByText(/couldn't save your answer/)).toBeTruthy();
    expect(askCalls()).toHaveLength(0);
    fireEvent.click(screen.getByTestId("ask-ai_chat-yes"));
    await waitFor(() => expect(askCalls()).toHaveLength(1));
  });
});

describe("withdrawn", () => {
  it("an account that withdrew is not asked again; the screen says AI is off", async () => {
    replying([AI_OFF_NOTE]);
    const { wrap } = await setup({ seed: ["yes", "no"] });
    render(wrap(<AskScreen />));
    expect(await screen.findByTestId("ai-off-line")).toBeTruthy();
    expect(screen.queryByTestId("ask-ai_chat")).toBeNull();
    expect(askCalls()).toHaveLength(0);
  });
});
