/**
 * pfgdel: "What Plansy keeps about you" on the plan link: what the page says before the tap, this site's
 * route and the calls to the API (a stubbed `fetch`). Made-up names only.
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
import { DeletedNote, MyDataView, rows, sendDelete, stays } from "../_components/guest/MyData";
import { POST } from "../guest-api/[code]/my-data/route";
import { isMyData, type GuestMyData } from "../_lib/guest/my-data";
import GuestMyDataPage from "../p/[code]/my-data/page";

const CODE = "FRIDINNER";
const TOKEN = "tok_0123456789abcdef";
const full = (over: Partial<GuestMyData> = {}): GuestMyData => ({
  plan: { title: "Friday dinner", status: "locked" }, firstName: "Zuri", nameFromOrganiser: false, joinedAt: "2026-12-01T10:00:00.000Z", answer: "in", stillComing: "late",
  waitingForSeat: false, votes: [{ place: "Test Kitchen One", value: "in" }, { place: null, value: "pass" }], times: ["2026-12-05T16:30:00.000Z"],
  cant: [{ place: "Test Kitchen Two", reason: "Too far for me" }], needs: { diet: ["halal"], allergies: ["nuts"], maxSpendMinor: 250_000, currency: "KES", areas: ["Westlands"] },
  suggestions: [{ place: "Test Kitchen Three", start: null, chosen: false }], iDecide: false, typed: null, askedForAnotherPlace: true, photos: 2,
  bills: [{ amountMinor: 150_000, currency: "KES", state: "owed" }], ...over,
});
const bare = (over: Partial<GuestMyData> = {}): GuestMyData => full({
  stillComing: null, votes: [], times: [], cant: [], needs: null, suggestions: [], askedForAnotherPlace: false, photos: 0, bills: [], ...over,
});
const noop = () => undefined;
const clean = (html: string) => html.replace(/&#x27;/g, "'");
const view = (data: GuestMyData, sure = false) => clean(renderToStaticMarkup(React.createElement(MyDataView, { data, sure, busy: false, error: null, onSure: noop, onDelete: noop })));

describe("what the page says", () => {
  it("lists everything kept, in words a person reads", () => {
    const html = view(full());
    for (const w of ["Zuri", "Still coming: late", "Test Kitchen One: In", "A place no longer listed: Pass", "Sat 5 Dec, 7:30pm", "Test Kitchen Two: “Too far for me”",
      "Food: Halal", "Allergies: Nuts", "KSh 2,500", "Westlands", "Test Kitchen Three", "2 photos in the album", "KSh 1,500, not paid yet", "We never asked for them"]) expect(html).toContain(w);
  });
  it("on an \"I decide\" plan: what they typed, as letters, and what our safety desk would keep", () => {
    const html = view(bare({ iDecide: true, typed: "<b>Eat first</b> https://evil.example" }));
    expect(html).toContain("&lt;b&gt;Eat first&lt;/b&gt; https://evil.example");
    expect(html).not.toContain("href=\"https://evil.example");
    expect(html).toContain("If the organiser reported something you typed, our safety desk keeps its copy for 3 years from the report.");
    expect(view(full())).not.toContain("safety desk");
  });
  it("leaves out what there is none of", () => {
    expect(rows(bare()).map((r) => r.label)).toEqual(["Name", "Answer", "Phone, email, notifications"]);
  });
  it("says what goes, what stays and that it can't be undone before anything can be tapped to delete", () => {
    const html = view(full());
    const button = html.indexOf("Delete my data</button>");
    for (const w of ["What goes", "What stays", "what other people wrote", "backups", "can't be undone", "We tell nobody", "settle it with the person who paid"]) {
      expect(html.indexOf(w), w).toBeGreaterThan(-1);
      expect(html.indexOf(w), w).toBeLessThan(button);
    }
    expect(html).not.toContain("Yes, delete my data");
    expect(view(full(), true)).toContain("Yes, delete my data");
    expect(view(full(), true)).toContain("Keep it");
  });
  it("a chosen place, a name the organiser typed and a plan that is over each change the words", () => {
    expect(view(full())).not.toContain("because the group chose it");
    expect(view(full({ suggestions: [{ place: "Test Kitchen Three", start: null, chosen: true }] }))).toContain("because the group chose it");
    const named = view(bare({ nameFromOrganiser: true }));
    expect(named).toContain("The name the organiser typed for you");
    expect(named).not.toContain("You leave the plan");
    expect(view(bare())).toContain("You leave the plan");
    expect(view(bare({ plan: { title: null, status: "happened" } }))).not.toContain("You leave the plan");
    expect(view(bare())).not.toContain("part of the bill");
    expect(renderToStaticMarkup(React.createElement(DeletedNote, { nameStays: true }))).toContain("still on their list");
    expect(renderToStaticMarkup(React.createElement(DeletedNote, { nameStays: false }))).not.toContain("still on their list");
  });
  it("a cancelled bill is listed as cancelled, never as money owed (pwfix M2)", () => {
    const bill = (amountMinor: number, state: "owed" | "marked_paid" | "confirmed" | "waived", cancelled = true) => ({ amountMinor, currency: "KES" as const, state, ...(cancelled ? { cancelled } : {}) });
    const html = view(bare({ bills: [bill(275_100, "owed"), bill(500_000, "marked_paid"), bill(75_000, "owed", false)] }));
    expect(html).toContain("KSh 2,751, cancelled, nothing to pay");
    expect(html).toContain("KSh 5,000, cancelled, you said you paid");
    expect(html).toContain("KSh 750, not paid yet");
    expect(html).toContain("If you still owe it");
    const old = view(bare({ bills: [bill(275_100, "owed"), bill(500_000, "marked_paid")] }));
    expect(old).not.toContain("not paid yet");
    expect(old).not.toContain("If you still owe it");
  });
  it("the bill: a guest's own part goes, a name the organiser typed keeps it, and neither page says the other thing", () => {
    const owed = full().bills;
    const paid = [{ ...owed[0]!, state: "confirmed" as const }];
    for (const bills of [owed, paid]) {
      const light = view(bare({ bills }));
      expect(light).toContain("Everything in the list above. ");
      expect(light).toContain("Your name and amount come out of the bill message in the plan chat.");
      expect(light).not.toContain("under the name the organiser typed");
      expect(light.includes("Your part of the bill goes from Plansy too. If you still owe it")).toBe(bills === owed);

      const named = view(bare({ bills, nameFromOrganiser: true }));
      expect(named).toContain("Everything in the list above, but not the name the organiser typed or your part of the bill.");
      expect(stays(bare({ bills, nameFromOrganiser: true })).join(" ")).toContain("Your part of the bill, and whether it is paid, under the name the organiser typed.");
      expect(named).not.toContain("goes from Plansy");
      expect(named).not.toContain("come out of the bill message");
      expect(named.includes("Your part of the bill stays, under the name the organiser typed. If you still owe it")).toBe(bills === owed);
    }
    for (const nameFromOrganiser of [false, true]) {
      const none = bare({ nameFromOrganiser });
      expect(view(none)).not.toContain("bill");
      expect(stays(none).join(" ")).not.toContain("bill");
    }
    expect(view(bare({ nameFromOrganiser: true }))).toContain("but not the name the organiser typed.");
    const note = (billStays: boolean) => renderToStaticMarkup(React.createElement(DeletedNote, { nameStays: true, billStays }));
    expect(note(true)).toContain("still on their list, with its part of the bill.");
    expect(note(false)).toContain("still on their list.");
  });
  it("the page's shape check takes what the API's contract says it sends, and nothing broken", () => {
    expect(isMyData(routes.getGuestMyData.response.parse(full()))).toBe(true);
    expect(isMyData(routes.getGuestMyData.response.parse(bare()))).toBe(true);
    for (const bad of [null, {}, { ...full(), votes: null }, { ...full(), needs: {} }]) expect(isMyData(bad)).toBe(false);
  });
});

describe("the page and the route", () => {
  const sent: Array<{ url: string; init: RequestInit }> = [];
  const answers = (status: number, body: unknown) =>
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { sent.push({ url, init }); return Response.json(body, { status }); }));
  const ctx = { params: Promise.resolve({ code: CODE }) };
  const post = (body: unknown = { confirm: "DELETE" }, headers: Record<string, string> = {}) =>
    POST(new Request("http://site.test/x", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), ctx);
  const page = async () => clean(renderToStaticMarkup(await GuestMyDataPage(ctx)));
  const err = (code: string) => ({ error: { code, message: "x" } });

  beforeEach(() => {
    sent.length = 0;
    h.jar.clear();
    h.jar.set(`pgt_${CODE}`, TOKEN);
    vi.stubEnv("GUEST_PLAN_MOCK", "0");
    vi.stubEnv("API_URL", "http://api.test");
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("the page reads with this browser's own token, and never puts it in the page", async () => {
    answers(200, full());
    const html = await page();
    expect(html).toContain("Zuri");
    expect(html).not.toContain(TOKEN);
    expect(sent[0]!.url).toBe(`http://api.test/guest/plans/${CODE}/my-data`);
    expect((sent[0]!.init.headers as Record<string, string>)["x-guest-token"]).toBe(TOKEN);
  });
  it("the link alone, or a cookie that cannot be a token: no call and no plan data", async () => {
    answers(200, full());
    for (const jar of [null, "<script>"]) {
      h.jar.clear();
      if (jar) h.jar.set(`pgt_${CODE}`, jar);
      expect(await page()).toContain("Nothing of yours to show here");
      expect((await post()).status).toBe(401);
    }
    expect(sent).toHaveLength(0);
  });
  it("an ended session and an ended link say so; an outage does not pretend the data is gone", async () => {
    answers(401, err("guest_token_invalid"));
    expect(await page()).toContain("Nothing of yours to show here");
    answers(404, err("link_gone"));
    expect(await page()).toContain("Nothing of yours to show here");
    answers(500, err("internal"));
    expect(await page()).toContain("can't open this right now");
  });
  it("deletes once, forgets the cookie, and a second tap is told there is nothing left", async () => {
    answers(200, { deleted: true, nameStays: false });
    const r = await post();
    expect(await r.json()).toEqual({ deleted: true, nameStays: false });
    expect(sent[0]!.url).toBe(`http://api.test/guest/plans/${CODE}/my-data/delete`);
    expect(JSON.parse(sent[0]!.init.body as string)).toEqual({ confirm: "DELETE" });
    expect(h.jar.size).toBe(0);
    expect((await post()).status).toBe(401);
    expect(sent).toHaveLength(1);
  });
  it("keeps the cookie when the delete failed, so it can be tried again", async () => {
    answers(503, err("unavailable"));
    expect((await post()).status).toBe(503);
    expect(h.jar.get(`pgt_${CODE}`)).toBe(TOKEN);
    // The first answer got lost and the API no longer knows the token: the cookie opens nothing, so it goes.
    answers(401, err("guest_token_invalid"));
    expect((await post()).status).toBe(401);
    expect(h.jar.size).toBe(0);
  });
  it("refuses another site, a missing confirm and a form post, before any call", async () => {
    answers(200, { deleted: true, nameStays: false });
    expect((await post({ confirm: "DELETE" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await post({})).status).toBe(400);
    expect((await post({ confirm: "DELETE" }, { "content-type": "text/plain" })).status).toBe(400);
    expect(sent).toHaveLength(0);
    expect(h.jar.size).toBe(1);
  });
  it("the browser's call: deleted, nothing left, and a failure with words", async () => {
    answers(200, { deleted: true, nameStays: true });
    expect(await sendDelete(CODE)).toEqual({ kind: "deleted", nameStays: true });
    answers(401, err("guest_token_invalid"));
    expect(await sendDelete(CODE)).toEqual({ kind: "none" });
    answers(503, { error: { code: "unavailable", message: "Try again." } });
    expect(await sendDelete(CODE)).toEqual({ kind: "error", message: "Try again." });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await sendDelete(CODE)).toMatchObject({ kind: "error" });
  });
});
