/**
 * pt4: during the friends' test nothing may reach a real venue. This file is the list of every way out.
 * Three nets catch a new one: a new contact or link field in any answer, a new route that could book or
 * contact, and a new file that can send or link out. Each fails here until someone says how it is guarded.
 * No database. The writes and the whole journey are tried in test/integration/pt4-venue-guard.test.ts.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { routes, TEST_NO_BOOKING, isMadeUpVenueName, type RouteDef } from "@tonightly/contracts";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { fakePhone, isFakePhone } from "../../../packages/fixtures/src/phones";
import { loadConfig as loadGatewayConfig } from "../../../services/whatsapp/src/config";
import { extraRouteTables } from "../src/app";
import { loadConfig, realSendersIn, TESTER_CODES_AND_SENDER } from "../src/config";
import type { Deps } from "../src/deps";
import { CONTACT_ACTIONS, CONTACT_KEYS, guardAnswer, isMadeUpContact, LINK_LISTS, MESSAGE_KEYS, SOURCE_LISTS, VENUE_NUDGES, venueOutlet, withoutRealVenues } from "../src/lib/venue-guard";
import { loadWhatsappConfig } from "../src/modules/whatsapp/config";
import { WA_TEST_KEYS } from "./wa-keys";
import { whatsappRoutes } from "../src/modules/whatsapp/contract";
import { FakeGraph, FetchTransport } from "../src/modules/whatsapp/lib";
import { WhatsappRuntime } from "../src/modules/whatsapp/runtime";

const ROOT = resolve(import.meta.dirname, "../../..");
const REAL_PHONE = "+254 712 345 678";
const MADE_UP_PHONE = fakePhone("venue", 7);
const REAL = "11111111-1111-4111-8111-111111111111";
const DEMO = "22222222-2222-4222-8222-222222222222";
const REAL_EVENT = "33333333-3333-4333-8333-333333333333";
const DEMO_EVENT = "44444444-4444-4444-8444-444444444444";
const VERDICTS = new Map([[REAL, false], [DEMO, true], [REAL_EVENT, false], [DEMO_EVENT, true]]);
const scrub = (v: unknown, held = false) => withoutRealVenues(v, VERDICTS, held) as never;

const tables = { routes, ...extraRouteTables, whatsapp: whatsappRoutes } as unknown as Record<string, Record<string, RouteDef>>;
const allRoutes = Object.values(tables).flatMap((t) => Object.entries(t));
const isStaff = (r: RouteDef) => /^\/(staff|admin)(\/|$)/.test(r.path);

// 1. Every field that could carry a contact or a link ------------------------------------------------

/** Contact-like fields that are not a venue's, each with the reason. A new field is not here, so it fails. */
const NOT_A_VENUE: Record<string, string> = {
  "*.handle": "a Plansy person's own name in the app",
  "*.linkCode": "the code of our own plan or party link",
  "*.photoUrl": "a picture in our own storage",
  "*.uploadUrl": "a one-time upload link to our own storage",
  "photos.url": "a picture in our own storage",
  "items.url": "an activity row's place inside our own app",
  "*.numberEndsWith": "the last digits of a number; it dials nothing",
  "confirm.link": "a chat with our own number, for a venue's own staff; blanked while testers are on",
  "whatsappCode.link": "a chat with our own number, for a venue's own staff; blanked while testers are on",
  "whatsapp.chatLink": "a chat with our own number; blanked while testers are on",
  "*.joinLink": "a chat with our own number; blanked while testers are on",
  "payTo.number": "a friend's M-Pesa number they typed to be paid back; never a venue's",
  "*.sourceLink": "the link the person pasted themselves when saving",
  "result.tieMessage": "why a vote was tied, our own words",
  "$.message": "our own words on the screen",
  "advisory.message": "our own area notice", "advisories.message": "our own area notice",
  "notice.message": "our own notice to the person", "notices.message": "our own notice to the person",
};
const CONTACT_LIKE = /(phone|whatsapp|number|tel$|mail|url|link|site|web|href|instagram|facebook|tiktok|contact|message|handle)/i;

