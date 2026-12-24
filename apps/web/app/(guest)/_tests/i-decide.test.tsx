/** plan/25 "I decide": the guest's page, this site's guest routes, and the words on the picture. */
import { inflateSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GUEST_JOINS_PER_HOUR, IDECIDE_WALLPAPERS, type GuestIDecide } from "@tonightly/contracts";

const h = vi.hoisted(() => ({ jar: new Map<string, string>() }));
// The bill panel loads itself in a browser; here it only has to be on the page or not.
vi.mock("../_components/guest/SquareUp", () => ({ GuestSquareUpSection: () => <div data-testid="square-up" /> }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (h.jar.has(n) ? { name: n, value: h.jar.get(n)! } : undefined),
    set: (n: string, v: string) => { h.jar.set(n, v); },
    delete: (n: string) => { h.jar.delete(n); },
  }),
  headers: async () => new Headers(),
}));

import { IDecideGuest, IDecideView, type IDecideCardData, type SuggestForm } from "../_components/guest/IDecideGuest";
import { POST, PUT } from "../guest-api/[code]/[action]/route";
import { GET } from "../guest-api/[code]/route";
import { apiBackend } from "../_lib/guest/backend";
import { isGuestCard } from "../_lib/guest/contract";
import { guestPlanMetadata } from "../_lib/guest/metadata";
import { mockBackend, resetMock, setMockStatus } from "../_lib/guest/mock";
import { drawable, iDecideCard } from "../_og/i-decide-card";
import { askedBy, fitHeadline, lineWidth, shareText, TEXT_WIDTH, wrap } from "../_og/i-decide-text";
import { smallPng } from "../_og/small-png";

