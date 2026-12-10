/**
 * Contract tests: link-out tracking (plan/13 row LO). These run without a database: the place and
 * event records come from a stub, the counts from the in-memory store. The database read of live
 * listings is covered in linkouts-db.test.ts.
 */
import { StaffRole } from "@tonightly/contracts";
import { Hono, type Context } from "hono";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { LINKOUT_SUBJECTS, LINKOUT_TARGETS, MemoryLinkoutStore, type LinkoutStore } from "../../../../packages/analytics/src/linkouts";
import { loadConfig } from "../../src/config";
import { makeDeps, type Deps } from "../../src/deps";
import type { Db } from "../../src/lib/db";
import { unauthorised } from "../../src/lib/errors";
import { errorResponse } from "../../src/lib/http";
import { MemoryStorage, MockSmsProvider, silentLogger, type IdTokenVerifier } from "../../src/lib/providers";
import { signAccessToken } from "../../src/modules/auth/tokens";
import { MAP_PROVIDERS, mintVisitorToken as mintAt, mountLinkouts, RIDE_PROVIDERS, type LinkoutRecord, type LinkoutRecords } from "../../src/modules/linkouts";
import {
  LinkoutCounts, LinkoutCountsQuery, LinkoutKind, LinkoutMap, LinkoutRide, linkoutRoutes, LinkoutTargetName, type LinkoutRouteDef,
} from "../../src/modules/linkouts/contract";

const PLACE = randomUUID();
const EVENT = randomUUID();
const BARE = randomUUID(); // a live place with no site and no location
const BADLINK = randomUUID(); // a place whose stored site is not a web link

const RECORDS: Record<string, Omit<LinkoutRecord, "subject">> = {
  [PLACE]: { website: "https://venue.example/home", ticketUrl: null, location: { lat: -1.29, lng: 36.78 }, timeZone: "Africa/Nairobi" },
  [EVENT]: { website: "https://venue.example/", ticketUrl: "https://tickets.example/e/123", location: { lat: -1.29, lng: 36.78 }, timeZone: "Africa/Nairobi" },
  [BARE]: { website: null, ticketUrl: null, location: null, timeZone: "Africa/Nairobi" },
  [BADLINK]: { website: "javascript:alert(1)", ticketUrl: null, location: null, timeZone: "Africa/Nairobi" },
};
const records: LinkoutRecords = {
  async find(subject) {
    const r = RECORDS[subject.id];
    if (!r) return null;
    if (subject.kind === "event" && subject.id !== EVENT) return null;
    if (subject.kind === "place" && subject.id === EVENT) return null;
    return { subject, ...r };
  },
};

let deps: Deps;
let store: MemoryLinkoutStore;
let app: Hono;
let clock: Date;
/** Mints at the test clock, so a token is never "too far ahead" of it whatever today's date is. */
const mintVisitorToken = (d: Deps, userId: string, nowMs = clock.getTime()) => mintAt(d, userId, nowMs);

function build(over: { store?: LinkoutStore; staffCheck?: boolean } = {}) {
  const config = loadConfig({ TONIGHTLY_ENV: "test", TRUST_PROXY: "1" });
  deps = makeDeps({
    config,
    db: {} as Db, // never touched: records and limiter are stubbed
    sms: new MockSmsProvider(),
    idTokens: {} as IdTokenVerifier,
    storage: new MemoryStorage(),
    log: silentLogger,
  });
  deps.limiter = { hit: async () => {} } as unknown as Deps["limiter"];
  store = new MemoryLinkoutStore();
  app = new Hono();
  // Reads: the test's own gate (a header) unless a test asks for the real staff check.
  const canRead = over.staffCheck ? undefined : async (c: Context) => { if (!c.req.header("x-staff")) throw unauthorised(); };
  mountLinkouts(app, deps, { store: over.store ?? store, records, now: () => clock, canRead });
  app.onError((e, c) => errorResponse(deps, c, e));
}

const tap = (path: string, headers: Record<string, string> = {}) =>
  app.request(path, { headers: { "x-forwarded-for": "203.0.113.7", ...headers } });
