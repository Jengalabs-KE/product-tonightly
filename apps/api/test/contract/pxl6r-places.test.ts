/**
 * pxl6r: (1) a web address nobody opened is shown nowhere: not on the place page, not as a link-out, not in a plan, also
 * not in one that was saved before; (2) a place the reader's rule hid is in no list, and what already holds it still
 * opens and says its name. Made-up places only.
 */
import { randomUUID } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DbCatalog } from "../../src/modules/ask/catalog";
import { withShownRequests } from "../../src/modules/privacy/routes";
import { caller, nairobi, ownWebsite, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const IP = "203.0.113.61";
const SITE = "https://unchecked.example/home";
const tap = (path: string) => env.app.request(path, { headers: { "x-forwarded-for": IP } });
const source = (id: string, url: string) => env.admin.sql`update public.places set website = ${url} where id = ${id}`;

/** All the text of a zip's files (local headers, as our writer makes them). */
function unzipped(buf: Buffer): string {
  let at = 0, out = "";
  while (buf.readUInt32LE(at) === 0x04034b50) {
    const size = buf.readUInt32LE(at + 18), from = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28);
    const raw = buf.subarray(from, from + size);
    out += buf.readUInt16LE(at + 8) === 8 ? inflateRawSync(raw).toString() : raw.toString();
    at = from + size;
  }
  return out;
}

