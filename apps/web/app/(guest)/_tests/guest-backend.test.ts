import { afterEach, describe, expect, it, vi } from "vitest";

// The incoming request's headers (the browser's address arrives in x-forwarded-for).
const h = vi.hoisted(() => ({ headers: new Map<string, string>() }));
vi.mock("next/headers", () => ({ headers: async () => ({ get: (n: string) => h.headers.get(n) ?? null }) }));

import { apiBackend } from "../_lib/guest/backend";
import { mockBackend, resetMock } from "../_lib/guest/mock";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
afterEach(() => { vi.unstubAllEnvs(); h.headers.clear(); });

const TOKEN = "gst_fake_api_token_0123456789abcdef";
/** The headers this site's server sends to the API on one guest call. */
async function sentHeaders(): Promise<Record<string, string>> {
  let seen: Record<string, string> = {};
  const f = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => {
    seen = (init?.headers ?? {}) as Record<string, string>;
    return json(404, { error: { code: "link_gone", message: "m" } });
  });
  await apiBackend(f as unknown as typeof fetch).card("ABCDEFGHJK", TOKEN);
  return seen;
}

describe("the guest's address for the API's rate limit (GUEST_GATEWAY_SECRET)", () => {
  it("forwards the secret and the browser's address (the right-most x-forwarded-for entry) when both exist", async () => {
    vi.stubEnv("GUEST_GATEWAY_SECRET", "shared-secret-for-test");
    h.headers.set("x-forwarded-for", "203.0.113.7, 198.51.100.1");
    const a = await sentHeaders();
    h.headers.set("x-forwarded-for", "203.0.113.7, 198.51.100.2");
    const b = await sentHeaders();
    expect(a["x-guest-gateway"]).toBe("shared-secret-for-test");
    expect(a["x-guest-client-ip"]).toBe("198.51.100.1");
    expect(b["x-guest-client-ip"]).toBe("198.51.100.2");
    expect(a["x-guest-token"]).toBe(TOKEN);
  });
  it("forwards neither header without the setting, even when there is an address", async () => {
    h.headers.set("x-forwarded-for", "198.51.100.1");
    const a = await sentHeaders();
    expect(a["x-guest-gateway"]).toBeUndefined();
    expect(a["x-guest-client-ip"]).toBeUndefined();
    expect(a["x-guest-token"]).toBe(TOKEN);
  });
  it("forwards neither header without an address, even when the setting is there", async () => {
    vi.stubEnv("GUEST_GATEWAY_SECRET", "shared-secret-for-test");
    const none = await sentHeaders();
    expect(none["x-guest-gateway"]).toBeUndefined();
    expect(none["x-guest-client-ip"]).toBeUndefined();
    h.headers.set("x-forwarded-for", "  ");
    const blank = await sentHeaders();
    expect(blank["x-guest-gateway"]).toBeUndefined();
    expect(blank["x-guest-client-ip"]).toBeUndefined();
  });
});

describe("a refusal the page has no words for", () => {
  const be = (status: number, code: string, message: string) => apiBackend((async () => json(status, { error: { code, message } })) as unknown as typeof fetch);
  it("shows the API's own message for a 409 it does not map (conflict)", async () => {
    const said = "You said you can't make it, so a Maybe is not counted.";
    expect(await be(409, "conflict", said).vote("FRIDINNER", "t".repeat(30), "p", "maybe")).toEqual({ ok: false, reason: "unavailable", message: said });
    expect(await be(403, "forbidden", "The organiser has not let you in yet.").answer("FRIDINNER", "t".repeat(30), "in")).toMatchObject({ ok: false, message: "The organiser has not let you in yet." });
  });
  it("keeps its own words for a mapped code, an outage and a refusal with no message", async () => {
    expect(await be(409, "plan_closed", "This plan is decided. Answers are closed.").answer("FRIDINNER", "t".repeat(30), "out")).toEqual({ ok: false, reason: "closed", message: "This plan is locked, so votes are closed." });
    expect(await be(503, "unavailable", "Database down at 10.0.0.4.").card("FRIDINNER", null)).toEqual({ ok: false, reason: "unavailable", message: "That didn't work on our side. Try again in a moment." });
    expect(await be(409, "conflict", "  ").card("FRIDINNER", null)).toEqual({ ok: false, reason: "unavailable", message: "That didn't work on our side. Try again in a moment." });
  });
});