const tokenFor = async (userId: string) => (await signAccessToken(deps.config, { sub: userId, sid: randomUUID(), kind: "member" })).token;
interface Counts {
  subject: { kind: string; id: string };
  from: string;
  to: string;
  days: { day: string; target: string; clicks: number }[];
  totals: Record<"ticket" | "venue_site" | "directions" | "ride", number>;
}
const STAFF = { "x-staff": "1" };
const counts = async (kind: "places" | "events", id: string, q = "") => (await app.request(`/${kind}/${id}/linkouts${q}`, { headers: STAFF })).json() as Promise<Counts>;

beforeEach(() => {
  clock = new Date("2026-12-02T18:00:00.000Z"); // 21:00 in Nairobi
  build();
});

describe("the redirect", () => {
  it("sends the user to the link on the record and counts the tap", async () => {
    const r = await tap(`/out/place/${PLACE}/venue_site`);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("https://venue.example/home");
    const ev = await tap(`/out/event/${EVENT}/ticket`);
    expect(ev.headers.get("location")).toBe("https://tickets.example/e/123");
    const evSite = await tap(`/out/event/${EVENT}/venue_site`);
    expect(evSite.headers.get("location")).toBe("https://venue.example/");
    expect(await store.daily({ kind: "place", id: PLACE }, "2026-12-02", "2026-12-02")).toEqual([{ day: "2026-12-02", target: "venue_site", clicks: 1 }]);
  });

  it("directions go to a map built from the record's location", async () => {
    const g = await tap(`/out/place/${PLACE}/directions`);
    expect(g.headers.get("location")).toBe("https://www.google.com/maps/dir/?api=1&destination=-1.29,36.78");
    const a = await tap(`/out/place/${PLACE}/directions?map=apple`);
    expect(new URL(a.headers.get("location")!).host).toBe("maps.apple.com");
    expect((await tap(`/out/place/${PLACE}/directions?map=evil.example`)).status).toBe(400);
  });

  it("no `to`: any value, even the record's own link or an empty one, answers 400 on every target and counts nothing", async () => {
    const tos = [
      "https://evil.example/",
      "https://venue.example/other-page", // another page on the record's host
      "https://tickets.example/e/999", // another seller's page on the ticket host
      "https://venue.example/home", // the record's own link
      "https://tickets.example/e/123", // the record's own ticket link
      "https://www.google.com/maps",
      "//evil.example/",
      "javascript:alert(1)",
      "",
    ];
    const paths = [
      `/out/place/${PLACE}/venue_site`,
      `/out/event/${EVENT}/venue_site`,
      `/out/event/${EVENT}/ticket`,
      `/out/place/${PLACE}/directions`,
      `/out/place/${PLACE}/ride`,
    ];
    for (const path of paths) {
      for (const to of tos) {
        const r = await tap(`${path}?to=${encodeURIComponent(to)}`);
        expect(r.status, `${path} ${to}`).toBe(400);
        expect(r.headers.get("location"), `${path} ${to}`).toBeNull();
        expect(((await r.json()) as { error: { code: string } }).error.code).toBe("bad_request");
      }
    }
    expect(await store.daily({ kind: "place", id: PLACE }, "2000-01-01", "2100-01-01")).toEqual([]);
    expect(await store.daily({ kind: "event", id: EVENT }, "2000-01-01", "2100-01-01")).toEqual([]);
  });

  it("without `to`, each target still goes to the record's link or the fixed map or ride link", async () => {
    expect((await tap(`/out/place/${PLACE}/venue_site`)).headers.get("location")).toBe("https://venue.example/home");
    expect((await tap(`/out/event/${EVENT}/ticket`)).headers.get("location")).toBe("https://tickets.example/e/123");
    expect((await tap(`/out/place/${PLACE}/directions`)).headers.get("location")).toBe("https://www.google.com/maps/dir/?api=1&destination=-1.29,36.78");
    expect(new URL((await tap(`/out/place/${PLACE}/ride`)).headers.get("location")!).host).toBe("m.uber.com");
  });

  it("unknown, hidden or link-less listings are not found; a bad stored link is never followed", async () => {
    expect((await tap(`/out/place/${randomUUID()}/venue_site`)).status).toBe(404);
    expect((await tap(`/out/place/${EVENT}/venue_site`)).status).toBe(404);
    expect((await tap(`/out/place/${PLACE}/ticket`)).status).toBe(404);
    expect((await tap(`/out/place/${BARE}/venue_site`)).status).toBe(404);
    expect((await tap(`/out/place/${BARE}/directions`)).status).toBe(404);
    expect((await tap(`/out/place/${BADLINK}/venue_site`)).status).toBe(404);
    expect((await tap(`/out/place/not-a-uuid/venue_site`)).status).toBe(404);
    expect((await tap(`/out/shop/${PLACE}/venue_site`)).status).toBe(404);
    expect((await tap(`/out/place/${PLACE}/elsewhere`)).status).toBe(404);
  });

  it("a counting failure never stops the user getting to the link", async () => {
    build({ store: { record: async () => { throw new Error("store down"); }, daily: async () => [] } });
    const r = await tap(`/out/event/${EVENT}/ticket`);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("https://tickets.example/e/123");
  });
});

