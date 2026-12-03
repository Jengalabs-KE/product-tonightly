import { afterEach, describe, expect, it, vi } from "vitest";
import { apiBackend } from "../_lib/guest/backend";
import { mockBackend, resetMock } from "../_lib/guest/mock";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
afterEach(() => vi.unstubAllEnvs());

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