describe("a web address nobody checked", () => {
  it("is not on the place page; staff's mark shows it, and a new address takes the mark away", async () => {
    const [id] = await seedPlaces(env, 1);
    const shown = async () => (await caller(env).client.call("getPlace", { params: { placeId: id! } })).place.website;
    await source(id!, SITE);
    expect(await shown()).toBeNull();
    await ownWebsite(env, id!, SITE);
    expect(await shown()).toBe(SITE);
    await source(id!, "https://taken-over.example/");
    expect(await shown()).toBeNull();
    await source(id!, SITE); // the old address comes back: it has to be looked at again
    expect(await shown()).toBeNull();
    expect((await env.admin.sql`select website from public.places where id = ${id!}`)[0]).toEqual({ website: SITE }); // kept for the reader
  });

  it("is shown as before when the venue or staff typed it", async () => {
    for (const key of ["venue", "staff"]) {
      const [id] = await seedPlaces(env, 1);
      await source(id!, SITE);
      await env.admin.sql`
        insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
        select ${id!}, 'website', to_jsonb('https://own.example/'::text), id, licence_class, 1 from public.sources where key = ${key}`;
      await env.admin.sql`select private.recompute_place_fields(${id!}, '{}', false)`;
      expect((await caller(env).client.call("getPlace", { params: { placeId: id! } })).place.website).toBe("https://own.example/");
    }
  });

  it("is no link-out, from the place or from an event there", async () => {
    const [id] = await seedPlaces(env, 1);
    const gig = await seedEvent(env, id!);
    await source(id!, SITE);
    for (const path of [`/out/place/${id}/venue_site`, `/out/event/${gig}/venue_site`]) {
      const r = await tap(path);
      expect([path, r.status, r.headers.get("location")]).toEqual([path, 404, null]);
    }
    await ownWebsite(env, id!, SITE);
    for (const path of [`/out/place/${id}/venue_site`, `/out/event/${gig}/venue_site`]) expect((await tap(path)).headers.get("location")).toBe(SITE);
  });

  it("is not the credit link of a plan's card, and goes from a plan that was saved with one", async () => {
    const org = await signIn(env);
    const [a] = await seedPlaces(env, 1);
    await source(a!, SITE);
    const t = tomorrowEvening();
    const make = async () => (await org.client.call("createPlan", {
      body: { occasion: "birthday", request: { planDate: t.planDate, window: t.proposedWindow, headCount: 2, cards: [{ placeId: a! }] } },
    })).plan;
    const url = (p: { request?: { cards: { sources: { url: string }[] }[] } | null }) => p.request!.cards[0]!.sources[0]!.url;
    expect(url(await make())).toBe(`/places/${a}`);

    await ownWebsite(env, a!, SITE);
    const old = await make();
    expect(url(old)).toBe(SITE);
    // As a plan from before this piece: the link is in the saved row, and nobody vouches for it (any more).
    await env.admin.sql`delete from public.place_website_checks where place_id = ${a!}`;
    const again = (await org.client.call("getPlan", { params: { planId: old.id } })).plan;
    expect(url(again)).toBe(`/places/${a}`);
    expect(again.request!.cards[0]).toMatchObject({ placeId: a, name: old.request!.cards[0]!.name });
    expect(JSON.stringify(again)).not.toContain("unchecked.example");
  });

  it("is in no list and no search answer", async () => {
    const [id] = await seedPlaces(env, 1);
    await source(id!, SITE);
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${id!}`;
    const city = await nairobi(env);
    const places = await caller(env).client.call("searchPlaces", { query: { cityId: city, q: row!.name } });
    expect(places.places.map((p) => p.id)).toContain(id);
    const byWord = await caller(env).client.call("searchPlaces", { query: { cityId: city, q: "unchecked.example" } });
    expect(byWord.places.map((p) => p.id)).not.toContain(id);
    const found = await caller(env).client.call("search", { query: { q: row!.name } });
    expect(JSON.stringify([places, byWord, found])).not.toContain("unchecked.example");
  });
});

describe("an event's ticket link on that same site", () => {
  // One event a link: each test has a site and links of its own.
  let HOST = "", HOME = "", TICKET = "", SELLER = "";
  beforeEach(() => {
    HOST = `hall-${randomUUID().slice(0, 8)}.example`;
    HOME = `https://www.${HOST}/home`;
    TICKET = `https://${HOST}/tickets/1`;
    SELLER = `https://seller.example/e/${randomUUID()}`;
  });
  const ticket = (id: string, url: string) => env.admin.sql`update public.events set ticket_url = ${url} where id = ${id}`;
  const gigAt = async (url: string) => {
    const [place] = await seedPlaces(env, 1);
    const gig = await seedEvent(env, place!);
    await source(place!, HOME);
    await ticket(gig, url);
    return { place: place!, gig };
  };

  it("is not on the event page and no link-out until somebody checks the address; a seller's own link stays", async () => {
    const { place, gig } = await gigAt(TICKET);
    const shown = async (id: string) => (await caller(env).client.call("getEvent", { params: { eventId: id } })).event.ticketUrl;
    const out = async (id: string) => (await tap(`/out/event/${id}/ticket`)).headers.get("location");
    expect(await shown(gig)).toBeNull();
    expect(await out(gig)).toBeNull();
    await ownWebsite(env, place, HOME);
    expect(await shown(gig)).toBe(TICKET);
    expect(await out(gig)).toContain(TICKET);

    const sold = await gigAt(SELLER);
    expect(await shown(sold.gig)).toBe(SELLER);
    expect(await out(sold.gig)).toContain(SELLER);
  });

  // One address in every way a source writes it (pxl6r-fix2).
  const FORMS: [string, (h: string) => string][] = [
    ["without https://", (h) => h], ["www. and no https://", (h) => `www.${h}/`], ["capitals", (h) => `HTTPS://${h.toUpperCase()}/`], ["a last slash", (h) => `https://${h}//`],
    ["a port", (h) => `${h}:8443`], ["blanks around it", (h) => `  https://${h} `], ["the phone host", (h) => `m.${h}/home`],
  ];
  const everywhere = async (gig: string) => JSON.stringify([
    (await caller(env).client.call("getEvent", { params: { eventId: gig } })).event,
    (await tap(`/out/event/${gig}/ticket`)).headers.get("location"),
    await env.admin.sql`select ranking.search(null, ${env.admin.sql.json({ city: "nairobi", kinds: ["event"], q: "gig", limit: 50 })}) as r`,
    (await new DbCatalog(env.deps).getEvent(gig))!,
  ]).toLowerCase();
  it.each(FORMS)("is held back on the event page, the link-out, the feeds and in Tilly's answers when the place's address is stored with %s", async (_, write) => {
    const { place, gig } = await gigAt(TICKET);
    await source(place, write(HOST));
    expect(await everywhere(gig)).not.toContain(HOST);
    // The same the other way round: the link is written so, and the place's address as usual.
    await source(place, HOME);
    await ticket(gig, `${write(HOST).trim().replace(/\/+$/, "")}/tickets/2`);
    expect(await everywhere(gig)).not.toContain(HOST);
    // A seller's own link stays, whatever the place's address looks like.
    await source(place, write(HOST));
    await ticket(gig, SELLER);
    expect((await everywhere(gig)).split(SELLER).length).toBeGreaterThan(3);
  });

  it("is not in a plan's card, and goes from a plan that was saved with one; the download gives the plan the same way", async () => {
    const org = await signIn(env);
    const { place, gig } = await gigAt(TICKET);
    await ownWebsite(env, place, HOME);
    const sold = await gigAt(SELLER);
    const t = tomorrowEvening();
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "birthday", mode: "open", request: { planDate: t.planDate, window: t.proposedWindow, headCount: 2, cards: [{ placeId: place }, { eventId: gig }, { eventId: sold.gig }] } },
    });
    const links = (p: { request?: { cards: { sources: { label: string; url: string }[] }[] } | null }) => p.request!.cards.map((c) => c.sources[0]!);
    expect(links(plan).map((s) => s.url)).toEqual([HOME, TICKET, SELLER]);
    // Nobody vouches for the address any more, as in a plan from before this rule.
    await env.admin.sql`delete from public.place_website_checks where place_id = ${place}`;
    const again = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan;
    expect(links(again).map((s) => s.url)).toEqual([`/places/${place}`, `/events/${gig}`, SELLER]);
    expect(links(again)[1]!.label).toBe("Plansy listing");

    const doc = await env.deps.db.service(org.userId, async (tx) => {
      const [row] = await tx<{ doc: Record<string, unknown> }[]>`select private.export_user_data(${org.userId}) as doc`;
      return { kept: row!.doc, given: await withShownRequests(tx, row!.doc) };
    });
    expect(JSON.stringify(doc.kept)).toContain(HOST); // as it is stored
    expect(JSON.stringify(doc.given)).not.toContain(HOST);
    const mine = (doc.given as { tables: Record<string, { id?: string; settings?: { request?: unknown } }[]> }).tables["plans.organiser_id"]!.find((p) => p.id === plan.id)!;
    expect(mine.settings!.request).toEqual(again.request);
    expect({ ...doc.given, tables: null }).toEqual({ ...doc.kept, tables: null }); // nothing else changes
    const res = await org.raw("GET", "/me/data-export");
    expect(res.status).toBe(200);
    expect(unzipped(Buffer.from(await res.arrayBuffer()))).not.toContain(HOST);

    const made = await org.client.call("createPlan", {
      body: { occasion: "birthday", request: { planDate: t.planDate, window: t.proposedWindow, headCount: 2, cards: [{ eventId: gig }] } },
    });
    expect(links(made.plan)[0]!.url).toBe(`/events/${gig}`);
  });

  it("is in no feed card and no credit link; the credit's name stands", async () => {
    const { place, gig } = await gigAt(TICKET);
    await env.admin.sql`
      insert into public.event_sources (event_id, source_id, url, evidence)
      select ${gig}, id, ${`https://${HOST}/whats-on`}, '{"credit": "via Made Up Hall"}' from public.sources where key = 'osm'`;
    await env.admin.sql`update public.sources set paused = false where key = 'osm'`;
    const read = async () => (await caller(env).client.call("getEvent", { params: { eventId: gig } })).event.source;
    expect(await read()).toEqual({ name: "Made Up Hall", url: null });
    const card = async () => JSON.stringify(await env.admin.sql`select ranking.search(null, ${env.admin.sql.json({ city: "nairobi", kinds: ["event"], q: "gig", limit: 50 })}) as r`);
    expect(await card()).not.toContain(HOST);
    await ownWebsite(env, place, HOME);
    expect(await read()).toEqual({ name: "Made Up Hall", url: `https://${HOST}/whats-on` });
  });
});