describe("counting once per user per target per day", () => {
  it("the same signed-in user is counted once per target per day", async () => {
    const userA = randomUUID();
    const userB = randomUUID();
    const a = { authorization: `Bearer ${await tokenFor(userA)}` };
    const b = { authorization: `Bearer ${await tokenFor(userB)}` };
    for (let i = 0; i < 3; i++) await tap(`/out/event/${EVENT}/ticket`, a);
    await tap(`/out/event/${EVENT}/ticket`, { ...a, "x-forwarded-for": "198.51.100.9" }); // same user, other network
    await tap(`/out/event/${EVENT}/venue_site`, a); // another target counts
    await tap(`/out/event/${EVENT}/ticket`, b); // another user counts
    clock = new Date("2026-12-02T20:59:00.000Z"); // 23:59 Nairobi: still the same day
    await tap(`/out/event/${EVENT}/ticket`, a);
    clock = new Date("2026-12-02T21:01:00.000Z"); // 00:01 Nairobi: the next day
    await tap(`/out/event/${EVENT}/ticket`, a);

    const out = await counts("events", EVENT, "?days=2");
    expect(out.days).toEqual([
      { day: "2026-12-02", target: "ticket", clicks: 2 },
      { day: "2026-12-02", target: "venue_site", clicks: 1 },
      { day: "2026-12-03", target: "ticket", clicks: 1 },
    ]);
    expect(out.totals).toEqual({ ticket: 3, venue_site: 1, directions: 0, ride: 0 });
  });

  it("a Bearer user tapping either side of UTC midnight, inside one Nairobi day, counts once", async () => {
    const a = { authorization: `Bearer ${await tokenFor(randomUUID())}` };
    clock = new Date("2026-12-02T22:00:00.000Z"); // 01:00 on the 3rd in Nairobi
    await tap(`/out/event/${EVENT}/ticket`, a);
    clock = new Date("2026-12-03T07:00:00.000Z"); // 10:00 on the 3rd in Nairobi
    await tap(`/out/event/${EVENT}/ticket`, a);
    expect((await counts("events", EVENT, "?days=2")).totals.ticket).toBe(1);
  });

  it("a `v` minted late on one UTC day and a Bearer tap early the next UTC day (one local day) count once", async () => {
    const user = randomUUID();
    const v = mintVisitorToken(deps, user, Date.parse("2026-12-02T20:00:00Z")); // 23:00 on the 2nd in Nairobi
    clock = new Date("2026-12-02T20:00:00.000Z");
    await tap(`/out/event/${EVENT}/ticket?v=${v}`);
    clock = new Date("2026-12-03T05:00:00.000Z"); // 08:00 on the 3rd: a new local day
    await tap(`/out/event/${EVENT}/ticket`, { authorization: `Bearer ${await tokenFor(user)}` });
    expect((await counts("events", EVENT, "?days=2")).totals.ticket).toBe(2); // two local days
    // Same local day, either side of UTC midnight: once.
    clock = new Date("2026-12-03T22:00:00.000Z"); // 01:00 on the 4th
    const v2 = mintVisitorToken(deps, user, clock.getTime());
    await tap(`/out/event/${EVENT}/ticket?v=${v2}`);
    clock = new Date("2026-12-04T05:00:00.000Z"); // 08:00 on the 4th
    await tap(`/out/event/${EVENT}/ticket`, { authorization: `Bearer ${await tokenFor(user)}` });
    expect((await counts("events", EVENT, "?days=3")).totals.ticket).toBe(3);
  });

  it("the `v` link shows no stable id: tokens for one user share no part, and an altered token is refused", async () => {
    const user = randomUUID();
    const t1 = mintVisitorToken(deps, user, Date.parse("2026-12-02T10:00:00Z"));
    const t2 = mintVisitorToken(deps, user, Date.parse("2026-12-03T10:00:00Z"));
    const t3 = mintVisitorToken(deps, user, Date.parse("2026-12-02T10:00:00Z"));
    expect(t1.split(".")[0]).not.toBe(t2.split(".")[0]);
    expect(t1.split(".")[0]).not.toBe(t3.split(".")[0]); // random IV: even the same minute differs
    // Altered: flipped sealed part, swapped expiry, extra part. All count as a signed-out visitor, not as the user.
    const [sealed, exp] = t1.split(".") as [string, string];
    const flipped = `${sealed.slice(0, 5)}${sealed[5] === "A" ? "B" : "A"}${sealed.slice(6)}.${exp}`;
    for (const bad of [flipped, `${sealed}.${Number(exp) + 60}`, `${t1}.x`]) {
      clock = new Date("2026-12-02T10:30:00.000Z");
      await tap(`/out/event/${EVENT}/ticket?v=${t1}`); // the good one
      await tap(`/out/event/${EVENT}/ticket?v=${bad}`, { "user-agent": "Alter/1" }); // a different person if refused
    }
    expect((await counts("events", EVENT)).totals.ticket).toBe(2); // the user once, the altered ones as one signed-out visitor
  });

  const UA = { "user-agent": "TestBrowser/1.0 (A)" };

  it("signed out, Bearer and `v` taps all answer 302 and never set a cookie", async () => {
    const v = mintVisitorToken(deps, randomUUID());
    const bearer = { authorization: `Bearer ${await tokenFor(randomUUID())}` };
    for (const [path, headers] of [
      [`/out/place/${PLACE}/venue_site`, UA],
      [`/out/place/${PLACE}/venue_site`, bearer],
      [`/out/place/${PLACE}/venue_site?v=${v}`, UA],
    ] as const) {
      const r = await tap(path, headers);
      expect(r.status).toBe(302);
      expect(r.headers.get("set-cookie")).toBeNull();
    }
  });

  it("signed out: the same network and user agent count once a day; another user agent or network counts again", async () => {
    for (let i = 0; i < 3; i++) await tap(`/out/place/${PLACE}/venue_site`, UA);
    expect((await counts("places", PLACE)).totals.venue_site).toBe(1);
    await tap(`/out/place/${PLACE}/venue_site`, { "user-agent": "TestBrowser/1.0 (B)" });
    expect((await counts("places", PLACE)).totals.venue_site).toBe(2);
    await tap(`/out/place/${PLACE}/venue_site`, { ...UA, "x-forwarded-for": "198.51.100.9" });
    expect((await counts("places", PLACE)).totals.venue_site).toBe(3);
    // Another listing and another day count again for the same person.
    await tap(`/out/event/${EVENT}/venue_site`, UA);
    expect((await counts("events", EVENT)).totals.venue_site).toBe(1);
    clock = new Date("2026-12-03T18:00:00.000Z");
    await tap(`/out/place/${PLACE}/venue_site`, UA);
    expect((await counts("places", PLACE, "?days=2")).totals.venue_site).toBe(4);
  });

  it("a sent `lo_v` cookie changes no count and nothing is set back", async () => {
    const r1 = await tap(`/out/place/${PLACE}/venue_site`, UA);
    for (const cookie of ["lo_v=abc", `lo_v=${"a".repeat(32)}.9999999999.1.${"0".repeat(32)}`, `lo_v=${randomUUID().replace(/-/g, "")}`]) {
      const r = await tap(`/out/place/${PLACE}/venue_site`, { ...UA, cookie });
      expect(r.status).toBe(302);
      expect(r.headers.get("set-cookie")).toBeNull();
    }
    expect(r1.headers.get("set-cookie")).toBeNull();
    expect((await counts("places", PLACE)).totals.venue_site).toBe(1);
  });

  it("4 different people on one IP, each with their own user agent, count 4 (not 1); two `v` people on top make 6", async () => {
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 4; i++) await tap(`/out/event/${EVENT}/ticket`, { "user-agent": `TestBrowser/1.0 (P${i})` }); // second round is not counted
    }
    expect((await counts("events", EVENT)).totals.ticket).toBe(4);
    const vA = mintVisitorToken(deps, randomUUID());
    const vB = mintVisitorToken(deps, randomUUID());
    await tap(`/out/event/${EVENT}/ticket?v=${vA}`);
    await tap(`/out/event/${EVENT}/ticket?v=${vB}`);
    await tap(`/out/event/${EVENT}/ticket?v=${vA}`);
    expect((await counts("events", EVENT)).totals.ticket).toBe(6);
  });

  it("Bearer and `v` visitors count once each, are not capped, and mix with signed-out ones", async () => {
    const vA = mintVisitorToken(deps, randomUUID());
    const vB = mintVisitorToken(deps, randomUUID());
    await tap(`/out/event/${EVENT}/ticket?v=${vA}`);
    await tap(`/out/event/${EVENT}/ticket?v=${vB}`);
    await tap(`/out/event/${EVENT}/ticket?v=${vA}`);
    await tap(`/out/event/${EVENT}/ticket`, UA);
    await tap(`/out/event/${EVENT}/ticket`, UA);
    expect((await counts("events", EVENT)).totals.ticket).toBe(3);
  });

  it("a forged id is not trusted: x-device-id is ignored, a bad v token or Bearer is a signed-out visitor", async () => {
    for (let i = 0; i < 3; i++) await tap(`/out/place/${PLACE}/venue_site`, { ...UA, "x-device-id": `device-${i}` }); // header ignored: one person
    expect((await counts("places", PLACE)).totals.venue_site).toBe(1);
    const expired = mintVisitorToken(deps, randomUUID(), Date.parse("2026-12-01T00:00:00Z"));
    expect((await tap(`/out/place/${PLACE}/venue_site?v=${expired}`, UA)).status).toBe(302); // still reaches the link, counted as the signed-out person
    expect((await tap(`/out/place/${PLACE}/venue_site?v=junk`, UA)).status).toBe(302);
    expect((await tap(`/out/place/${PLACE}/venue_site`, { ...UA, authorization: "Bearer not-a-token" })).status).toBe(302);
    // A token with a tampered signature is not a `v` person either: still the one signed-out person.
    const good = mintVisitorToken(deps, randomUUID());
    const [gid, gexp] = good.split(".");
    expect((await tap(`/out/place/${PLACE}/venue_site?v=${gid}.${gexp}.${"0".repeat(32)}`, UA)).status).toBe(302);
    expect((await counts("places", PLACE)).totals.venue_site).toBe(1);
    // The same token with a valid signature is a new `v` person.
    await tap(`/out/place/${PLACE}/venue_site?v=${good}`, UA);
    expect((await counts("places", PLACE)).totals.venue_site).toBe(2);
  });

  it("one network can't make up visitors: made-up user agents from one IP stay at 20 plus 1", async () => {
    for (let i = 0; i < 50; i++) await tap(`/out/place/${PLACE}/venue_site`, { "user-agent": `Made-Up/${i}` });
    expect((await counts("places", PLACE)).totals.venue_site).toBe(21); // 20 distinct + the rest counted once
    // Another network is not held back by it.
    await tap(`/out/place/${PLACE}/venue_site`, { "x-forwarded-for": "198.51.100.99", "user-agent": "Made-Up/0" });
    expect((await counts("places", PLACE)).totals.venue_site).toBe(22);
    // A visitor already counted from that network still counts once, not as overflow.
    await tap(`/out/place/${PLACE}/venue_site`, { "x-forwarded-for": "198.51.100.99", "user-agent": "Made-Up/0" });
    expect((await counts("places", PLACE)).totals.venue_site).toBe(22);
  });

  it("people who can't be made up are not capped: 30 `v` people and 30 signed-in people on one IP count 30 each", async () => {
    for (let i = 0; i < 30; i++) await tap(`/out/place/${PLACE}/venue_site?v=${mintVisitorToken(deps, randomUUID())}`);
    expect((await counts("places", PLACE)).totals.venue_site).toBe(30);
    for (let i = 0; i < 30; i++) await tap(`/out/event/${EVENT}/ticket`, { authorization: `Bearer ${await tokenFor(randomUUID())}` });
    expect((await counts("events", EVENT)).totals.ticket).toBe(30);
  });

  it("friends on a shared `v` link count as the sharer (one `v`, one person); a plain tap from another network is another person", async () => {
    const v = mintVisitorToken(deps, randomUUID());
    for (let i = 0; i < 4; i++) await tap(`/out/event/${EVENT}/ticket?v=${v}`, { "x-forwarded-for": `198.51.100.${i + 1}` });
    expect((await counts("events", EVENT)).totals.ticket).toBe(1);
    await tap(`/out/event/${EVENT}/ticket`, { ...UA, "x-forwarded-for": "198.51.100.50" });
    expect((await counts("events", EVENT)).totals.ticket).toBe(2);
  });

  it("25 `v` people on one IP count in full on two listings", async () => {
    const vs = Array.from({ length: 25 }, () => mintVisitorToken(deps, randomUUID()));
    for (const v of vs) await tap(`/out/event/${EVENT}/ticket?v=${v}`);
    expect((await counts("events", EVENT)).totals.ticket).toBe(25);
    for (const v of vs) await tap(`/out/place/${PLACE}/venue_site?v=${v}`);
    expect((await counts("places", PLACE)).totals.venue_site).toBe(25);
  });

  it("made-up values replayed as `?v=` are not a valid `v`: 50 of them with made-up user agents from one IP still count 21", async () => {
    for (let i = 0; i < 50; i++) {
      const junk = `${randomUUID().replace(/-/g, "")}.9999999999.${"0".repeat(32)}`;
      await tap(`/out/event/${EVENT}/ticket?v=${junk}`, { "user-agent": `Made-Up/${i}` });
    }
    expect((await counts("events", EVENT)).totals.ticket).toBe(21);
    for (let i = 0; i < 50; i++) await tap(`/out/place/${PLACE}/venue_site?v=${randomUUID().replace(/-/g, "")}`, { "user-agent": `Made-Up/${i}` });
    expect((await counts("places", PLACE)).totals.venue_site).toBe(21);
  });

  it("a `v` token sent as a cookie is not a `v`: it changes no count and nothing is set back", async () => {
    const v = mintVisitorToken(deps, randomUUID());
    const r = await tap(`/out/place/${PLACE}/venue_site`, { ...UA, cookie: `lo_v=${v}` });
    expect(r.status).toBe(302);
    expect(r.headers.get("set-cookie")).toBeNull();
    await tap(`/out/place/${PLACE}/venue_site`, UA);
    expect((await counts("places", PLACE)).totals.venue_site).toBe(1); // the same signed-out person
    // Control: the same token as `?v=` is its own person.
    await tap(`/out/place/${PLACE}/venue_site?v=${v}`, UA);
    expect((await counts("places", PLACE)).totals.venue_site).toBe(2);
  });

  it("IPv6 networks are capped per /48, not per /64", async () => {
    for (let i = 0; i < 30; i++) await tap(`/out/place/${PLACE}/venue_site`, { "x-forwarded-for": `2001:db8:1:${i.toString(16)}::1`, "user-agent": `Made-Up/${i}` });
    expect((await counts("places", PLACE)).totals.venue_site).toBe(21);
  });
});

