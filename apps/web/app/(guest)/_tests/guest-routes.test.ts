/**
 * This site's guest routes, called as the browser would call them: the token is an httpOnly cookie
 * the page's scripts never see. Runs against the local mock (GUEST_PLAN_MOCK=1, test environment).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ jar: new Map<string, string>(), opts: new Map<string, Record<string, unknown>>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (h.jar.has(n) ? { name: n, value: h.jar.get(n)! } : undefined),
    set: (n: string, v: string, o: Record<string, unknown>) => { h.jar.set(n, v); h.opts.set(n, o); },
    delete: (n: string) => { h.jar.delete(n); },
  }),
}));

import { GET, DELETE } from "../guest-api/[code]/route";
import { POST, PUT } from "../guest-api/[code]/[action]/route";
import { resetMock } from "../_lib/guest/mock";
import { loadCard } from "../_lib/guest/session";

const ctx = (code: string, action?: string) => ({ params: Promise.resolve({ code, action: action ?? "" }) });
const req = (method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request("http://x.test/guest-api", { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
const read = async (r: Response) => (await r.json()) as { card?: Record<string, any>; error?: { code: string; message: string } }; // eslint-disable-line @typescript-eslint/no-explicit-any

beforeEach(() => {
  vi.stubEnv("GUEST_PLAN_MOCK", "1");
  vi.stubEnv("TONIGHTLY_ENV", "test");
  h.jar.clear();
  h.opts.clear();
  resetMock();
});

describe("a guest answers with no sign-up", () => {
  it("the first tap joins: sets an httpOnly cookie, and the token is never in the body", async () => {
    const res = await POST(req("POST", {}), ctx("FRIDINNER", "join"));
    expect(res.status).toBe(200);
    const body = await read(res);
    expect(body.card?.you).toMatchObject({ firstName: "Guest", state: "invited" });
    const token = h.jar.get("pgt_FRIDINNER")!;
    expect(token.length).toBeGreaterThanOrEqual(24);
    expect(JSON.stringify(body)).not.toContain(token);
    expect(h.opts.get("pgt_FRIDINNER")).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });
  it("votes In, Maybe and Pass in the open vote, using only the cookie", async () => {
    await POST(req("POST", { firstName: "Brian" }), ctx("OPENVOTE1", "join"));
    for (const [pitchId, value] of [["p-saffron", "in"], ["p-lantern", "maybe"], ["p-kiko", "pass"]] as const) {
      const res = await PUT(req("PUT", { pitchId, value }), ctx("OPENVOTE1", "vote"));
      expect(res.status).toBe(200);
      const c = (await read(res)).card!;
      expect(c.options.find((o: { pitchId: string }) => o.pitchId === pitchId).mine).toBe(value);
    }
    const state = (await read(await GET(req("GET"), ctx("OPENVOTE1")))).card!;
    expect(state.you).toMatchObject({ firstName: "Brian", state: "in" });
  });
  it("Simple mode: one tap on a place is the RSVP and the pick", async () => {
    await POST(req("POST", {}), ctx("FRIDINNER", "join"));
    const c = (await read(await PUT(req("PUT", { pitchId: "p-lantern", value: "in" }), ctx("FRIDINNER", "vote")))).card!;
    expect(c.you.state).toBe("in");
    expect(c.options.find((o: { pitchId: string }) => o.pitchId === "p-lantern").picked).toBe(true);
  });
  it("says in, then can't make it, then a name", async () => {
    await POST(req("POST", {}), ctx("OPENVOTE1", "join"));
    expect((await read(await PUT(req("PUT", { state: "in" }), ctx("OPENVOTE1", "answer")))).card!.you.state).toBe("in");
    expect((await read(await PUT(req("PUT", { state: "out" }), ctx("OPENVOTE1", "answer")))).card!.you.state).toBe("out");
    expect((await read(await PUT(req("PUT", { firstName: "Imani" }), ctx("OPENVOTE1", "name")))).card!.you.firstName).toBe("Imani");
  });
  it("a second join in the same browser returns the same guest, not a new one", async () => {
    await POST(req("POST", {}), ctx("FRIDINNER", "join"));
    const t = h.jar.get("pgt_FRIDINNER");
    await POST(req("POST", { firstName: "Other" }), ctx("FRIDINNER", "join"));
    expect(h.jar.get("pgt_FRIDINNER")).toBe(t);
  });
});

describe("a wrong or missing token shows no plan", () => {
  it("GET with a wrong token: 401 and no card", async () => {
    h.jar.set("pgt_FRIDINNER", "w".repeat(32));
    const res = await GET(req("GET"), ctx("FRIDINNER"));
    expect(res.status).toBe(401);
    const body = await read(res);
    expect(body.error?.code).toBe("guest_token_invalid");
    expect(body.card).toBeUndefined();
    expect(JSON.stringify(body)).not.toMatch(/Saffron|Amani|Wanjiru/);
  });
  it("GET with a cookie that cannot be a token: 401 too", async () => {
    h.jar.set("pgt_FRIDINNER", "<script>");
    expect((await GET(req("GET"), ctx("FRIDINNER"))).status).toBe(401);
  });
  it("a token from another plan is refused here", async () => {
    await POST(req("POST", {}), ctx("OPENVOTE1", "join"));
    h.jar.set("pgt_FRIDINNER", h.jar.get("pgt_OPENVOTE1")!);
    expect((await GET(req("GET"), ctx("FRIDINNER"))).status).toBe(401);
  });
  it("votes with no cookie, a wrong cookie and a gone link are refused", async () => {
    const vote = { pitchId: "p-saffron", value: "in" };
    expect((await PUT(req("PUT", vote), ctx("FRIDINNER", "vote"))).status).toBe(401);
    h.jar.set("pgt_FRIDINNER", "w".repeat(32));
    expect((await PUT(req("PUT", vote), ctx("FRIDINNER", "vote"))).status).toBe(401);
    expect((await GET(req("GET"), ctx("NOSUCHLINK"))).status).toBe(404);
    expect((await read(await GET(req("GET"), ctx("NOSUCHLINK")))).error?.code).toBe("link_gone");
  });
  it("the page loads no plan for a wrong token, and the plan for no token", async () => {
    h.jar.set("pgt_FRIDINNER", "w".repeat(32));
    expect(await loadCard("FRIDINNER")).toMatchObject({ ok: false, reason: "bad_token" });
    h.jar.clear();
    const r = await loadCard("FRIDINNER");
    expect(r.ok && r.value.names).toBeNull();
  });
  it("DELETE forgets the guest, so the link opens as new", async () => {
    h.jar.set("pgt_FRIDINNER", "w".repeat(32));
    expect((await DELETE(req("DELETE"), ctx("FRIDINNER"))).status).toBe(200);
    expect(h.jar.has("pgt_FRIDINNER")).toBe(false);
  });
});

describe("what the routes refuse", () => {
  it("a call from another site", async () => {
    expect((await POST(req("POST", {}, { "sec-fetch-site": "cross-site" }), ctx("FRIDINNER", "join"))).status).toBe(403);
    await POST(req("POST", {}), ctx("FRIDINNER", "join"));
    expect((await PUT(req("PUT", { state: "in" }, { "sec-fetch-site": "cross-site" }), ctx("FRIDINNER", "answer"))).status).toBe(403);
  });
  it("a body that is not JSON, too big, or the wrong shape", async () => {
    await POST(req("POST", {}), ctx("OPENVOTE1", "join"));
    const plain = new Request("http://x.test", { method: "PUT", headers: { "content-type": "text/plain" }, body: "{}" });
    expect((await PUT(plain, ctx("OPENVOTE1", "vote"))).status).toBe(400);
    expect((await PUT(req("PUT", { pitchId: "p-saffron", value: "love" }), ctx("OPENVOTE1", "vote"))).status).toBe(400);
    expect((await PUT(req("PUT", { pitchId: "x".repeat(65), value: "in" }), ctx("OPENVOTE1", "vote"))).status).toBe(400);
    expect((await PUT(req("PUT", { state: "maybe" }), ctx("OPENVOTE1", "answer"))).status).toBe(400);
    expect((await PUT(req("PUT", { firstName: "y".repeat(500) }), ctx("OPENVOTE1", "name"))).status).toBe(400);
    expect((await POST(req("POST", { firstName: "z".repeat(41) }), ctx("FRIDINNER", "join"))).status).toBe(400);
  });
  it("an unknown action", async () => {
    expect((await PUT(req("PUT", {}), ctx("OPENVOTE1", "delete"))).status).toBe(404);
    expect((await POST(req("POST", {}), ctx("OPENVOTE1", "vote"))).status).toBe(404);
  });
  it("a locked RSVP plan takes a new guest and in or out, and refuses a vote (the API's 409 conflict, shown as unavailable with its message)", async () => {
    expect((await POST(req("POST", {}), ctx("RSVPNIGHT", "join"))).status).toBe(200);
    expect((await read(await PUT(req("PUT", { state: "in" }), ctx("RSVPNIGHT", "answer")))).card!.you.state).toBe("in");
    const res = await PUT(req("PUT", { pitchId: "p-thornhill", value: "in" }), ctx("RSVPNIGHT", "vote"));
    expect(res.status).toBe(503);
    expect((await read(res)).error?.code).toBe("unavailable");
  });
  it("answers 'unavailable' for everything when the mock is off and the API is down", async () => {
    vi.stubEnv("GUEST_PLAN_MOCK", "0");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("down"); }));
    const res = await GET(req("GET"), ctx("FRIDINNER"));
    expect(res.status).toBe(503);
    expect((await read(res)).error?.code).toBe("unavailable");
    vi.unstubAllGlobals();
  });
});