describe("a place the rule hid", () => {
  const hide = (id: string) => env.admin.sql`select private.place_rule_hide(${id}, 'home_name', 'court', ${`test-${randomUUID()}`})`;

  it("is in no list, not even Everyday; its owner still finds it", async () => {
    const [id] = await seedPlaces(env, 1);
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${id!}`;
    const city = await nairobi(env);
    const ids = async (q: object) => (await caller(env).client.call("searchPlaces", { query: { cityId: city, q: row!.name, ...q } })).places.map((p) => p.id);
    expect(await ids({})).toContain(id);
    await hide(id!);
    expect(await ids({})).not.toContain(id);
    expect(await ids({ category: "other" })).not.toContain(id);
    expect(await ids({ scope: "all" })).toContain(id);
    for (const categories of [undefined, "other"]) {
      const r = await caller(env).client.call("search", { query: { q: row!.name, ...(categories ? { categories } : {}) } as never });
      expect(JSON.stringify(r)).not.toContain(id);
    }
  });

  it("still opens, and a plan, a pitch and a save that hold it still say its name", async () => {
    const org = await signIn(env);
    const [id, other] = await seedPlaces(env, 2);
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${id!}`;
    const t = tomorrowEvening();
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "birthday", request: { planDate: t.planDate, window: t.proposedWindow, headCount: 2, cards: [{ placeId: id! }, { placeId: other! }] } },
    });
    await org.client.call("createSave", { body: { placeId: id! } });
    await hide(id!);

    expect((await caller(env).client.call("getPlace", { params: { placeId: id! } })).place.name).toBe(row!.name);
    const read = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan;
    expect(read.request!.cards.map((c) => c.name)).toContain(row!.name);
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    expect(JSON.stringify(pitches.find((p) => p.placeId === id))).toContain(row!.name);
    expect((await org.client.call("listSaves", { query: {} })).saves.map((s) => s.placeId)).toContain(id);
  });
});