async function aCard() {
  resetMock();
  const r = await mockBackend().card("FRIDINNER", null);
  if (!r.ok) throw new Error("seed");
  return r.value;
}

describe("the API backend maps what the API says", () => {
  it("returns the card, and sends the token in x-guest-token and never in the URL", async () => {
    const c = await aCard();
    const f = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => json(200, c));
    const r = await apiBackend(f as unknown as typeof fetch).card("FRIDINNER", "tok-".padEnd(30, "a"));
    expect(r).toEqual({ ok: true, value: c });
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toMatch(/\/guest\/plans\/FRIDINNER$/);
    expect(String(url)).not.toContain("tok-");
    expect((init!.headers as Record<string, string>)["x-guest-token"]).toBe("tok-".padEnd(30, "a"));
  });
  it("maps link_gone, guest_token_invalid, plan_closed and a bad body", async () => {
    const be = (status: number, code: string) => apiBackend((async () => json(status, { error: { code, message: "m" } })) as unknown as typeof fetch);
    expect(await be(404, "link_gone").card("FRIDINNER", null)).toMatchObject({ ok: false, reason: "gone" });
    expect(await be(401, "guest_token_invalid").card("FRIDINNER", "t".repeat(30))).toMatchObject({ ok: false, reason: "bad_token" });
    expect(await be(409, "plan_closed").vote("FRIDINNER", "t".repeat(30), "p", "in")).toMatchObject({ ok: false, reason: "closed" });
    expect(await be(400, "bad_request").rename("FRIDINNER", "t".repeat(30), "x")).toMatchObject({ ok: false, reason: "bad_request" });
  });
  it("says 'unsupported' when the API has no guest routes (404 not_found), so the page falls back", async () => {
    const be = apiBackend((async () => json(404, { error: { code: "not_found", message: "No such endpoint." } })) as unknown as typeof fetch);
    expect(await be.card("FRIDINNER", null)).toMatchObject({ ok: false, reason: "unsupported" });
  });
  it("treats an outage, a network error and a malformed card as unavailable, never as a plan", async () => {
    expect(await apiBackend((async () => json(503, { error: { code: "unavailable", message: "Down." } })) as unknown as typeof fetch).card("FRIDINNER", null)).toMatchObject({ ok: false, reason: "unavailable" });
    expect(await apiBackend((async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch).card("FRIDINNER", null)).toMatchObject({ ok: false, reason: "unavailable" });
    expect(await apiBackend((async () => json(200, { planId: 1 })) as unknown as typeof fetch).card("FRIDINNER", null)).toMatchObject({ ok: false, reason: "unavailable" });
  });
  it("does not call the API for a link code that cannot be one", async () => {
    const f = vi.fn();
    expect(await apiBackend(f as unknown as typeof fetch).card("../../admin", null)).toMatchObject({ ok: false, reason: "gone" });
    expect(f).not.toHaveBeenCalled();
  });
  it("join returns a token and a card, and refuses a short token", async () => {
    const c = await aCard();
    const ok = apiBackend((async () => json(200, { token: "t".repeat(32), card: c })) as unknown as typeof fetch);
    expect(await ok.join("FRIDINNER", "Brian")).toMatchObject({ ok: true, value: { token: "t".repeat(32) } });
    const short = apiBackend((async () => json(200, { token: "abc", card: c })) as unknown as typeof fetch);
    expect(await short.join("FRIDINNER", null)).toMatchObject({ ok: false, reason: "unavailable" });
  });
});

describe("the local mock is off unless both flags are set", () => {
  it("needs GUEST_PLAN_MOCK=1 and a local or test environment", async () => {
    const { planMockOn } = await import("../_lib/guest/backend");
    vi.stubEnv("GUEST_PLAN_MOCK", "1");
    vi.stubEnv("TONIGHTLY_ENV", "production");
    expect(planMockOn()).toBe(false);
    vi.stubEnv("TONIGHTLY_ENV", "");
    expect(planMockOn()).toBe(false);
    vi.stubEnv("TONIGHTLY_ENV", "test");
    expect(planMockOn()).toBe(true);
    vi.stubEnv("GUEST_PLAN_MOCK", "0");
    expect(planMockOn()).toBe(false);
  });
});