describe("hostile map and ride values", () => {
  it("names that exist on every object are not map or ride apps", async () => {
    for (const v of ["toString", "constructor", "valueOf", "toLocaleString", "hasOwnProperty", "isPrototypeOf", "__proto__", "propertyIsEnumerable"]) {
      const m = await tap(`/out/place/${PLACE}/directions?map=${v}`);
      expect(m.status, v).toBe(400);
      expect(m.headers.get("location"), v).toBeNull();
      expect((await tap(`/out/place/${PLACE}/ride?ride=${v}`)).status, v).toBe(400);
    }
    expect(await store.daily({ kind: "place", id: PLACE }, "2000-01-01", "2100-01-01")).toEqual([]);
  });
});

describe("rides", () => {
  it("a ride link is built from the record's location on a fixed ride-app host, and counted", async () => {
    const r = await tap(`/out/place/${PLACE}/ride`);
    expect(r.status).toBe(302);
    const u = new URL(r.headers.get("location")!);
    expect(u.host).toBe("m.uber.com");
    expect(u.searchParams.get("dropoff[latitude]")).toBe("-1.29");
    expect(u.searchParams.get("dropoff[longitude]")).toBe("36.78");
    expect((await tap(`/out/place/${BARE}/ride`)).status).toBe(404); // no location, no ride link
    expect((await counts("places", PLACE)).totals.ride).toBe(1);
  });
});

