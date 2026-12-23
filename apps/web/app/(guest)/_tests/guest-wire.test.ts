/**
 * The guest page is wired to the API's real guest routes (`/guest/plans/:linkCode`), not the mock.
 * A fake API (a stubbed `fetch`) stands in for those routes; nothing here uses the local mock
 * except the one test that proves the mock is OFF on a real site and the out-rule test.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (h.jar.has(n) ? { name: n, value: h.jar.get(n)! } : undefined),
    set: (n: string, v: string) => { h.jar.set(n, v); },
    delete: (n: string) => { h.jar.delete(n); },
  }),
}));
// The page's pieces are stubbed so the test sees which one the page chose, and with what.
vi.mock("../_components/guest/GuestApp", () => ({ GuestApp: function GuestApp() { return null; } }));
vi.mock("../_components/guest/Message", () => ({ Message: function Message() { return null; } }));
vi.mock("../_components/plan/PlanApp", () => ({ PlanApp: function PlanApp() { return null; } }));
vi.mock("../_lib/server", () => ({
  siteUrl: () => new URL("http://x.test"),
  getPlanPreview: vi.fn(async () => ({ ok: false, reason: "gone" })),
}));

import * as React from "react";
import type { ReactElement } from "react";
import GuestPlanPage, { generateMetadata } from "../p/[code]/page";
import { GuestApp } from "../_components/guest/GuestApp";
import { Message } from "../_components/guest/Message";
import { PlanApp } from "../_components/plan/PlanApp";
import { getPlanPreview } from "../_lib/server";
import { GET } from "../guest-api/[code]/route";
import { POST, PUT } from "../guest-api/[code]/[action]/route";
import { apiBackend, backend, planMockOn } from "../_lib/guest/backend";
import { isGuestCard, type GuestCard } from "../_lib/guest/contract";
import { mockBackend, resetMock } from "../_lib/guest/mock";

const API = "https://api.example.test";
const TOKEN = "gst_fake_api_token_0123456789abcdef";
const PITCH = "11111111-1111-4111-8111-111111111111";

const card = (over: Partial<GuestCard> = {}): GuestCard => ({
  planId: "plan-1", status: "voting", mode: "simple", shape: "pick_place", title: "Dinner", area: "Westlands",
  date: "2026-12-04", window: { start: "2026-12-04T17:00:00.000Z", end: "2026-12-04T20:00:00.000Z" }, cutoff: null,
  organiser: "Nia", inCount: 2,
  options: [{ pitchId: PITCH, name: "Test Kitchen One", meta: "Grill", photoUrl: null, counts: null, mine: null, picked: false }],
  winner: null, you: null, names: null, plusGuests: 0, ...over,
});

type Call = { method: string; url: string; token: string | null; body: unknown };
let calls: Call[];
/** The fake API: `answer` decides each reply. The calls are recorded so a test can read them. */
function fakeApi(answer: (c: Call) => { status: number; body: unknown }) {
  calls = [];
  const f = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const c: Call = { method: init?.method ?? "GET", url: String(url), token: headers["x-guest-token"] ?? null, body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(c);
    const r = answer(c);
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", f);
  return f;
}
const err = (status: number, code: string) => ({ status, body: { error: { code, message: "m" } } });

const page = async (code = "FRIDINNER") => (await GuestPlanPage({ params: Promise.resolve({ code }) })) as ReactElement<Record<string, unknown>>;
const ctx = (code: string, action?: string) => ({ params: Promise.resolve({ code, action: action ?? "" }) });
const req = (method: string, body?: unknown) =>
  new Request("http://x.test/guest-api", { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const read = async (r: Response) => (await r.json()) as { card?: GuestCard; error?: { code: string; message: string } };

beforeEach(() => {
  // This project's vitest transform uses the classic JSX form; Next's own build does not need this.
  (globalThis as unknown as { React: typeof React }).React = React;
  h.jar.clear();
  vi.stubEnv("TONIGHTLY_ENV", "production");
  vi.stubEnv("GUEST_PLAN_MOCK", "");
  vi.stubEnv("API_URL", API);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("opening a link shows the plan from the real route", () => {
  it("asks GET /guest/plans/<code> on the API and gives that card to the page", async () => {
    fakeApi(() => ({ status: 200, body: card() }));
    const el = await page("FRIDINNER");
    expect(el.type).toBe(GuestApp);
    expect(el.props.code).toBe("FRIDINNER");
    expect((el.props.initial as GuestCard).options[0]!.name).toBe("Test Kitchen One");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "GET", url: `${API}/guest/plans/FRIDINNER`, token: null });
  });
  it("the link card (page title) comes from the same route and holds nothing private", async () => {
    fakeApi(() => ({ status: 200, body: card({ names: ["Wanjiru"] }) }));
    const meta = await generateMetadata({ params: Promise.resolve({ code: "FRIDINNER" }) });
    expect(String(meta.title && typeof meta.title === "object" && "absolute" in meta.title ? meta.title.absolute : "")).toMatch(/^A friend invited you: Dinner/);
    expect(JSON.stringify(meta)).not.toContain("Wanjiru");
    expect(JSON.stringify(meta)).not.toContain("Nia");
  });
  it("the link card never carries the organiser's first name, in any field (guest-card path)", async () => {
    fakeApi(() => ({ status: 200, body: card({ title: "Friday dinner", organiser: "Nia" }) }));
    const meta = await generateMetadata({ params: Promise.resolve({ code: "FRIDINNER" }) });
    const title = meta.title && typeof meta.title === "object" && "absolute" in meta.title ? String(meta.title.absolute) : "";
    expect(title.startsWith("A friend invited you: Friday dinner")).toBe(true);
    expect(meta.openGraph?.title).toBe(title);
    expect((meta.twitter as { title?: string }).title).toBe(title);
    expect(JSON.stringify(meta)).not.toContain("Nia");
  });
  it("the link card never carries the organiser's first name, in any field (older preview path)", async () => {
    fakeApi(() => err(404, "no_such_route"));
    vi.mocked(getPlanPreview).mockResolvedValueOnce({
      ok: true,
      preview: { title: "Friday dinner", occasion: "dinner", planDate: "2026-12-04", proposedWindow: null, organiserFirstName: "Nia", memberCount: 4, status: "voting", joinable: true, approvalNeeded: false },
    } as never);
    const meta = await generateMetadata({ params: Promise.resolve({ code: "OLDPATH01" }) });
    const title = meta.title && typeof meta.title === "object" && "absolute" in meta.title ? String(meta.title.absolute) : "";
    expect(title).toBe("A friend invited you: Friday dinner");
    expect(meta.openGraph?.title).toBe(title);
    expect((meta.twitter as { title?: string }).title).toBe(title);
    expect(JSON.stringify(meta)).not.toContain("Nia");
  });
  it("a wrong or unreadable link keeps the plain Plansy card (older path too)", async () => {
    fakeApi(() => err(404, "no_such_route"));
    const meta = await generateMetadata({ params: Promise.resolve({ code: "NOPE00001" }) });
    expect(meta.title).toEqual({ absolute: "Plansy" });
    expect(meta.description).toBe("A plan on Plansy.");
  });
  it("sends this browser's token to the API in x-guest-token, never in the URL", async () => {
    h.jar.set("pgt_FRIDINNER", TOKEN);
    fakeApi(() => ({ status: 200, body: card({ you: { firstName: "Guest", state: "in" } }) }));
    await page("FRIDINNER");
    expect(calls[0]!.token).toBe(TOKEN);
    expect(calls[0]!.url).not.toContain(TOKEN);
  });
  it("the browser route returns the card and no token", async () => {
    fakeApi(() => ({ status: 200, body: card() }));
    const res = await GET(req("GET"), ctx("FRIDINNER"));
    expect(res.status).toBe(200);
    expect((await read(res)).card?.organiser).toBe("Nia");
  });
});

describe("I'm in, and a name, go to the real routes", () => {
  it("join sets the cookie from the API's token; vote and name carry it as the header; the page never sees it", async () => {
    fakeApi((c) => {
      if (c.method === "POST" && c.url.endsWith("/join")) return { status: 201, body: { token: TOKEN, card: card({ you: { firstName: "Guest", state: "in" } }) } };
      if (c.url.endsWith("/vote")) return { status: 200, body: card({ you: { firstName: "Guest", state: "in" }, options: [{ ...card().options[0]!, picked: true, mine: "in" }] }) };
      if (c.url.endsWith("/name")) return { status: 200, body: card({ you: { firstName: "Brian", state: "in" } }) };
      return err(500, "x");
    });
    const j = await POST(req("POST", {}), ctx("FRIDINNER", "join"));
    expect(j.status).toBe(200);
    expect(h.jar.get("pgt_FRIDINNER")).toBe(TOKEN);
    expect(JSON.stringify(await read(j))).not.toContain(TOKEN);
    const v = await PUT(req("PUT", { pitchId: PITCH, value: "in" }), ctx("FRIDINNER", "vote"));
    expect((await read(v)).card?.options[0]!.picked).toBe(true);
    const n = await PUT(req("PUT", { firstName: "Brian" }), ctx("FRIDINNER", "name"));
    expect((await read(n)).card?.you?.firstName).toBe("Brian");
    const sent = calls.filter((c) => c.method !== "GET");
    expect(sent.map((c) => `${c.method} ${c.url.replace(API, "")}`)).toEqual([
      "POST /guest/plans/FRIDINNER/join", "PUT /guest/plans/FRIDINNER/vote", "PUT /guest/plans/FRIDINNER/name",
    ]);
    expect(sent[0]!.token).toBeNull();
    expect(sent[1]!.token).toBe(TOKEN);
    expect(sent[2]!.token).toBe(TOKEN);
    expect(sent[2]!.body).toEqual({ firstName: "Brian" });
  });
  it("a full plan says it is full, in the guest's words, and sets no cookie", async () => {
    fakeApi(() => err(409, "plan_full"));
    const res = await POST(req("POST", {}), ctx("FRIDINNER", "join"));
    expect(res.status).toBe(409);
    const body = await read(res);
    expect(body.error?.code).toBe("plan_full");
    expect(body.error?.message).toMatch(/full/i);
    expect(h.jar.has("pgt_FRIDINNER")).toBe(false);
  });
});

describe("a link turned off, a closed plan and an error each show their own state", () => {
  it("a link turned off (404 link_gone) shows the expired-link message and no plan", async () => {
    fakeApi(() => err(404, "link_gone"));
    const el = await page("OFFLINK01");
    expect(el.type).toBe(Message);
    expect(el.props.kind).toBe("gone");
    expect(el.props.initial).toBeUndefined();
    const meta = await generateMetadata({ params: Promise.resolve({ code: "OFFLINK01" }) });
    expect(meta.title).toEqual({ absolute: "Plansy" });
  });
  it("a locked plan (closed) opens the plan page, which shows It's on, not the vote", async () => {
    fakeApi(() => ({ status: 200, body: card({ status: "locked", winner: { pitchId: PITCH, name: "Test Kitchen One", meta: null, photoUrl: null, why: null } }) }));
    const el = await page("LOCKED001");
    expect(el.type).toBe(GuestApp);
    expect((el.props.initial as GuestCard).status).toBe("locked");
  });
  it("a vote on a closed plan gets 409 plan_closed (the page then reloads the card)", async () => {
    h.jar.set("pgt_LOCKED001", TOKEN);
    fakeApi(() => err(409, "plan_closed"));
    const res = await PUT(req("PUT", { pitchId: PITCH, value: "in" }), ctx("LOCKED001", "vote"));
    expect(res.status).toBe(409);
    expect((await read(res)).error?.code).toBe("plan_closed");
  });
  it("a called-off plan and an ended plan each show their own message", async () => {
    fakeApi(() => ({ status: 200, body: card({ status: "cancelled" }) }));
    const off = await page("CALLEDOFF1");
    expect(off.props).toMatchObject({ kind: "called_off", by: card().organiser });
    expect(off.props.initial).toBeUndefined();
    expect(await generateMetadata({ params: Promise.resolve({ code: "CALLEDOFF1" }) })).toMatchObject({ title: { absolute: "Plansy" }, description: "This plan was called off." });
    fakeApi(() => ({ status: 200, body: card({ status: "expired" }) }));
    expect((await page("ENDED00001")).props.kind).toBe("ended");
  });
  it("a token that does not match (401 guest_token_invalid) shows the spot-ended message", async () => {
    h.jar.set("pgt_FRIDINNER", TOKEN);
    fakeApi(() => err(401, "guest_token_invalid"));
    const el = await page("FRIDINNER");
    expect(el.type).toBe(Message);
    expect(el.props.kind).toBe("bad_token");
  });
  it("an outage, a network error and a malformed card show 'can't open this right now', never a plan", async () => {
    for (const answer of [() => err(503, "unavailable"), () => ({ status: 200, body: { planId: 1 } })]) {
      fakeApi(answer);
      expect((await page("FRIDINNER")).props.kind).toBe("unavailable");
    }
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    expect((await page("FRIDINNER")).props.kind).toBe("unavailable");
  });
  it("too many tries (429) says to wait, and is not treated as a missing route", async () => {
    fakeApi(() => err(429, "rate_limited"));
    const r = await apiBackend().card("FRIDINNER", null);
    expect(r).toMatchObject({ ok: false, reason: "unavailable" });
    expect(!r.ok && r.message).toMatch(/Too many tries/);
  });
  it("a real site with no API address says unavailable and calls nothing (no localhost guess)", async () => {
    vi.stubEnv("API_URL", "");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    const f = fakeApi(() => ({ status: 200, body: card() }));
    expect((await page("FRIDINNER")).props.kind).toBe("unavailable");
    expect(f).not.toHaveBeenCalled();
  });
  it("only an API with no guest routes at all (404 not_found) falls back to the earlier page, with a log line", async () => {
    fakeApi(() => err(404, "not_found"));
    expect((await page("FRIDINNER")).type).toBe(PlanApp);
    expect(console.warn).toHaveBeenCalled();
  });
});

describe("loading and error states", () => {
  it("loading shows a calm line while the API is asked, with no plan data", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { default: Loading } = await import("../p/[code]/loading");
    const html = renderToStaticMarkup(React.createElement(Loading));
    expect(html).toContain("Opening your plan");
    expect(html).toContain('role="status"');
    expect(html).not.toMatch(/Test Kitchen|Nia|Dinner/);
  });
  it("a page that breaks while loading shows the 'can't open this right now' message", async () => {
    const { default: Failed } = await import("../p/[code]/error");
    const el = Failed() as ReactElement<Record<string, unknown>>;
    expect(el.type).toBe(Message);
    expect(el.props.kind).toBe("unavailable");
  });
});

describe("the mock is never used on staging or production", () => {
  it.each(["staging", "production"])("TONIGHTLY_ENV=%s with GUEST_PLAN_MOCK=1 still calls the API", async (env) => {
    vi.stubEnv("TONIGHTLY_ENV", env);
    vi.stubEnv("GUEST_PLAN_MOCK", "1");
    expect(planMockOn()).toBe(false);
    const f = fakeApi(() => ({ status: 200, body: card({ organiser: "Nia" }) }));
    // FRIDINNER is a mock plan (organiser "Amani"): the answer must be the API's, not the mock's.
    const r = await (await backend()).card("FRIDINNER", null);
    expect(f).toHaveBeenCalledTimes(1);
    expect(r.ok && r.value.organiser).toBe("Nia");
    const el = await page("FRIDINNER");
    expect((el.props.initial as GuestCard).organiser).toBe("Nia");
    // And the mock's own plans do not leak through when the API says the link is off.
    fakeApi(() => err(404, "link_gone"));
    expect((await page("FRIDINNER")).props.kind).toBe("gone");
  });
  it("the mock is on only with the flag and a local or test environment", () => {
    for (const [env, flag, on] of [["local", "1", true], ["test", "1", true], ["local", "", false], ["", "1", false], ["staging", "1", false], ["production", "1", false]] as const) {
      vi.stubEnv("TONIGHTLY_ENV", env);
      vi.stubEnv("GUEST_PLAN_MOCK", flag);
      expect(planMockOn()).toBe(on);
    }
  });
});

describe("I can't make it clears the pick (the contract's out rule)", () => {
  beforeEach(() => {
    vi.stubEnv("TONIGHTLY_ENV", "test");
    vi.stubEnv("GUEST_PLAN_MOCK", "1");
    resetMock();
  });
  it("out shows the out state, no place is picked, and in again keeps no old pick", async () => {
    const be = mockBackend();
    const j = await be.join("FRIDINNER", null);
    if (!j.ok) throw new Error("join");
    const t = j.value.token;
    const picked = await be.vote("FRIDINNER", t, "p-saffron", "in");
    expect(picked.ok && picked.value.options.find((o) => o.picked)?.name).toBe("Saffron Yard");
    const out = await be.answer("FRIDINNER", t, "out");
    expect(out.ok && out.value.you?.state).toBe("out");
    expect(out.ok && out.value.options.some((o) => o.picked || o.mine)).toBe(false);
    expect(out.ok && out.value.options[0]!.counts?.in).toBe(3); // the seeded three; this guest no longer counts
    const back = await be.answer("FRIDINNER", t, "in");
    expect(back.ok && back.value.options.some((o) => o.picked)).toBe(false);
  });
  it("through the page's own route, and the card the page reloads is still clear of a pick", async () => {
    await POST(req("POST", {}), ctx("FRIDINNER", "join"));
    await PUT(req("PUT", { pitchId: "p-lantern", value: "in" }), ctx("FRIDINNER", "vote"));
    const out = await read(await PUT(req("PUT", { state: "out" }), ctx("FRIDINNER", "answer")));
    expect(out.card?.you?.state).toBe("out");
    expect(out.card?.options.every((o) => !o.picked)).toBe(true);
    const again = await read(await GET(req("GET"), ctx("FRIDINNER")));
    expect(again.card?.options.every((o) => !o.picked)).toBe(true);
    expect(isGuestCard(again.card)).toBe(true);
  });
});
