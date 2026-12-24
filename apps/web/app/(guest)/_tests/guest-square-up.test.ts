/**
 * pt40: the bill split on the plan link: what the panel shows in each state, this site's route and the
 * calls to the API (a stubbed `fetch`). Made-up names and numbers only.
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
import { routes } from "@tonightly/contracts";
import { GuestSquareUpPanel } from "../_components/guest/SquareUp";
import { GET, POST } from "../guest-api/[code]/square-up/route";
import { guestSquareUpApi, isGuestSquareUpAnswer, type GuestSquareUp, type GuestSquareUpLine } from "../_lib/guest/squareup";

const CODE = "FRIDINNER";
const TOKEN = "tok_0123456789abcdef";
const line = (over: Partial<GuestSquareUpLine> = {}): GuestSquareUpLine => ({ you: false, guest: false, name: null, due: 1500, state: "owed", paidIn: null, ...over });
const view = (mine: Partial<GuestSquareUpLine> = {}, over: Partial<GuestSquareUp> = {}) => ({
  id: "88888888-0000-4000-8000-000000000001", planId: "44444444-4444-4444-8444-444444444444", mode: "even" as const, status: "open" as const, currency: "KES" as const,
  payTo: { kind: "mpesa" as const, number: "+254700000001" }, venueName: "Test Kitchen One", billShillings: 4500, tipShillings: 0, totalShillings: 4500,
  postedAt: null, createdAt: "2026-12-05T20:00:00.000Z",
  lines: [{ ...line({ state: "confirmed" }), share: 1500 }, { ...line({ you: true, guest: true, name: "Brian", ...mine }), share: 1500 }, { ...line({ guest: true, name: "Zawadi", state: "marked_paid", paidIn: "cash" }), share: 1500 }],
  ...over,
});

const noop = () => undefined;
const panel = (squareUp: GuestSquareUp, sure: "mpesa" | "cash" | null = null) =>
  renderToStaticMarkup(React.createElement(GuestSquareUpPanel, { squareUp, sure, busy: false, error: null, onSure: noop, onPaid: noop })).replace(/&#x27;/g, "'");

describe("the panel", () => {
  it("shows this guest's part, the number to send it to, both ways of saying paid, and who has paid", () => {
    const html = panel(view());
    expect(html).toContain("Your part is KSh 1,500.");
    expect(html).toContain("+254 700 000 001");
    expect(html).toContain("I've paid KSh 1,500");
    expect(html).toContain("I paid in cash");
    expect(html).toContain("Someone in the plan");
    expect(html).toContain("Zawadi");
    expect(html).toContain("Says paid in cash, not confirmed yet");
    expect(html).toContain("Nobody pays through Plansy");
  });
  it("a member who deleted their account keeps a line with the amount (pxleftshare)", () => {
    const v = view();
    const { squareUp } = routes.getGuestSquareUp.response.parse({ squareUp: { ...v, lines: [...v.lines, { ...line({ left: true, due: 1234 }), share: 1234 }] } });
    expect(isGuestSquareUpAnswer({ squareUp })).toBe(true);
    const html = panel(squareUp as GuestSquareUp);
    expect(html).toContain("Someone who left");
    expect(html).toContain("KSh 1,234");
  });
  it("after \"It hasn't arrived\", says why before asking to pay again (pwfix7)", () => {
    const mpesa = panel(view({ notArrived: "mpesa" }));
    expect(mpesa).toContain("The person who paid the bill says it hasn't arrived. Check your M-Pesa message before you send it again.");
    expect(mpesa.indexOf("hasn't arrived")).toBeLessThan(mpesa.indexOf("I've paid KSh 1,500"));
    expect(panel(view({ notArrived: "cash" }))).toContain("The person who paid the bill says the cash hasn't arrived. Check with them before you pay again.");
    expect(panel(view())).not.toContain("hasn't arrived");
  });
  it("asks once more before saving", () => {
    expect(panel(view(), "mpesa")).toContain("Yes, I've sent it");
    expect(panel(view(), "cash")).toContain("Yes, I paid in cash");
  });
  it.each([
    [{ state: "marked_paid", paidIn: "mpesa" }, "You said you paid KSh 1,500. The person who paid the bill confirms it."],
    [{ state: "confirmed", paidIn: "cash" }, "Your KSh 1,500 is paid in cash."],
    [{ state: "waived" }, "You were let off: nothing to pay."],
  ] as const)("no pay buttons once %o", (mine, words) => {
    const html = panel(view(mine));
    expect(html).toContain(words);
    expect(html).not.toContain("I paid in cash<");
    expect(html).not.toContain("+254 700 000 001");
  });
  it("settled: no number and nothing to tap", () => {
    const html = panel(view({ state: "confirmed" }, { status: "settled", payTo: null }));
    expect(html).toContain("Everyone is squared up.");
    expect(html).not.toContain("<button");
  });
});

describe("the person who paid is gone (pf37a)", () => {
  const gone = (mine: Partial<GuestSquareUpLine> = {}) => view(mine, { payTo: null, payerGone: true });
  it("still shows the bill and who has paid, with nothing to tap and who can start a new one", () => {
    const html = panel(gone(), "mpesa");
    expect(html).toContain("Your part is KSh 1,500.");
    expect(html).toContain("left the plan or deleted their account");
    expect(html).not.toContain("no longer in the plan");
    // Only the organiser can put a guest by link in a new one (pxbill).
    expect(html).toContain("ask the organiser to start a new one");
    expect(html).toContain("Zawadi");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("+254");
    expect(panel(gone({ state: "marked_paid" }))).toContain("It was not confirmed.");
  });
  it("the contract and the page's shape check both take it", () => {
    const real = routes.getGuestSquareUp.response.parse({ squareUp: gone() });
    expect(real.squareUp!.payerGone).toBe(true);
    expect(isGuestSquareUpAnswer(real)).toBe(true);
    expect(isGuestSquareUpAnswer({ squareUp: { ...gone(), payerGone: "yes" } })).toBe(false);
  });
});

describe("the calls", () => {
  const sent: Array<{ url: string; init: RequestInit }> = [];
  const answers = (status: number, body: unknown) =>
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { sent.push({ url, init }); return Response.json(body, { status }); }));
  const ctx = { params: Promise.resolve({ code: CODE }) };
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    POST(new Request("http://site.test/x", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), ctx);

  beforeEach(() => {
    sent.length = 0;
    h.jar.clear();
    h.jar.set(`pgt_${CODE}`, TOKEN);
    vi.stubEnv("GUEST_PLAN_MOCK", "0");
    vi.stubEnv("API_URL", "http://api.test");
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("the page's shape check takes what the API's contract says it sends", () => {
    const real = routes.getGuestSquareUp.response.parse({ squareUp: view() });
    expect(isGuestSquareUpAnswer(real)).toBe(true);
    expect(isGuestSquareUpAnswer({ squareUp: null })).toBe(true);
    expect(isGuestSquareUpAnswer({ squareUp: { ...view(), totalShillings: 45.5 } })).toBe(false);
  });

  it("reads and marks paid with the guest's token from the cookie, never sent to the page", async () => {
    answers(200, { squareUp: view() });
    const read = await GET(new Request("http://site.test/x"), ctx);
    expect(read.status).toBe(200);
    expect(await read.text()).not.toContain(TOKEN);
    expect(sent[0]!.url.endsWith(`/guest/plans/${CODE}/square-up`)).toBe(true);
    expect((sent[0]!.init.headers as Record<string, string>)["x-guest-token"]).toBe(TOKEN);
    const seen = { squareUpId: view().id, due: 1500 };
    expect((await post({ paidIn: "cash", seen })).status).toBe(200);
    expect(sent[1]!.url.endsWith(`/guest/plans/${CODE}/square-up/paid`)).toBe(true);
    expect(routes.guestPaidSquareUp.body!.parse(JSON.parse(sent[1]!.init.body as string))).toEqual({ paidIn: "cash", seen });
  });

  it("a page from before `seen` saves nothing: we can't tell what it showed (pwfix M1)", async () => {
    answers(200, { squareUp: view() });
    for (const seen of [undefined, { squareUpId: "x", due: 1500 }, { squareUpId: view().id, due: -1 }]) {
      const r = await post({ paidIn: "mpesa", seen });
      expect(r.status).toBe(409);
      expect(await r.text()).toContain("This page is out of date. Reload it, then answer.");
    }
    expect(sent).toHaveLength(0);
  });

  it("refuses without a token, from another site, or with anything but M-Pesa or cash, before the API", async () => {
    answers(200, { squareUp: null });
    expect((await post({ paidIn: "card" })).status).toBe(400);
    expect((await post({ paidIn: "cash" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    h.jar.clear();
    expect((await post({ paidIn: "cash" })).status).toBe(401);
    expect((await GET(new Request("http://site.test/x"), ctx)).status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it("passes on the API's plain words when the split has moved on, and hides a server fault", async () => {
    answers(404, { error: { code: "not_found", message: "This Plan has no open Square up." } });
    expect(await guestSquareUpApi.paid(CODE, TOKEN, "mpesa", { squareUpId: view().id, due: 1500 })).toEqual({ ok: false, reason: "refused", message: "This Plan has no open Square up." });
    answers(500, { error: { code: "internal", message: "stack trace" } });
    expect(JSON.stringify(await guestSquareUpApi.read(CODE, TOKEN))).not.toContain("stack trace");
  });
});