describe("no personal data", () => {
  it("no raw user id, device id or IP is stored; keys are salted and change every day", async () => {
    const userId = randomUUID();
    const auth = { authorization: `Bearer ${await tokenFor(userId)}` };
    await tap(`/out/place/${PLACE}/venue_site`, auth);
    await tap(`/out/place/${PLACE}/venue_site`, { "x-device-id": "device-secret-42" });
    await tap(`/out/place/${PLACE}/directions`, { "x-forwarded-for": "198.51.100.77" });
    clock = new Date("2026-12-03T18:00:00.000Z");
    await tap(`/out/place/${PLACE}/venue_site`, auth);

    const held = JSON.stringify(store.dump());
    for (const secret of [userId, userId.replace(/-/g, ""), "device-secret-42", "198.51.100.77", "203.0.113.7"]) {
      expect(held).not.toContain(secret);
    }
    const keys = store.dump().seen.flatMap(([, s]) => s.map((k) => k.split("|")[0]!));
    expect(keys.length).toBe(4);
    for (const k of keys) expect(k).toMatch(/^[0-9a-f]{64}$/);
    // The same person on two days has two unrelated keys.
    const [day1, day2] = store.dump().seen.map(([, s]) => s.find((k) => k.endsWith("|venue_site"))!.split("|")[0]);
    expect(day1).not.toBe(day2);
  });

  it("the read route gives counts only", async () => {
    await tap(`/out/place/${PLACE}/venue_site`, { "x-device-id": "d1" });
    const r = await app.request(`/places/${PLACE}/linkouts?days=7`, { headers: STAFF });
    expect(r.status).toBe(200);
    const body = (await r.json()) as Counts;
    expect(body).toEqual({
      subject: { kind: "place", id: PLACE },
      from: "2026-11-26",
      to: "2026-12-02",
      days: [{ day: "2026-12-02", target: "venue_site", clicks: 1 }],
      totals: { ticket: 0, venue_site: 1, directions: 0, ride: 0 },
    });
  });
});