type Def = { type: string; [k: string]: unknown };
const defOf = (s: unknown): Def | undefined => (s as { _zod?: { def?: Def } } | undefined)?._zod?.def;

/** "parent.key" of every text field in a response, and every part with no fixed shape. */
function fieldsOf(schema: unknown): { text: Set<string>; loose: Set<string> } {
  const text = new Set<string>();
  const loose = new Set<string>();
  const walk = (s: unknown, path: string, seen: unknown[]): void => {
    const d = defOf(s);
    if (!d || seen.includes(s)) return;
    const next = [...seen, s];
    const go = (x: unknown, p = path) => walk(x, p, next);
    if (d.type === "object") for (const [k, v] of Object.entries(d.shape as object)) go(v, `${path.split(".").pop()}.${k}`);
    else if (d.type === "array") go(d.element);
    else if (d.type === "union") (d.options as unknown[]).forEach((o) => go(o));
    else if (d.type === "record") go(d.valueType);
    else if (d.type === "pipe") go(d.out);
    else if (d.type === "lazy") go((d.getter as () => unknown)());
    else if (d.type === "intersection") [d.left, d.right].forEach((x) => go(x));
    else if (d.innerType) go(d.innerType);
    else if (d.type === "string") text.add(path);
    else if (d.type === "any" || d.type === "unknown") loose.add(path);
  };
  walk(schema, "$", []);
  return { text, loose };
}

const guarded = (path: string) => {
  const [parent, key] = path.split(".") as [string, string];
  return CONTACT_KEYS.has(key) || CONTACT_KEYS.has(parent) || MESSAGE_KEYS.has(key) || parent === "fields" ||
    (key === "url" && (LINK_LISTS.has(parent) || SOURCE_LISTS.has(parent)));
};
const explained = (path: string) => path in NOT_A_VENUE || `*.${path.split(".")[1]}` in NOT_A_VENUE;
const unguardedFields = (schema: unknown) =>
  [...fieldsOf(schema).text].filter((p) => CONTACT_LIKE.test(p.split(".")[1] ?? "") && !guarded(p) && !explained(p));

describe("way out: a number, link or message in an answer", () => {
  it("every contact-like field of every route is guarded or explained", () => {
    const open = allRoutes.filter(([, r]) => !isStaff(r)).flatMap(([n, r]) => unguardedFields(r.response).map((f) => `${n}: ${f}`));
    expect(open, "guard this field in src/lib/venue-guard.ts, or say here why it is not a venue's").toEqual([]);
  });

  it("parts with no fixed shape are only the known ones (the guard reads them by field name)", () => {
    const loose = new Set(allRoutes.filter(([, r]) => !isStaff(r)).flatMap(([, r]) => [...fieldsOf(r.response).loose]));
    expect([...loose].sort()).toEqual(["$", "items.display", "items.parts", "items.reason", "place.hours", "results.display", "results.parts"]);
  });

  it("a new contact field does fail the list", async () => {
    const { z } = await import("zod");
    expect(unguardedFields(z.object({ place: z.object({ id: z.string(), reservationsPhone: z.string().nullable() }) }))).toEqual(["place.reservationsPhone"]);
    expect(unguardedFields(z.object({ booking: z.object({ venueLink: z.string() }) }))).toEqual(["booking.venueLink"]);
  });
});

// 2. Every route that could book or contact ------------------------------------------------------------

/** Writes near a venue. "refused": tried with a real-looking venue in the integration test. Else why it contacts nobody. */
const WRITES: Record<string, string> = {
  recordSelfBooking: "refused", approveSelfBooking: "refused", askDesk: "refused", createFreedAlert: "refused",
  draftTillyBooking: "refused", sendTillyBooking: "refused",
  answerSelfBooking: "records what the venue already said", cancelSelfBooking: "its message text is withheld for a real venue",
  undoSelfBooking: "takes back a record; no text", checkInBooking: "the group says it arrived",
  tellNameChange: "ticks off a text that is withheld for a real venue",
  setStandingApproval: "the organiser's own limits", stopStandingApproval: "the organiser's own limits",
  turnOffFreedAlert: "switches an alert off", tillyBookingSuggest: "lists made-up venues only",
  answerTillyCounter: "the agent's send (made-up venues only)", cancelTillyBooking: "the agent's send (made-up venues only)",
  keepWaitingTillyBooking: "the agent's send (made-up venues only)", withdrawTillyBooking: "the agent's send (made-up venues only)",
};
const BOOKS = /book|desk|freed|reserv|standing|waitlist|\/call|enquir|contact-venue|message-venue/i;
const nearVenue = (n: string, r: RouteDef) => r.method !== "GET" && !isStaff(r) && BOOKS.test(`${n} ${r.path}`);

