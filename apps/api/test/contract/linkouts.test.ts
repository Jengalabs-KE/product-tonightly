/**
 * Contract tests: link-out tracking (plan/13 row LO). These run without a database: the place and
 * event records come from a stub, the counts from the in-memory store. The database read of live
 * listings is covered in linkouts-db.test.ts.
 */
import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { MemoryLinkoutStore, type LinkoutStore } from "../../../../packages/analytics/src/linkouts";
import { loadConfig } from "../../src/config";
import { makeDeps, type Deps } from "../../src/deps";
import type { Db } from "../../src/lib/db";
import { errorResponse } from "../../src/lib/http";
import { MemoryStorage, MockSmsProvider, silentLogger, type IdTokenVerifier } from "../../src/lib/providers";
import { signAccessToken } from "../../src/modules/auth/tokens";
import { mountLinkouts, type LinkoutRecord, type LinkoutRecords } from "../../src/modules/linkouts";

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

function build(over: { store?: LinkoutStore } = {}) {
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
  mountLinkouts(app, deps, { store: over.store ?? store, records, now: () => clock });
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
  totals: Record<"ticket" | "venue_site" | "directions", number>;
}
const counts = async (kind: "places" | "events", id: string, q = "") => (await app.request(`/${kind}/${id}/linkouts${q}`)).json() as Promise<Counts>;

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

  it("open redirect: a link to a domain not on the record is refused and not counted", async () => {
    const refused = [
      "https://evil.example/",
      "https://venue.example.evil.example/",
      "https://evil.example/?https://venue.example/",
      "https://venue.example@evil.example/",
      "//evil.example/",
      "/relative/path",
      "javascript:alert(1)",
      "data:text/html,hi",
      "http://venue.example/home", // https on the record: no downgrade
      "https://venue.example:8443/", // another port is another site
    ];
    for (const to of refused) {
      const r = await tap(`/out/place/${PLACE}/venue_site?to=${encodeURIComponent(to)}`);
      expect(r.status, to).toBe(400);
      expect(r.headers.get("location"), to).toBeNull();
      expect(((await r.json()) as { error: { code: string } }).error.code).toBe("bad_request");
    }
    // A ticket link must be on the ticket site, not the venue's.
    expect((await tap(`/out/event/${EVENT}/ticket?to=${encodeURIComponent("https://venue.example/")}`)).status).toBe(400);
    // Directions never take a destination from the request.
    expect((await tap(`/out/place/${PLACE}/directions?to=${encodeURIComponent("https://www.google.com/maps")}`)).status).toBe(400);
    expect(await store.daily({ kind: "place", id: PLACE }, "2000-01-01", "2100-01-01")).toEqual([]);
  });

  it("a deeper link on the record's own site is allowed", async () => {
    const r = await tap(`/out/event/${EVENT}/ticket?to=${encodeURIComponent("https://tickets.example/e/123/seats?tier=vip")}`);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("https://tickets.example/e/123/seats?tier=vip");
    const www = await tap(`/out/place/${PLACE}/venue_site?to=${encodeURIComponent("https://www.venue.example/menu")}`);
    expect(www.headers.get("location")).toBe("https://www.venue.example/menu");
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
    expect(out.totals).toEqual({ ticket: 3, venue_site: 1, directions: 0 });
  });

  it("signed out: once per device per day, else once per network per day", async () => {
    for (let i = 0; i < 2; i++) await tap(`/out/place/${PLACE}/venue_site`, { "x-device-id": "device-one" });
    await tap(`/out/place/${PLACE}/venue_site`, { "x-device-id": "device-two" });
    for (let i = 0; i < 2; i++) await tap(`/out/place/${PLACE}/venue_site`, { "x-forwarded-for": "198.51.100.20" });
    // A forged or expired token is treated as signed out, and the link still works.
    const forged = await tap(`/out/place/${PLACE}/venue_site`, { authorization: "Bearer not-a-token", "x-device-id": "device-one" });
    expect(forged.status).toBe(302);
    const out = await counts("places", PLACE);
    expect(out.totals.venue_site).toBe(3);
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
    const r = await app.request(`/places/${PLACE}/linkouts?days=7`);
    expect(r.status).toBe(200);
    const body = (await r.json()) as Counts;
    expect(body).toEqual({
      subject: { kind: "place", id: PLACE },
      from: "2026-11-26",
      to: "2026-12-02",
      days: [{ day: "2026-12-02", target: "venue_site", clicks: 1 }],
      totals: { ticket: 0, venue_site: 1, directions: 0 },
    });
  });
});

describe("the read route", () => {
  it("checks its input and the listing", async () => {
    expect((await app.request(`/places/${PLACE}/linkouts?days=0`)).status).toBe(400);
    expect((await app.request(`/places/${PLACE}/linkouts?days=91`)).status).toBe(400);
    expect((await app.request(`/places/${PLACE}/linkouts?days=two`)).status).toBe(400);
    expect((await app.request(`/places/${randomUUID()}/linkouts`)).status).toBe(404);
    expect((await app.request(`/events/${PLACE}/linkouts`)).status).toBe(404);
    expect((await app.request(`/places/nope/linkouts`)).status).toBe(404);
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