describe("the read route", () => {
  it("checks its input and the listing", async () => {
    expect((await app.request(`/places/${PLACE}/linkouts?days=0`, { headers: STAFF })).status).toBe(400);
    expect((await app.request(`/places/${PLACE}/linkouts?days=91`, { headers: STAFF })).status).toBe(400);
    expect((await app.request(`/places/${PLACE}/linkouts?days=two`, { headers: STAFF })).status).toBe(400);
    expect((await app.request(`/places/${randomUUID()}/linkouts`, { headers: STAFF })).status).toBe(404);
    expect((await app.request(`/events/${PLACE}/linkouts`, { headers: STAFF })).status).toBe(404);
    expect((await app.request(`/places/nope/linkouts`, { headers: STAFF })).status).toBe(404);
    const ok = await counts("events", EVENT);
    expect(ok).toMatchObject({ from: "2026-11-03", to: "2026-12-02", days: [] });
  });

  it("days outside the window are left out", async () => {
    clock = new Date("2026-11-01T10:00:00.000Z");
    await tap(`/out/place/${PLACE}/venue_site`, { "x-device-id": "d1" });
    clock = new Date("2026-12-02T10:00:00.000Z");
    await tap(`/out/place/${PLACE}/venue_site`, { "x-device-id": "d1" });
    expect((await counts("places", PLACE, "?days=1")).totals.venue_site).toBe(1);
    expect((await counts("places", PLACE, "?days=90")).totals.venue_site).toBe(2);
  });
});