describe("way out: a route that books, asks or alerts", () => {
  it("every such route is on the list", () => {
    const names = allRoutes.filter(([n, r]) => nearVenue(n, r)).map(([n]) => n);
    expect(names.filter((n) => !(n in WRITES)), "say here how this route is kept from a real venue").toEqual([]);
    expect(Object.keys(WRITES).filter((n) => !allRoutes.some(([m]) => m === n)), "gone from the API").toEqual([]);
  });

  it("the refused ones ask the guard", () => {
    const src = (f: string) => readFileSync(join(ROOT, "apps/api/src/modules", f), "utf8");
    const body = (text: string, name: string) => text.slice(text.indexOf(`${name}: `), text.indexOf("\n  }),", text.indexOf(`${name}: `)));
    expect(body(src("bookings/self/routes.ts"), "recordSelfBooking")).toContain("requireMadeUp(");
    expect(body(src("bookings/self/routes.ts"), "approveSelfBooking")).toContain("requireMadeUp(");
    expect(body(src("bookings/agent/routes.ts"), "draftTillyBooking")).toContain("requireMadeUp(");
    expect(body(src("bookings/self/desk.ts"), "askDesk")).toContain("requireMadeUp(");
    expect(body(src("alerts/routes.ts"), "createFreedAlert").match(/requireMadeUp\(/g)).toHaveLength(2);
    expect(src("bookings/agent/store.ts")).toMatch(/send: async \(b, a\) => \{\n[^\n]*pt4[^\n]*\n\s+if \(\(await venueVerdicts\(/);
  });
});

// 3. Every file that can send or link out ----------------------------------------------------------------

const API = "apps/api/src/";
/** Files with a network call, a redirect, or a link that dials or opens a chat. */
const SENDERS: Record<string, string> = {
  [`${API}lib/venue-guard.ts`]: "the guard itself",
  [`${API}lib/providers.ts`]: "our own storage",
  [`${API}modules/linkouts/index.ts`]: "redirects: the outlet lets only maps, rides and made-up links through",
  [`${API}modules/ask/runtime.ts`]: "writes the wa.me button: the outlet drops it for a real venue",
  [`${API}modules/ask/voice.ts`]: "our own storage",
  [`${API}modules/ask/reader.ts`]: "reads a page someone pasted; sends no words",
  [`${API}modules/admin/auth.ts`]: "our own sign-in",
  [`${API}modules/admin/index.ts`]: "hands the sign-in its fetch",
  [`${API}modules/system/notify.ts`]: "push, only to signed-in people; mayRemind drops one about calling a real venue",
  [`${API}modules/whatsapp/config.ts`]: "Meta's address; refuses a real sender with testers on (below)",
  [`${API}modules/whatsapp/server-main.ts`]: "our own server",
  [`${API}server-main.ts`]: "our own server",
  [`${API}server.ts`]: "our own server",
  [`${API}modules/submissions/posters.ts`]: "our own storage",
  [`${API}modules/submissions/queue.ts`]: "a list of links it refuses to keep",
  [`${API}modules/system/uploads.ts`]: "our own storage",
  [`${API}modules/whatsapp/adapters.ts`]: "our own storage",
  [`${API}modules/whatsapp/routes.ts`]: "links to our own number, blanked by the outlet",
  "services/agents/src/finder/router.ts": "reads web pages; its buttons pass the outlet",
  "services/agents/src/guardrails/cost-map.ts": "a list of paid services, in words",
  "services/agents/src/live/never-read-sites.ts": "a list of sites never read",
  "services/agents/src/live/page-reader.ts": "reads public pages; sends no words",
  "services/agents/src/live/spend-cap.ts": "counts page reads",
  "services/agents/src/live/stt.ts": "speech to text",
  "services/agents/src/live/web-search.ts": "web search",
  "services/agents/src/model/config.ts": "model set-up",
  "services/agents/src/model/http-cassette.ts": "recorded model replies",
  "services/agents/src/model/http-provider.ts": "model calls",
  "services/agents/src/model/openai-compat.ts": "model calls",
  "services/agents/src/tools/interfaces.ts": "types only",
  "services/agents/src/tools/mocks/index.ts": "stand-ins",
  "services/notify/src/channels/expo.ts": "push, only to the phones of people signed in to the app",
  "services/whatsapp/src/config.ts": "Meta's address; refuses to start with testers on",
  "services/whatsapp/src/flows/venue.ts": "a wa.me link; sent only through the transport below",
  "services/whatsapp/src/gateway.ts": "links to our own number; sent only through the transport below",
  "services/whatsapp/src/people/messages.ts": "links to our own number; sent only through the transport below",
  "services/whatsapp/src/send/transport.ts": "the only WhatsApp sender: refused with testers on (below)",
  "services/whatsapp/src/server/http.ts": "the standalone server; refuses to start with testers on",
};
const SENDS = /\bfetch\b(?!\.)|\.redirect\(|["'`](?:https:\/\/)?(?:wa\.me|api\.whatsapp)|["'`](?:tel|mailto|sms|whatsapp):|(?:from|import|require\()\s*["'](?:node:)?(?:https?|http2|tls|dgram|child_process|nodemailer|undici|axios|got|twilio|africastalking|resend)["']|graph\.facebook\.com|new WebSocket/;
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");

function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((f) => {
    const p = `${dir}/${f}`;
    if (statSync(join(ROOT, p)).isDirectory()) return /^(test|tests|node_modules|dist)$/.test(f) ? [] : files(p);
    return /\.ts$/.test(f) && !/\.(test|d)\.ts$/.test(f) ? [p] : [];
  });
}

describe("way out: a file that sends or links out", () => {
  const found = ["apps/api/src", ...["agents", "notify", "whatsapp", "payments"].map((s) => `services/${s}/src`)]
    .flatMap(files).filter((f) => SENDS.test(code(readFileSync(join(ROOT, f), "utf8"))));

  it("every such file is on the list", () => {
    expect(found.filter((f) => !(f in SENDERS)), "say here how this file is kept from a real venue").toEqual([]);
    expect(Object.keys(SENDERS).filter((f) => !found.includes(f)), "no longer sends: take it off the list").toEqual([]);
  });

  it("a new sender does fail the list", () => {
    for (const line of ['await fetch("https://api.example/send")', "import nodemailer from 'nodemailer'", "const u = `tel:${place.phone}`", 'const u = "https://wa.me/" + n', "return c.redirect(url)"])
      expect(SENDS.test(code(line)), line).toBe(true);
  });

  it("the whole API sits inside the outlet, and the streamed Ask checks each line", () => {
    const app = readFileSync(join(ROOT, API, "app.ts"), "utf8");
    expect(app.indexOf('app.use("*", venueOutlet(deps))')).toBeGreaterThan(0);
    expect(app.indexOf('app.use("*", venueOutlet(deps))')).toBeLessThan(app.indexOf("mountLinkouts(app"));
    const streams = files("apps/api/src").filter((f) => /hono\/streaming/.test(readFileSync(join(ROOT, f), "utf8")));
    expect(streams).toEqual([`${API}modules/ask/stream.ts`]);
    const ask = readFileSync(join(ROOT, streams[0]!), "utf8");
    expect(ask.match(/s\.write\(/g)).toHaveLength(1);
    expect(ask).toContain("s.write(JSON.stringify(safe)");
  });
});

describe("way out: a reminder that sends someone to the venue", () => {
  it("every reminder whose words say to call, ask or change a table is checked before it goes", () => {
    const src = readFileSync(join(ROOT, "services/notify/src/templates.ts"), "utf8");
    const parts = src.slice(src.indexOf("const ")).split(/\n {2}(?=[a-z_]+: \(c\))/).slice(1);
    expect(parts.length).toBeGreaterThan(30);
    const nudges = parts.filter((p) => /[Cc]all (them|the venue)|[Aa]sk them|final number|hand booking|say yes|table size/.test(p)).map((p) => p.slice(0, p.indexOf(":")));
    expect(nudges.sort()).toEqual([...VENUE_NUDGES].sort());
  });
});

// 4. Each way, tried -----------------------------------------------------------------------------------------

describe("each way out is refused for a real-looking venue", () => {
  const contact: Record<string, string> = {
    phone: REAL_PHONE, telephone: REAL_PHONE, whatsapp: REAL_PHONE, email: "bookings@realvenue.co.ke", website: "https://realvenue.co.ke",
    instagram: "@realvenue", facebook: "https://facebook.com/realvenue", tiktok: "https://tiktok.com/@realvenue", ticketUrl: "https://tickets.co.ke/e/1",
    bookingUrl: "https://realvenue.co.ke/book", pageUrl: "https://realvenue.co.ke/p", moreUrl: "https://www.google.com/maps/place/x",
  };

  it("tries every guarded field", () => expect([...CONTACT_KEYS].filter((k) => !(k in contact) && k !== "reviewsLink")).toEqual([]));

  it.each(Object.entries(contact))("%s", (key, value) => {
    const madeUp = key === "instagram" ? null : /phone|whatsapp/.test(key) ? MADE_UP_PHONE : key === "email" ? "hello@venue.example" : "https://venue.example/x";
    expect(scrub({ place: { id: REAL, [key]: value } })).toHaveProperty(`place.${key}`, null);
    expect(scrub({ placeId: REAL, [key]: madeUp })).toHaveProperty(key, null); // the venue must be made-up
    expect(scrub({ placeId: DEMO, [key]: value })).toHaveProperty(key, null); // and so must its contact
    expect(scrub({ [key]: madeUp })).toHaveProperty(key, null); // and we must know which venue it is
    if (madeUp) expect(scrub({ place: { id: DEMO, [key]: madeUp } })).toHaveProperty(`place.${key}`, madeUp);
  });

  it("the page says booking is not available, and offers no way to book", () => {
    expect(scrub({ place: { id: REAL, name: "Real Grill", phone: REAL_PHONE, bookingMethod: "whatsapp" } }))
      .toEqual({ place: { id: REAL, name: "Real Grill", phone: null, bookingMethod: null, bookingNote: TEST_NO_BOOKING } });
    expect(scrub({ place: { id: DEMO, phone: MADE_UP_PHONE, bookingMethod: "whatsapp" } })).toEqual({ place: { id: DEMO, phone: MADE_UP_PHONE, bookingMethod: "whatsapp" } });
  });

  it("review, post and source links", () => {
    expect(scrub({ placeId: REAL, reviewsLink: { text: "x", url: "https://www.google.com/maps", source: "Google" } })).toHaveProperty("reviewsLink", null);
    expect(scrub({ sheet: { links: [{ family: "whatsapp", url: "https://instagram.com/p/1" }] } })).toEqual({ sheet: { links: [] } });
    expect(scrub({ card: { placeId: REAL, eventId: null, sources: [{ label: "Site", url: "https://realvenue.co.ke" }] } })).toHaveProperty("card.sources", [{ label: "Site", url: `/places/${REAL}` }]);
    // Our own listing is already there under its own name: the venue's site is dropped, not renamed onto it.
    expect(scrub({ card: { placeId: REAL, sources: [{ label: "OpenStreetMap", url: `/places/${REAL}` }, { label: "Their website", url: "https://realvenue.co.ke" }] } }))
      .toHaveProperty("card.sources", [{ label: "OpenStreetMap", url: `/places/${REAL}` }]);
    expect(scrub({ activity: { id: "a", sources: [{ name: "Site", url: "https://realvenue.co.ke" }] } })).toHaveProperty("activity.sources", [{ name: "Site", url: null }]);
  });

  it("the one source of an event: the name stays, the link only for a made-up venue and a made-up link", () => {
    const event = (id: string, placeId: string, url: string | null) => scrub({ event: { id, placeId, source: { name: "Made-up Rooftop", url } } });
    const shown = (url: string | null) => ["event.source", { name: "Made-up Rooftop", url }] as const;
    expect(event(REAL_EVENT, REAL, "https://realvenue.co.ke/e/7")).toHaveProperty(...shown(null));
    expect(event(REAL_EVENT, REAL, "https://rooftop.example/e/7")).toHaveProperty(...shown(null));
    expect(event(DEMO, DEMO, "https://realvenue.co.ke/e/7")).toHaveProperty(...shown(null));
    expect(event(DEMO, DEMO, "https://rooftop.example/e/7")).toHaveProperty(...shown("https://rooftop.example/e/7"));
    expect(event(REAL_EVENT, REAL, null)).toHaveProperty(...shown(null));
  });

  it("the texts written for the organiser to send", () => {
    const t = { messageToSend: "Hi, we no longer need the table" };
    expect(scrub({ booking: { id: "b", placeId: REAL }, ...t })).toHaveProperty("messageToSend", null);
    expect(scrub({ booking: { id: "b", placeId: DEMO }, ...t })).toMatchObject(t);
    expect(scrub({ plan: { id: "p" }, ...t })).toHaveProperty("messageToSend", null);
    expect(withoutRealVenues({ plan: { id: "p" }, ...t }, new Map([["plan:p", true]]))).toMatchObject(t);
    expect(scrub({ toSend: [{ placeId: REAL, ...t }, { placeId: DEMO, ...t }] })).toEqual({ toSend: [{ placeId: DEMO, ...t }] });
    expect(scrub({ booking: { placeId: REAL, handoff: { nameChange: { name: "A", ...t } } } })).toHaveProperty("booking.handoff.nameChange", null);
    expect(scrub({ booking: { placeId: DEMO, handoff: { nameChange: { name: "A", ...t } } } })).toHaveProperty("booking.handoff.nameChange.name", "A");
  });

  it("Tilly's buttons, on places, events and live finds", () => {
    const actions = [{ kind: "plan_this" }, ...[...CONTACT_ACTIONS].map((kind) => ({ kind, url: `https://wa.me/254712345678?text=Hi` })), { kind: "save" }];
    for (const refId of [REAL, REAL_EVENT, "live:https://realvenue.co.ke"])
      expect(scrub({ type: "options", options: [{ refId, actions }] }), refId).toEqual({ type: "options", options: [{ refId, actions: [{ kind: "plan_this" }, { kind: "save" }] }] });
    const own = { kind: "message_venue", url: `https://wa.me/${MADE_UP_PHONE.slice(1)}?text=Hi` };
    expect(scrub({ options: [{ refId: DEMO, actions: [own, actions[1]] }] })).toEqual({ options: [{ refId: DEMO, actions: [own] }] });
  });

  it("a number, address or link typed into a venue's own words", () => {
    const description = `Book on ${REAL_PHONE}, 0712 345 678, hi@realvenue.co.ke or www.realvenue.co.ke. Dinner is 2,000 - 3,000, open 10:00-23:00.`;
    const out = (scrub({ place: { id: REAL, description } }) as { place: { description: string } }).place.description;
    expect(out).not.toMatch(/712|realvenue/);
    expect(out).toContain("Dinner is 2,000 - 3,000, open 10:00-23:00.");
  });

  const words = (description: string) => (scrub({ place: { id: REAL, description } }) as { place: { description: string } }).place.description;

  it.each([
    "realvenue.co.ke", "Realvenue.com/book?x=1", "bit.ly/abc123", "@realvenue", "@real.venue_254", "0712–345–678", "0712—345—678", "0712/345/678",
    "+254 712 / 345 678", "0712‑345‑678", "Box 0712345678", "P.O. Box 0712-345678",
  ])("a way to reach it in its own words is taken out: %s", (way) => {
    expect(words(`Book: ${way}, or walk in.`)).toBe("Book: [hidden in this test], or walk in.".replace("Book: ", way.startsWith("P.O. Box") ? "Book: P.O. Box " : way.startsWith("Box") ? "Book: Box " : "Book: "));
  });

  it.each([
    "P.O. Box 12345-00100, Nairobi", "PO Box 12345 - 00100", "P. O. BOX 7, Karen", "New Year 2026-12-31 19:00 to 23:00", "From 31/12/2026 19:00", "On 31.12.2026, 19.30",
    "24/7, ages 18-25", "KES 1,500/2,000", "Happy hour @ 5pm, 2 for 1 @500", "Doors @7:30pm", "Mains at 4.5 stars. Great food.Best grill, 10.30pm", "e.g. ribs vs. steak",
  ])("ordinary words stay: %s", (text) => expect(words(text)).toBe(text));

  it("a number right after a post box or a date is still taken out", () => {
    expect(words("P.O. Box 12345-00100 0712345678")).toBe("P.O. Box 12345-00100 [hidden in this test]");
    expect(words("31/12/2026 19:00 0712 345 678")).toBe("31/12/2026 19:00 [hidden in this test]");
  });

  it("any link that dials or opens a chat, wherever it is", () => {
    for (const s of ["tel:+254712345678", "sms:+254712345678", "mailto:a@realvenue.co.ke", "https://wa.me/254712345678?text=x", "https://api.whatsapp.com/send?phone=254712345678"])
      expect(scrub({ anything: [{ to: s }] }), s).toEqual({ anything: [{ to: "" }] });
    // Sharing a plan in a chat the person picks has no number in it.
    expect(scrub({ share: "https://wa.me/?text=Join" })).toEqual({ share: "https://wa.me/?text=Join" });
  });

  it("a real venue inside an answer about a made-up one stays real, and the fields search uses are read too", () => {
    expect(scrub({ place: { id: DEMO, near: [{ id: REAL, phone: REAL_PHONE }] } })).toHaveProperty("place.near.0.phone", null);
    expect(scrub({ items: [{ display: { place_id: REAL, ticket_url: "https://tickets.co.ke/1" } }] })).toHaveProperty("items.0.display.ticket_url", null);
    expect(scrub({ placeId: "55555555-5555-4555-8555-555555555555", phone: MADE_UP_PHONE }, true)).toHaveProperty("phone", null);
  });

  it("what a person typed about their own venue is left alone", () =>
    expect(scrub({ submission: { fields: { phone: REAL_PHONE } } })).toEqual({ submission: { fields: { phone: REAL_PHONE } } }));
});

describe("the outlet itself", () => {
  const down = { config: { testerCodes: true }, db: { service: async () => { throw new Error("database down"); } } } as unknown as Deps;
  const answering = (deps: Deps) => {
    const app = new Hono();
    app.onError((_e, c) => c.json({ error: "refused" }, 409));
    app.use("*", venueOutlet(deps));
    app.get("/health", (c) => c.json({ status: "down", database: "down" }, 503));
    app.get("/out/place/:id/venue_site", (c) => c.redirect("https://realvenue.co.ke/book"));
    app.get("/out/place/:id/map", (c) => c.redirect("https://www.google.com/maps/dir/?api=1"));
    app.get("/out/place/:id/made_up", (c) => c.redirect("https://venue.example/"));
    app.get("/places/:id", (c) => c.json({ place: { id: REAL, phone: REAL_PHONE } }));
    return app;
  };

  it("a refused link carries no address in its headers, also when the check itself fails", async () => {
    for (const path of ["venue_site", "made_up"]) {
      const res = await answering(down).request(`/out/place/${REAL}/${path}`);
      expect(res.status).toBe(409);
      expect(res.headers.get("location")).toBeNull();
    }
    const map = await answering(down).request(`/out/place/${REAL}/map`);
    expect(map.status).toBe(302);
    expect(map.headers.get("location")).toBe("https://www.google.com/maps/dir/?api=1");
    const page = await answering(down).request(`/places/${REAL}`);
    expect(page.status).toBe(409);
    expect(await page.text()).not.toContain("712");
  });

  it("an answer that names no venue does not need the database", async () => {
    const res = await answering(down).request("/health");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "down", database: "down" });
    expect(await guardAnswer(down, { phone: REAL_PHONE })).toMatchObject({ phone: null });
  });
});

describe("what counts as made-up", () => {
  it("only the reserved venue range and names nobody can own", () => {
    for (let n = 0; n < 3; n++) expect(isMadeUpContact(fakePhone("venue", n)) && isFakePhone(fakePhone("venue", n))).toBe(true);
    for (const s of ["https://venue.example", "https://a.example.com/x", "mailto:hi@venue.test", "tel:+254000200001", "+254 000 200 001"]) expect(isMadeUpContact(s), s).toBe(true);
    for (const s of [REAL_PHONE, fakePhone("person", 1), "+2540002000012", "0712345678", "https://example.com.evil.co", "https://venue.example@real.co.ke", "javascript:alert(1)//x.example", "https://wa.me/254712345678", "https://wa.me/", "@venue", "", "a@real.co.ke?cc=b@x.example"])
      expect(isMadeUpContact(s), s).toBe(false);
  });
  it("a made-up venue is known by its name", () => {
    expect(isMadeUpVenueName("Mawingu Rooftop (demo)")).toBe(true);
    for (const n of ["Demo Kitchen", "(demo) Grill", "", null, undefined]) expect(isMadeUpVenueName(n), String(n)).toBe(false);
  });
});

// 5. A real sender stops the start -----------------------------------------------------------------------------

describe("way out: a real sender (WhatsApp, SMS, email, calls)", () => {
  const STAGING = { TONIGHTLY_ENV: "staging", SUPABASE_JWT_SECRET: "x".repeat(40), API_HASH_KEY: "y".repeat(40), TESTER_CODES: "on" };
  const senders: Record<string, string> = {
    WA_ENABLED: "1", WA_ACCESS_TOKEN: "secret-value", WA_LIVE_TRANSPORT: "1", SMS_PROVIDER: "africastalking", AFRICASTALKING_API_KEY: "secret-value",
    AT_API_KEY: "secret-value", TWILIO_AUTH_TOKEN: "secret-value", SMTP_HOST: "secret-value", RESEND_API_KEY: "secret-value", SENDGRID_API_KEY: "secret-value",
    POSTMARK_TOKEN: "secret-value", MAILGUN_API_KEY: "secret-value",
  };

  it("the test setting as it is on staging starts", () => {
    expect(loadConfig(STAGING).testerCodes).toBe(true);
    expect(loadConfig({ ...STAGING, SMS_PROVIDER: "none", WA_ENABLED: "0", SMTP_HOST: "" }).testerCodes).toBe(true);
  });

  it.each(Object.entries(senders))("refuses to start with %s, and never prints its value", (k, v) => {
    const start = () => loadConfig({ ...STAGING, [k]: v });
    expect(start).toThrow(TESTER_CODES_AND_SENDER + k);
    expect(start).not.toThrow("secret-value");
    if (k !== "SMS_PROVIDER") expect(() => loadConfig({ ...STAGING, TESTER_CODES: "", [k]: v })).not.toThrow();
  });

  it("no setting lets a real venue through while testers are on", () => {
    expect(realSendersIn({ ...STAGING })).toEqual([]);
    const guard = readFileSync(join(ROOT, API, "lib/venue-guard.ts"), "utf8");
    expect(guard).not.toContain("process.env");
  });

  it("WhatsApp runs only on the stand-in that reaches no phone", () => {
    const api = { ...loadConfig({ TONIGHTLY_ENV: "test" }), testerCodes: true };
    const cfg = loadWhatsappConfig(api, WA_TEST_KEYS);
    const deps = { config: api, db: {}, log: {} } as unknown as Deps;
    expect(() => new WhatsappRuntime(deps, cfg, { transport: new FakeGraph("1") })).not.toThrow();
    expect(() => new WhatsappRuntime(deps, cfg, { transport: new FetchTransport("https://graph.example", "t") })).toThrow(TESTER_CODES_AND_SENDER);
    expect(() => loadWhatsappConfig(api, { ...WA_TEST_KEYS, WA_LIVE_TRANSPORT: "1" })).toThrow(TESTER_CODES_AND_SENDER);
    expect(() => loadGatewayConfig({ TESTER_CODES: "on" })).toThrow("TESTER_CODES is on");
  });
});