const CODE = "ASKGROUP1";
const ctx = (action = "") => ({ params: Promise.resolve({ code: CODE, action }) });
const req = (method: string, body?: unknown) => new Request("http://x.test/guest-api", { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const read = async (r: Response) => ({ status: r.status, ...((await r.json()) as { card?: IDecideCardData; error?: { code: string; message: string } }) });

beforeEach(() => {
  vi.stubEnv("GUEST_PLAN_MOCK", "1");
  vi.stubEnv("TONIGHTLY_ENV", "test");
  h.jar.clear();
  resetMock();
});

const facts = (over: Partial<GuestIDecide> = {}): GuestIDecide => ({
  phase: "asking", rev: 1, place: { name: "Mlima Rooftop", area: "Westlands", kind: "place" }, start: "2026-12-25T16:00:00Z", end: "2026-12-25T19:00:00Z", timeZone: "Africa/Nairobi",
  timeFixed: false, wallpaper: "night-dinner", inCount: 3, inBeforeChange: 0, changed: null, askAgain: false, full: false, mySuggestion: null, ...over,
});
const card = (over: Partial<GuestIDecide> = {}, c: Partial<IDecideCardData> = {}): IDecideCardData => ({
  planId: "p", status: "voting", mode: "simple", shape: "pick_place", title: "Dinner", area: "Westlands", date: "2026-12-25", window: null, cutoff: null, organiser: "Amani", inCount: 3,
  options: [], winner: null, you: null, names: null, plusGuests: 0, iDecide: facts(over), ...c,
});
const nothing = () => undefined;
const page = (c: IDecideCardData, form: Partial<SuggestForm> = {}) =>
  renderToStaticMarkup(<IDecideView card={c} busy={false} error={null} notice={null} name="" form={{ open: "no", day: "2026-12-25", time: "19:00", query: "", spots: null, text: "", ...form }}
    code={CODE} onCard={nothing} onWords={nothing} onDeleteWords={nothing} onAnswer={nothing} onForm={nothing} onFind={nothing} onSuggest={nothing} onName={nothing} onSaveName={nothing} />);
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const button = (html: string, label: string) => (html.match(/<button[^>]*>.*?<\/button>/g) ?? []).find((b) => words(b) === label);

describe("the guest's page", () => {
  it("asks the question, with Yes, No and Suggest, and never a vote", () => {
    const t = words(page(card()));
    for (const s of ["Who wants to go to Mlima Rooftop at 7pm?", "Fri 25 Dec · Westlands", "Amani is asking", "3 are in.", "Yes", "No", "Suggest something else", "Amani decides"]) expect(t).toContain(s);
    expect(t).not.toMatch(/\bvote|pick|pitch/i);
  });
  it("says when the place is closed then, and only while there is still something to answer", () => {
    expect(words(page(card({ closed: "all" })))).toContain("Mlima Rooftop is closed at that time, by the hours we have. Amani decides.");
    expect(words(page(card({ closed: "part", phase: "on" })))).toContain("Mlima Rooftop is closed for part of that time, by the hours we have.");
    expect(words(page(card()))).not.toContain("is closed");
    for (const phase of ["off", "over"] as const) expect(words(page(card({ closed: "all", phase })))).not.toContain("is closed at");
    expect(isGuestCard(card({ closed: "all" }))).toBe(true);
    expect(isGuestCard({ ...card(), iDecide: { ...facts(), closed: "maybe" } })).toBe(false);
  });
  it("does not name an organiser who did not agree", () => {
    const t = words(page(card({}, { organiser: null })));
    expect(t).not.toContain("is asking");
    expect(t).toContain("The organiser decides.");
  });
  it("after a change, asks again and keeps the old yes apart", () => {
    const html = page(card({ changed: "time", askAgain: true, inCount: 1, inBeforeChange: 2 }, { you: { firstName: "Baraka", state: "in" }, names: ["Amani", "Baraka"] }));
    expect(words(html)).toContain("The time changed after you answered. Can you make it?");
    expect(words(html)).toContain("1 is in. 2 said yes before the time changed.");
    expect(button(html, "Yes")).toContain('aria-pressed="false"');
    expect(words(html)).not.toContain("Who's in");
  });
  it("full: Yes is off and says why, No works; someone already in can still say yes", () => {
    const html = page(card({ full: true }));
    expect(words(html)).toContain("This plan is full");
    expect(button(html, "Yes")).toContain("disabled");
    expect(button(html, "No")).not.toContain("disabled");
    expect(button(page(card({ full: true, askAgain: true }, { you: { firstName: "B", state: "in" } })), "Yes")).not.toContain("disabled");
  });
  it("on: yes and no stay open, suggestions close", () => {
    const t = words(page(card({ phase: "on" }, { status: "locked" })));
    expect(t).toContain("It's on: Mlima Rooftop at 7pm");
    expect(t).toContain("Can you make it?");
    expect(t).not.toContain("Suggest");
  });
  it("off and over: says so, with no button to answer", () => {
    for (const [phase, line] of [["off", "Amani called it off."], ["over", "This one is over"]] as const) {
      const html = page(card({ phase }, { status: phase === "off" ? "cancelled" : "voting", you: { firstName: "B", state: "in" } }));
      expect(words(html)).toContain(line);
      expect(html).not.toContain("<button");
    }
  });
  it("an event takes only another place; a time is a day and a clock, never words", () => {
    const ev = page(card({ timeFixed: true, place: { name: "Taarab Live", area: null, kind: "event" } }), { open: "place" });
    expect(words(ev)).toContain("The event sets the time");
    expect(ev).not.toContain('type="time"');
    const time = page(card(), { open: "time" });
    expect(time).toContain('type="date"');
    expect(time).not.toContain("<textarea");
  });
  it("keeps the bill on the link after the plan's time, for a guest of a plan that was on", () => {
    const bill = (c: IDecideCardData) => renderToStaticMarkup(<IDecideGuest code={CODE} initial={c} />).includes('data-testid="square-up"');
    const you = { firstName: "Baraka", state: "in" as const };
    for (const status of ["locked", "booking", "booked"] as const) {
      expect(bill(card({ phase: "over" }, { status, you }))).toBe(true);
      expect(bill(card({ phase: "on" }, { status, you }))).toBe(true);
      expect(bill(card({ phase: "over" }, { status }))).toBe(false);
    }
    expect(bill(card({ phase: "asking" }, { you }))).toBe(false);
    expect(bill(card({ phase: "over" }, { status: "voting", you }))).toBe(false);
    expect(bill(card({ phase: "off" }, { status: "cancelled", you }))).toBe(false);
  });
  it("draws the bill inside the page itself, and says answers are closed instead of nothing left to do", () => {
    const you = { firstName: "Baraka", state: "in" as const };
    const html = renderToStaticMarkup(<IDecideGuest code={CODE} initial={card({ phase: "over" }, { status: "locked", you })} />);
    expect(html.match(/class="pg"/g)).toHaveLength(1);
    expect(words(html)).toContain("This one is over. Answers are closed.");
    expect(words(html)).not.toContain("nothing left to answer");
    expect(words(page(card({ phase: "over" })))).toContain("This one is over, so there's nothing left to answer.");
  });
  it("leaves room for the logo above a very long name on a phone", () => {
    const css = readFileSync(join(import.meta.dirname, "../_styles/guest-v2.css"), "utf8");
    expect(css).toMatch(/@media \(max-width: 39\.99rem\) \{ \.pg-hero--ask \{ padding-top: 56px; \} \}/);
  });
  it("says who a name is for", () => {
    const you = { firstName: "Guest", state: "out" as const };
    expect(page(card({}, { you }))).toContain("So Amani knows it&#x27;s you");
    expect(page(card({}, { you, organiser: null }))).toContain("So the organiser knows it&#x27;s you");
  });
  it("who's in counts those it may not name", () => {
    expect(words(page(card({}, { organiser: null, you: { firstName: "B", state: "in" }, names: ["Baraka", "Neema"] })))).toContain("Baraka, Neema and 1 more");
  });
});

const mineIs = (mine: string | null, over: Partial<GuestIDecide> = {}, left = 4, open = true) => card({ words: { open, left, mine }, ...over }, { you: { firstName: "Baraka", state: "invited" } });
const HOSTILE = ["<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "https://evil.example/pay", "+254 700 000 000", "a@evil.example", "[tap](javascript:alert(1))", "<a href='https://evil.example'>x</a>"];

describe("in your own words", () => {
  it("is offered beside the time and the place, and says before typing who sees it, for how long, and what not to type", () => {
    const html = page(mineIs(null), { open: "words" });
    for (const k of ["Another time", "Another place", "In your own words"]) expect(button(html, k)).toBeDefined();
    const t = words(html);
    for (const s of ["Amani sees this, with your first name or", "Other people on the plan don't.", "deleted 30 days after the plan's date", "our safety desk keeps a copy for 3 years", "Please do not add phone numbers or private details."]) expect(t).toContain(s);
    expect(html.indexOf("Please do not add")).toBeLessThan(html.indexOf("<textarea"));
    expect(words(page(card({ words: { open: true, left: 5, mine: null } }, { organiser: null }), { open: "words" }))).toContain("The organiser sees this");
  });
  it("counts as the API does, and stops at nothing and at 141", () => {
    const send = (text: string) => { const html = page(mineIs(null), { open: "words", text }); return [words(html).match(/\d+ of 140|\d+ too many/)![0], button(html, "Send my suggestion")!.includes("disabled")]; };
    expect(send("")).toEqual(["0 of 140", true]);
    expect(send(" \u200B\n ")).toEqual(["0 of 140", true]);
    expect(send("  hello\n there ")).toEqual(["11 of 140", false]);
    expect(send("🍕".repeat(140))).toEqual(["140 of 140", false]);
    expect(send("a".repeat(141))).toEqual(["1 too many", true]);
  });
  it("shows hostile text as the letters typed: no tag, no link", () => {
    for (const text of HOSTILE) for (const html of [page(mineIs(text)), page(mineIs(text, { phase: "on" }, 4, false))]) {
      const shown = /data-testid="my-words">([^<]*)<\/p>/.exec(html)![1]!;
      expect(shown.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#x27;/g, "'").replace(/&amp;/g, "&")).toBe(text);
      expect(html).not.toMatch(/<script|<img|evil\.example"|href="(tel|mailto|javascript)/);
    }
  });
  it("can be edited and deleted while asking, deleted at any later time, and says when five are used", () => {
    const html = page(mineIs("Eat first?"));
    for (const k of ["Edit", "Delete", "Suggest something else instead"]) expect(button(html, k)).toBeDefined();
    expect(page(mineIs("Eat first?"), { open: "words", text: "Eat first?" })).toContain("You can type 4 more on this plan.");
    expect(words(page(mineIs(null, {}, 0), { open: "words" }))).toContain("You have typed 5 suggestions on this plan, and that is the most.");
    expect(button(page(mineIs("Eat first?", {}, 0)), "Edit")).toBeUndefined();
    for (const phase of ["on", "off", "over"] as const) expect(button(page(mineIs("Eat first?", { phase }, 4, false)), "Delete my suggestion")).toBeDefined();
    const after = renderToStaticMarkup(<IDecideGuest code={CODE} initial={{ ...mineIs("Eat first?", { phase: "over" }, 4, false), status: "happened" }} />);
    expect(button(after, "Delete my suggestion")).toBeDefined();
  });
  it("is not offered when the switch for typed words is off or the API does not have it", () => {
    for (const c of [card(), card({ words: { open: false, left: 5, mine: null } })]) {
      const html = page(c, { open: "time" });
      expect(html).not.toContain("own words");
      expect(button(html, "Another place")).toBeDefined();
    }
  });
  it("a phone makes no link of a number or an address in it", async () => {
    expect((await guestPlanMetadata(CODE, `/p/${CODE}`)).formatDetection).toEqual({ telephone: false, date: false, address: false, email: false, url: false });
  });
  it("goes through this site's own route, is replaced by a later one, and never reaches the link preview", async () => {
    expect((await read(await POST(req("POST", { text: "x" }), ctx("words")))).status).toBe(401);
    await POST(req("POST", { state: "out", rev: 1 }), ctx("join"));
    expect((await read(await POST(req("POST", { text: 5 }), ctx("words")))).status).toBe(400);
    expect((await read(await POST(req("POST", { text: "a".repeat(141) }), ctx("words")))).status).toBe(400);
    expect((await read(await POST(req("POST", { text: " Marker  mango " }), ctx("words")))).card!.iDecide.words).toEqual({ open: true, left: 4, mine: "Marker mango" });
    expect(JSON.stringify([await guestPlanMetadata(CODE, `/p/${CODE}`), await guestPlanMetadata(CODE, `/p/${CODE}/u/7`), await mockBackend().card(CODE, null)])).not.toContain("Marker");
    expect((await read(await POST(req("POST", { placeId: "p-pepper" }), ctx("suggest")))).card!.iDecide.words!.mine).toBeNull();
    await POST(req("POST", { text: "Again" }), ctx("words"));
    expect((await read(await POST(req("POST", {}), ctx("delete-words")))).card!.iDecide.words).toEqual({ open: true, left: 3, mine: null });
  });
  it("sends the API the text and nothing else, and passes on when to try again after 20 joins in an hour", async () => {
    const sent: unknown[] = [];
    const say = "Many people joined this plan in the last hour. Try again in 12 minutes.";
    const f = (async (url: string, init: RequestInit) => { sent.push([url.split("/guest/plans/")[1], init.method, init.body === undefined ? null : JSON.parse(String(init.body))]); return Response.json({ error: { code: "rate_limited", message: say } }, { status: 429 }); }) as unknown as typeof fetch;
    const be = apiBackend(f);
    await be.sayWords(CODE, "t", "Hi");
    await be.deleteWords(CODE, "t");
    expect(sent).toEqual([[`${CODE}/words`, "POST", { text: "Hi" }], [`${CODE}/words`, "DELETE", null]]);
    // Both kinds of plan: an "I decide" answer, and a plain join.
    expect(await be.join(CODE, null, { state: "in", rev: 1 })).toMatchObject({ ok: false, message: say });
    expect(await be.join(CODE, "Neema")).toMatchObject({ ok: false, message: say });
    expect(GUEST_JOINS_PER_HOUR).toBe(20);
  });
});

describe("this site's guest routes", () => {
  it("the first tap joins with the answer; No is never counted as in", async () => {
    const r = await read(await POST(req("POST", { state: "out", rev: 1, firstName: "Neema" }), ctx("join")));
    expect(r.card).toMatchObject({ you: { firstName: "Neema", state: "out" }, iDecide: { inCount: 1 } });
    expect(isGuestCard(r.card)).toBe(true);
    // The same browser again: an answer, not a second guest.
    expect((await read(await POST(req("POST", { state: "in", rev: 1 }), ctx("join")))).card).toMatchObject({ you: { firstName: "Neema", state: "in" }, iDecide: { inCount: 2 } });
  });
  it("an answer to an older question is refused with the reason", async () => {
    expect(await read(await POST(req("POST", { state: "in", rev: 0 }), ctx("join")))).toMatchObject({ status: 409, error: { message: expect.stringContaining("has just changed") } });
    await POST(req("POST", { state: "invited", rev: 1 }), ctx("join"));
    expect((await read(await PUT(req("PUT", { state: "in", rev: 0 }), ctx("answer")))).status).toBe(409);
  });
  it("a suggestion is a day and time or a place; anything else is refused here", async () => {
    expect((await read(await POST(req("POST", { placeId: "p-pepper" }), ctx("suggest")))).status).toBe(401);
    await POST(req("POST", { state: "invited", rev: 1 }), ctx("join"));
    for (const body of [{}, { text: "somewhere nicer" }, { when: { day: "Friday", time: "8" } }, { when: { day: "2026-12-25", time: "20:00" }, placeId: "p-pepper" }]) expect((await read(await POST(req("POST", body), ctx("suggest")))).status).toBe(400);
    expect((await read(await POST(req("POST", { placeId: "p-pepper" }), ctx("suggest")))).card?.iDecide.mySuggestion?.placeName).toBe("Pepper Court");
    expect((await read(await POST(req("POST", { when: { day: "2026-12-25", time: "20:00" } }), ctx("suggest")))).card?.iDecide.mySuggestion).toMatchObject({ start: "2026-12-25T17:00:00.000Z", placeName: null });
  });
  it("a cancelled plan is still read", async () => {
    setMockStatus(CODE, "cancelled");
    expect((await read(await GET(req("GET"), ctx()))).card?.iDecide.phase).toBe("off");
  });
  it("sends the API what it asks for, and passes its reason on", async () => {
    const sent: unknown[] = [];
    const f = (async (url: string, init: RequestInit) => { sent.push([url.split("/guest/plans/")[1], init.method, JSON.parse(String(init.body))]); return Response.json({ error: { code: "conflict", message: "The time has just changed." } }, { status: 409 }); }) as unknown as typeof fetch;
    const be = apiBackend(f);
    expect(await be.join(CODE, null, { state: "in", rev: 3 })).toMatchObject({ ok: false, message: "The time has just changed." });
    await be.answer(CODE, "t", "out", 3);
    await be.suggest(CODE, "t", { placeId: "x" });
    await be.answer(CODE, "t", "out");
    expect(sent).toEqual([[`${CODE}/join`, "POST", { state: "in", rev: 3 }], [`${CODE}/answer`, "PUT", { state: "out", rev: 3 }], [`${CODE}/suggest`, "POST", { placeId: "x" }], [`${CODE}/answer`, "PUT", { state: "out" }]]);
  });
});

describe("the link's title and picture", () => {
  it("each update has its own address, and neither names the organiser in the text", async () => {
    const plain = await guestPlanMetadata(CODE, `/p/${CODE}`);
    const update = await guestPlanMetadata(CODE, `/p/${CODE}/u/7`);
    expect(plain.openGraph?.title).toBe("Who wants to go to Mlima Rooftop at 7pm?");
    expect([plain.openGraph?.url, update.openGraph?.url]).toEqual([`/p/${CODE}`, `/p/${CODE}/u/7`]);
    expect(JSON.stringify([plain, update])).not.toContain("Amani");
  });
  it("says only what is still possible", () => {
    expect(shareText(facts()).description).toBe("Fri 25 Dec. Say yes, no, or suggest something. No app needed.");
    expect(shareText(facts({ phase: "on" })).description).not.toContain("suggest");
    expect(shareText(facts({ phase: "off" })).description).toBe("Fri 25 Dec.");
  });
  it("names the organiser only while asking and only when the card carries a name", () => {
    expect(askedBy(facts(), "Amani")).toBe("Amani is asking");
    expect(askedBy(facts(), null)).toBeNull();
    expect(askedBy(facts({ phase: "on" }), "Amani")).toBeNull();
  });
  it("any name fits: every line inside the picture, at a size that reads in a chat, with the time kept", async () => {
    const names = ["Kiko", "Mlima Rooftop", "The Original Grandmother's Kitchen, Garden Terrace and Wood-Fired Grill House at Riverside Lane, Upper Floor", "W".repeat(120), "Café Ñandú São Tomé", "レストラン".repeat(12), "a ".repeat(70).trim(), "Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch Tea Room"];
    for (const name of names) for (const phase of ["asking", "on", "off", "over"] as const) {
      const { size, lines } = fitHeadline(facts({ phase, place: { name, area: null, kind: "place" } }));
      expect(size).toBeGreaterThanOrEqual(72);
      expect(lines.length * size * 1.06).toBeLessThanOrEqual(385);
      for (const l of lines) expect(lineWidth(l, size)).toBeLessThanOrEqual(TEXT_WIDTH);
      expect(lines.join(" ")).toContain("at\u00a07pm");
    }
  });
  it("wraps at spaces and breaks only a word that is longer than a line", () => {
    expect(wrap("one two three", 100, lineWidth("one two", 100) + 1)).toEqual(["one two", "three"]);
    expect(wrap("WWWWWW", 100, lineWidth("WWW", 100) + 1)).toEqual(["WWW", "WWW"]);
  });
  it("has a drawing for each wallpaper, small, ours alone, and with nothing loaded from elsewhere", () => {
    for (const w of IDECIDE_WALLPAPERS) {
      const svg = readFileSync(join(import.meta.dirname, "../../../public/i-decide", `${w}.svg`), "utf8");
      expect(svg).toContain('viewBox="0 0 1200 630"');
      expect(svg.length).toBeLessThan(12_000);
      expect(svg).not.toMatch(/<image|<script|href=|url\(/);
      expect(svg).not.toMatch(/bar\b|wine|beer|cocktail/i);
    }
  });
  it("makes the file smaller without moving a pixel of a flat picture, and leaves what it cannot read", async () => {
    const { ImageResponse } = await import("next/og");
    const big = Buffer.from(await new ImageResponse(<div style={{ width: "100%", height: "100%", display: "flex", background: "#2457F5" }}><div style={{ width: 50, height: 40, background: "#FFB547" }} /></div>, { width: 100, height: 60 }).arrayBuffer());
    const small = smallPng(big);
    expect(small.length).toBeLessThan(big.length);
    expect(small[25]).toBe(3);
    const at = small.indexOf("PLTE") + 4, idat = small.indexOf("IDAT");
    const px = inflateSync(small.subarray(idat + 4, idat + 4 + small.readUInt32BE(idat - 4)));
    const colour = (x: number, y: number) => small.subarray(at + px[y * 101 + 1 + x]! * 3, at + px[y * 101 + 1 + x]! * 3 + 3).toString("hex");
    expect([colour(5, 5), colour(49, 39), colour(50, 5), colour(99, 59)]).toEqual(["ffb547", "ffb547", "2457f5", "2457f5"]);
    const other = Buffer.from("not a png at all, and long enough to look at");
    expect(smallPng(other)).toBe(other);
  });
  it("still draws a picture when a name is in a script the drawing cannot set", async () => {
    const arabic = "\u0645\u0637\u0639\u0645 \u0627\u0644\u0646\u064a\u0644";
    for (const [name, organiser] of [[arabic, "Amani"], [arabic, arabic], ["Mlima Rooftop", arabic]] as const) {
      const res = await iDecideCard(facts({ place: { name, area: null, kind: "place" } }), organiser);
      expect(res.status).toBe(200);
      const png = Buffer.from(await res.arrayBuffer());
      expect(png.subarray(1, 4).toString()).toBe("PNG");
      expect(png.length).toBeGreaterThan(1000);
    }
  }, 30_000);
  it("keeps the place's name when only the organiser's name cannot be drawn", async () => {
    const bytes = async (f: GuestIDecide, who: string | null) => Buffer.from(await (await iDecideCard(f, who)).arrayBuffer());
    const alone = await bytes(facts(), null);
    // Arabic that the library cannot set: the organiser goes, not the place.
    const placeless = await bytes(facts({ place: { name: null, area: null, kind: "place" } }), null);
    expect((await bytes(facts(), "\u0645\u0637\u0639\u0645 \u0627\u0644\u0646\u064a\u0644")).equals(placeless)).toBe(false);
    expect((await bytes(facts(), "\u12a0\u1260\u1260")).equals(alone)).toBe(true);
    // And a place's name that would be empty boxes is left out.
    const unnamed = await bytes(facts({ place: { name: null, area: null, kind: "place" } }), "Amani");
    expect((await bytes(facts({ place: { name: "\u12a0\u12f2\u1235 \u12a0\u1260\u1263", area: null, kind: "place" } }), "Amani")).equals(unnamed)).toBe(true);
    expect(unnamed.equals(alone)).toBe(false);
  }, 30_000);
  it("knows which names it has no letters for", () => {
    for (const n of ["Mlima Rooftop", "Café Ñandú 24/7 & Co. 🎉", "\u5bff\u53f8", "\u041c\u043e\u0441\u043a\u0432\u0430"]) expect(drawable(n)).toBe(n);
    for (const n of ["\u12a0\u12f2\u1235", "Cafe \u12a0\u12f2\u1235", "\u10d7\u10d1\u10d8\u10da\u10d8\u10e1\u10d8"]) expect(drawable(n)).toBeNull();
    // These have type, but the library draws them wrong: Hebrew back to front, Arabic unjoined, and in
    // Devanagari, Bengali, Tamil, Telugu, Kannada, Malayalam and Thai the marks land in the wrong place.
    for (const n of [
      "\u05e9\u05dc\u05d5\u05dd", "Cafe \u05e9\u05dc\u05d5\u05dd", "\u0646\u064a\u0644", "\u0939\u093f\u0928\u094d\u0926\u0940", "\u09ac\u09be\u0982\u09b2\u09be", "\u0ba4\u0bae\u0bbf\u0bb4\u0bcd",
      "\u0c24\u0c46\u0c32\u0c41\u0c17\u0c41", "\u0c95\u0ca8\u0ccd\u0ca8\u0ca1", "\u0d15\u0d47\u0d30\u0d33\u0d02", "\u0e17\u0e35\u0e48\u0e19\u0e35\u0e48",
    ]) expect(drawable(n)).toBeNull();
    expect(drawable(null)).toBeNull();
  });
  it("the mock's card passes the page's own check", async () => {
    const c = await mockBackend().card(CODE, null);
    expect(c.ok && isGuestCard(c.value)).toBe(true);
    expect(isGuestCard({ ...card(), iDecide: { ...facts(), wallpaper: "x);evil" } })).toBe(false);
  });
});