describe("the wiring: migration and contract table", () => {
  const MIGRATIONS = new URL("../../../../supabase/migrations/", import.meta.url);
  const MIGRATION = "20261206121100_lo_01_linkout_counts.sql";

  it("the migration holds the same SQL as the module's linkouts.sql", () => {
    const moduleSql = readFileSync(new URL("../../src/modules/linkouts/linkouts.sql", import.meta.url), "utf8");
    const migrationSql = readFileSync(new URL(MIGRATION, MIGRATIONS), "utf8");
    expect(migrationSql).toBe(moduleSql);
    expect(moduleSql).toContain("create table if not exists public.linkout_daily");
    expect(moduleSql).toContain("create table if not exists public.linkout_seen");
    // One migration only makes these tables.
    const makes = /create table[^;]*public\.linkout_(daily|seen)/i;
    const makers = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql") && makes.test(readFileSync(new URL(f, MIGRATIONS), "utf8")));
    expect(makers).toEqual([MIGRATION]);
  });

  it("the contract table names the values the code takes", () => {
    expect(LinkoutKind.options).toEqual([...LINKOUT_SUBJECTS]);
    expect(LinkoutTargetName.options).toEqual([...LINKOUT_TARGETS]);
    expect(LinkoutMap.options).toEqual(Object.keys(MAP_PROVIDERS));
    expect(LinkoutRide.options).toEqual(Object.keys(RIDE_PROVIDERS));
    expect(LinkoutCountsQuery.parse({}).days).toBe(30);
    expect(LinkoutCountsQuery.safeParse({ days: "91" }).success).toBe(false);
  });

  it("the contract table says what the routes do: one public redirect on the read limit, two reads for any staff role", () => {
    const table: Record<string, LinkoutRouteDef> = linkoutRoutes;
    expect(Object.values(table).map((d) => `${d.method} ${d.path} ${d.access} ${d.limit} ${d.status}`)).toEqual([
      "GET /out/:kind/:id/:target public read 302",
      "GET /places/:placeId/linkouts staff read 200",
      "GET /events/:eventId/linkouts staff read 200",
    ]);
    expect(linkoutRoutes.getPlaceLinkouts.staffRoles).toEqual(StaffRole.options);
    expect(linkoutRoutes.getEventLinkouts.staffRoles).toEqual(StaffRole.options);
  });

  it("every route in the table is served, and the answers fit it", async () => {
    const mounted = app.routes.map((r) => `${r.method} ${r.path}`).sort();
    expect(mounted).toEqual(Object.values(linkoutRoutes).map((d) => `${d.method} ${d.path}`).sort());
    const out = await tap(`/out/place/${PLACE}/venue_site`);
    expect(out.status).toBe(linkoutRoutes.linkOut.status);
    for (const path of [`/places/${PLACE}/linkouts`, `/events/${EVENT}/linkouts`]) {
      const r = await app.request(path, { headers: STAFF });
      expect(r.status).toBe(200);
      expect(LinkoutCounts.safeParse(await r.json()).success, path).toBe(true);
    }
  });
});

