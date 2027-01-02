/**
 * "Pitch a spot" and "Ask Tilly" on the guest page: what the page shows in each state, this site's
 * routes (against the local mock) and the calls to the API (a stubbed `fetch`). Made-up names only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (h.jar.has(n) ? { name: n, value: h.jar.get(n)! } : undefined),
    set: (n: string, v: string) => { h.jar.set(n, v); },
    delete: (n: string) => { h.jar.delete(n); },
  }),
  headers: async () => new Headers(),
}));

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GuestApp } from "../_components/guest/GuestApp";
import { ASK_START, AskPanel, SUGGEST_START, SuggestPanel, suggestLine, type AskView, type SuggestView } from "../_components/guest/Extras";
import { GET, POST } from "../guest-api/[code]/[action]/route";
import { apiBackend } from "../_lib/guest/backend";
import { isGuestCard, type GuestCard } from "../_lib/guest/contract";
import { mockBackend, MOCK_ASKS_A_DAY, resetMock, setMockStatus } from "../_lib/guest/mock";

const card = (over: Partial<GuestCard> = {}): GuestCard => ({
  planId: "plan-1", status: "voting", mode: "open", shape: "pick_place", title: "Dinner", area: "Westlands",
  date: "2026-12-04", window: { start: "2026-12-04T17:00:00.000Z", end: "2026-12-04T20:00:00.000Z" }, cutoff: null,
  organiser: "Nia", inCount: 2,
  options: [{ pitchId: "p-1", name: "Test Kitchen One", meta: "Grill", photoUrl: null, counts: null, mine: null, picked: false }],
  winner: null, you: null, names: null, plusGuests: 0, suggest: "open", ...over,
});

const text = (el: React.ReactElement) => renderToStaticMarkup(el).replace(/&#x27;/g, "'");
const app = (c: GuestCard) => text(React.createElement(GuestApp, { code: "FRIDINNER", initial: c }));
const noop = () => undefined;
const suggestPanel = (c: GuestCard, view: Partial<SuggestView> = {}) =>
  text(React.createElement(SuggestPanel, { card: c, view: { ...SUGGEST_START, ...view }, busy: false, onOpen: noop, onQuery: noop, onFind: noop, onPick: noop }));
const askPanel = (c: GuestCard, view: Partial<AskView> = {}) =>
  text(React.createElement(AskPanel, { card: c, view: { ...ASK_START, ...view }, busy: false, onQuestion: noop, onAsk: noop, onPick: noop }));

const joined = { you: { firstName: "Brian", state: "in" as const } };

describe("the guest page shows both actions", () => {
  it("a visitor who has not joined is asked to say they're in first: nothing joins them quietly", () => {
    const html = app(card());
    expect(html).toContain("Pitch a spot and ask Tilly");
    expect(html).toContain("Say you're in to add a place or ask Tilly.");
    expect(html).not.toContain('aria-label="Your question for Tilly"');
    expect(app(card({ suggest: "organiser" }))).toContain("Nia picks the places on this plan. Say you're in to ask Tilly.");
  });
  it.each(["open", "simple"] as const)("on a %s vote", (mode) => {
    const html = app(card({ mode, ...joined }));
    expect(html).toContain("Pitch a spot");
    expect(html).toContain("Suggest a place");
    expect(html).toContain("Ask Tilly");
    expect(html).toContain("around Westlands");
  });
  it("on a decided plan: Tilly still answers, and suggestions are closed in plain words", () => {
    const html = app(card({ ...joined, status: "locked", suggest: "closed", winner: { pitchId: "p-1", name: "Test Kitchen One", meta: null, photoUrl: null, why: null } }));
    expect(html).toContain("Ask Tilly");
    expect(html).toContain("The plan is decided, so suggestions are closed.");
    expect(html).not.toContain("Suggest a place");
  });
  it("not once the plan has happened, and not with an API that has neither", () => {
    expect(app(card({ ...joined, status: "happened", suggest: "closed" }))).not.toContain("Ask Tilly");
    const old = app(card({ ...joined, suggest: undefined }));
    expect(old).not.toContain("Ask Tilly");
    expect(old).not.toContain("Pitch a spot");
  });
});

describe("Pitch a spot: each state", () => {
  it.each([
    ["used", "Your place is on the list. It's one each."],
    ["out", "Say you're in to suggest a place."],
    ["full", "The list is full. Tell Nia your idea."],
    ["organiser", "Nia picks the places on this plan."],
    ["closed", "Suggestions are closed."],
  ] as const)("%s", (suggest, line) => {
    const html = suggestPanel(card({ suggest }), { open: true });
    expect(html).toContain(line);
    expect(html).not.toContain("<input");
  });
  it("lists what was found, with an Add button each; says when nothing was", () => {
    const html = suggestPanel(card(), { open: true, query: "pep", spots: [{ placeId: "s1", name: "Pepper Court", meta: "Swahili" }] });
    expect(html).toContain('aria-label="Add Pepper Court"');
    expect(suggestPanel(card(), { open: true, query: "zzz", spots: [] })).toContain("We don't have a place by that name.");
  });
  it("shows a refusal or a failure as an alert", () => {
    const html = suggestPanel(card(), { open: true, error: "Someone already pitched that. Vote for it instead." });
    expect(html).toMatch(/role="alert"[^>]*>Someone already pitched that/);
  });
  it("with an option gone, does not say this guest's place is on the list", () => {
    const one = card().options[0]!;
    const html = suggestPanel(card({ suggest: "used", options: [one, { ...one, pitchId: "p-2", name: "No longer listed", gone: true }] }), { open: true });
    expect(html).toContain("You've already suggested one. It's one each.");
    expect(html).not.toContain("is on the list");
  });
  it("has no line when a place can be suggested", () => {
    expect(suggestLine(card())).toBeNull();
  });
});

describe("Ask Tilly: each state", () => {
  const picks = [{ kind: "place" as const, refId: "r1", name: "Mango Terrace", meta: "Rooftop", cautions: ["Hours not confirmed."] }];
  it("shows the answer, the places and their cautions; Add only while a place can be suggested", () => {
    const view = { question: "rooftop", answer: { kind: "picks" as const, message: "Around Westlands:", picks } };
    const open = askPanel(card(), view);
    expect(open).toContain("Mango Terrace");
    expect(open).toContain("Hours not confirmed.");
    expect(open).toContain('aria-label="Add Mango Terrace"');
    expect(askPanel(card({ suggest: "used" }), view)).not.toContain('aria-label="Add Mango Terrace"');
  });
  it("the quiet lines stand once under the places, whole", () => {
    const line = "Allergic to something? Tell the place before you order.";
    const html = askPanel(card(), { answer: { kind: "picks", message: "Around Westlands:", picks: Array.from({ length: 5 }, (_, i) => ({ ...picks[0]!, refId: `r${i}` })), goodToKnow: [line] } });
    expect(html.split(line)).toHaveLength(2);
    expect(html.indexOf(line)).toBeGreaterThan(html.lastIndexOf("Mango Terrace"));
  });
  it("with no place to show, the lines of the answer still stand, once", () => {
    const line = "If you've been drinking, get a ride home. Use a made-up ride app, a taxi, or a lift.";
    const html = askPanel(card(), { answer: { kind: "nothing", message: "None.", picks: [], goodToKnow: [line] } });
    expect(html.split(line)).toHaveLength(2);
    expect(html.indexOf(line)).toBeGreaterThan(html.indexOf("None."));
    expect(askPanel(card(), { answer: { kind: "nothing", message: "None.", picks: [] } })).not.toContain("good-to-know");
  });
  it("says when it does not know", () => {
    const html = askPanel(card(), { answer: { kind: "unsure", message: "I don't know that one.", picks: [] } });
    expect(html).toContain("I don't know that one.");
  });
  it("shows the daily limit and a failure as an alert, and a line while looking", () => {
    expect(askPanel(card(), { error: "That's your questions for Tilly today. Ask again tomorrow." })).toMatch(/role="alert"[^>]*>That's your questions/);
    expect(askPanel(card(), { asking: true })).toContain("Tilly is looking");
  });
});

type Reply = { card?: GuestCard; answer?: { kind: string; picks: unknown[] }; spots?: { placeId: string; name: string }[]; error?: { code: string; message: string } };
const ctx = (code: string, action: string) => ({ params: Promise.resolve({ code, action }) });
const req = (method: string, body?: unknown, headers: Record<string, string> = {}, query = "") =>
  new Request(`http://x.test/guest-api${query}`, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
const read = async (r: Response) => (await r.json()) as Reply;
const find = (code: string, q: string) => GET(req("GET", undefined, {}, `?q=${encodeURIComponent(q)}`), ctx(code, "spots"));
const join = (code: string) => POST(req("POST", { firstName: "Brian" }), ctx(code, "join"));

describe("this site's routes (local mock)", () => {
  beforeEach(() => {
    vi.stubEnv("GUEST_PLAN_MOCK", "1");
    vi.stubEnv("TONIGHTLY_ENV", "test");
    h.jar.clear();
    resetMock();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("the place search tells the API when this browser's person says they are under 18", async () => {
    await join("OPENVOTE1");
    vi.stubEnv("GUEST_PLAN_MOCK", "");
    vi.stubEnv("API_URL", "https://api.example.test");
    const sent: (string | null)[] = [];
    vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
      sent.push(new Headers(init?.headers).get("x-leave-out-18"));
      return new Response(JSON.stringify({ spots: [] }), { status: 200, headers: { "content-type": "application/json" } });
    });
    try {
      await find("OPENVOTE1", "pepper");
      h.jar.set("pl_u18", "1");
      await find("OPENVOTE1", "pepper");
    } finally {
      vi.unstubAllGlobals();
    }
    expect(sent).toEqual([null, "1"]);
  });

  it("open, join, vote on, pitch and ask, using only the cookie", async () => {
    await join("OPENVOTE1");
    const found = await read(await find("OPENVOTE1", "pepper"));
    expect(found.spots?.map((s) => s.name)).toEqual(["Pepper Court"]);
    const res = await POST(req("POST", { placeId: found.spots![0]!.placeId }), ctx("OPENVOTE1", "pitch"));
    expect(res.status).toBe(200);
    const c = (await read(res)).card!;
    expect(isGuestCard(c)).toBe(true);
    expect(c.options.map((o) => o.name)).toContain("Pepper Court");
    expect(c.suggest).toBe("used");
    const again = await POST(req("POST", { placeId: "p-mango" }), ctx("OPENVOTE1", "pitch"));
    expect(again.status).toBe(409);
    expect((await read(again)).error).toEqual({ code: "conflict", message: "You can suggest one place." });
    const asked = await POST(req("POST", { question: "somewhere with a rooftop" }), ctx("OPENVOTE1", "ask"));
    expect(asked.status).toBe(200);
    expect((await read(asked)).answer?.kind).toBe("picks");
  });

  it("past the daily limit: 429 with the reason", async () => {
    await join("OPENVOTE1");
    for (let i = 0; i < MOCK_ASKS_A_DAY; i++) await POST(req("POST", { question: "dinner" }), ctx("OPENVOTE1", "ask"));
    const res = await POST(req("POST", { question: "dinner" }), ctx("OPENVOTE1", "ask"));
    expect(res.status).toBe(429);
    expect((await read(res)).error).toEqual({ code: "rate_limited", message: "That's your questions for Tilly today. Ask again tomorrow." });
  });

  it("a plan that closed takes no pitch", async () => {
    await join("OPENVOTE1");
    setMockStatus("OPENVOTE1", "locked");
    const res = await POST(req("POST", { placeId: "p-pepper" }), ctx("OPENVOTE1", "pitch"));
    expect(res.status).toBe(409);
    expect((await read(res)).error?.code).toBe("plan_closed");
  });

  it("needs a joined browser, comes from this site, and takes only a well-formed body", async () => {
    for (const res of [
      await find("OPENVOTE1", "pepper"),
      await POST(req("POST", { placeId: "p-pepper" }), ctx("OPENVOTE1", "pitch")),
      await POST(req("POST", { question: "dinner" }), ctx("OPENVOTE1", "ask")),
    ]) expect(res.status).toBe(401);
    await join("OPENVOTE1");
    expect((await POST(req("POST", { question: "dinner" }, { "sec-fetch-site": "cross-site" }), ctx("OPENVOTE1", "ask"))).status).toBe(403);
    expect((await GET(req("GET", undefined, { "sec-fetch-site": "cross-site" }, "?q=pepper"), ctx("OPENVOTE1", "spots"))).status).toBe(403);
    for (const body of [{}, { placeId: "a", eventId: "b" }, { placeId: 7 }]) {
      expect((await POST(req("POST", body), ctx("OPENVOTE1", "pitch"))).status).toBe(400);
    }
    for (const body of [{}, { question: "a" }, { question: "x".repeat(201) }]) {
      expect((await POST(req("POST", body), ctx("OPENVOTE1", "ask"))).status).toBe(400);
    }
    expect((await find("OPENVOTE1", "p")).status).toBe(400);
    expect((await GET(req("GET"), ctx("OPENVOTE1", "ask"))).status).toBe(404);
  });

  it("the mock refuses a token from another plan", async () => {
    const j = await mockBackend().join("OPENVOTE1", "Brian");
    expect(j.ok).toBe(true);
    const r = await mockBackend().ask("FRIDINNER", j.ok ? j.value.token : "", "dinner");
    expect(r).toMatchObject({ ok: false, reason: "bad_token" });
  });
});

describe("the calls to the API", () => {
  const TOKEN = "gst_fake_api_token_0123456789abcdef";
  let calls: { method: string; url: string; token: string | null; under18: string | null; body: unknown }[];
  const api = (status: number, body: unknown) => {
    calls = [];
    return apiBackend((async (url: string | URL | Request, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ method: init?.method ?? "GET", url: String(url), token: headers["x-guest-token"] ?? null, under18: headers["x-leave-out-18"] ?? null, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    }) as typeof fetch);
  };
  const refusal = (code: string, message: string) => ({ error: { code, message } });

  beforeEach(() => vi.stubEnv("API_URL", "https://api.example.test"));
  afterEach(() => vi.unstubAllEnvs());

  it("go to the guest routes with the guest's token", async () => {
    await api(200, { spots: [] }).spots("FRIDINNER", TOKEN, "blue door & co");
    expect(calls[0]).toMatchObject({ method: "GET", url: "https://api.example.test/guest/plans/FRIDINNER/spots?q=blue%20door%20%26%20co", token: TOKEN });
    expect(calls[0]!.under18).toBeNull();
    await api(200, { spots: [] }).spots("FRIDINNER", TOKEN, "blue", { "x-leave-out-18": "1" });
    expect(calls[0]!.under18).toBe("1");
    await api(201, card()).pitch("FRIDINNER", TOKEN, { placeId: "p1" });
    expect(calls[0]).toMatchObject({ method: "POST", url: "https://api.example.test/guest/plans/FRIDINNER/pitches", token: TOKEN, body: { placeId: "p1" } });
    const r = await api(200, { kind: "nothing", message: "Nothing found.", picks: [] }).ask("FRIDINNER", TOKEN, "dinner");
    expect(calls[0]).toMatchObject({ method: "POST", url: "https://api.example.test/guest/plans/FRIDINNER/ask", body: { question: "dinner" } });
    expect(r.ok && r.value.kind).toBe("nothing");
  });

  it.each([
    [429, "rate_limited", "limit"],
    [409, "pitch_limit", "refused"],
    [409, "pool_full", "refused"],
    [403, "forbidden", "refused"],
    [404, "not_listed", "refused"],
    [409, "plan_closed", "closed"],
  ])("%i %s keeps the API's own words", async (status, code, reason) => {
    const r = await api(status, refusal(code, "The API's words.")).pitch("FRIDINNER", TOKEN, { placeId: "p1" });
    expect(r).toMatchObject({ ok: false, reason, message: "The API's words." });
  });

  it("an ended link or token reads as elsewhere; an outage or a strange answer shows our words", async () => {
    expect(await api(404, refusal("link_gone", "x")).ask("FRIDINNER", TOKEN, "dinner")).toMatchObject({ reason: "gone" });
    expect(await api(401, refusal("guest_token_invalid", "x")).ask("FRIDINNER", TOKEN, "dinner")).toMatchObject({ reason: "bad_token" });
    for (const r of [
      await api(500, refusal("internal", "stack trace")).ask("FRIDINNER", TOKEN, "dinner"),
      await api(200, { kind: "other" }).ask("FRIDINNER", TOKEN, "dinner"),
      await api(200, { spots: [{ name: 1 }] }).spots("FRIDINNER", TOKEN, "pepper"),
    ]) {
      expect(r).toMatchObject({ ok: false, reason: "unavailable" });
      expect(!r.ok && r.message).not.toContain("stack trace");
    }
  });
});