describe("who may read the counts", () => {
  it("signed-out and forged callers are refused; counts are not public", async () => {
    build({ staffCheck: true }); // the real staff check, no stub
    await tap(`/out/place/${PLACE}/venue_site`);
    for (const headers of [{} as Record<string, string>, { authorization: "Bearer not-a-token" }, { authorization: "Basic abc" }]) {
      for (const path of [`/places/${PLACE}/linkouts`, `/events/${EVENT}/linkouts`]) {
        const r = await app.request(path, { headers });
        expect(r.status, path).toBe(401);
        expect(JSON.stringify(await r.json())).not.toContain("clicks");
      }
    }
  });

  it("a signed-in person with no staff role is refused (real database: linkouts-db.test.ts)", async () => {
    const r = await app.request(`/places/${PLACE}/linkouts`); // no staff header on the test gate
    expect(r.status).toBe(401);
  });
});

describe("/out wiring: who is counted", () => {
  const BROWSER = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";
  const total = async () => (await store.daily({ kind: "place", id: PLACE }, "2000-01-01", "2100-01-01")).reduce((n, d) => n + d.clicks, 0);

  it("HEAD and a preview agent are sent on with x-robots-tag and are not counted", async () => {
    const head = await app.request(`/out/place/${PLACE}/venue_site`, { method: "HEAD", headers: { "x-forwarded-for": "203.0.113.7", "user-agent": BROWSER } });
    expect(head.status).toBe(302);
    expect(head.headers.get("location")).toBe("https://venue.example/home");
    expect(head.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    const preview = await tap(`/out/place/${PLACE}/venue_site`, { "user-agent": "WhatsApp/2.23.20" });
    expect(preview.status).toBe(302);
    expect(preview.headers.get("location")).toBe("https://venue.example/home");
    expect(preview.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(await total()).toBe(0);
  });

  it("a person's tap (and one from an app's built-in browser) is counted and also carries x-robots-tag", async () => {
    const r = await tap(`/out/place/${PLACE}/venue_site`, { "user-agent": BROWSER });
    expect(r.status).toBe(302);
    expect(r.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(await total()).toBe(1);
    await tap(`/out/place/${PLACE}/venue_site`, { "user-agent": `${BROWSER} [LinkedInApp]/9.30` });
    expect(await total()).toBe(2);
  });
});
