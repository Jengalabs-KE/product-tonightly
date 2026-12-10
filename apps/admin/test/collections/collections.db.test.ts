import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fakePhone } from "@tonightly/fixtures";
import { codeOf, type Who } from "../db/harness.ts";
import { venueProblems, type VenueFacts } from "../../src/collections/rules.ts";
import { CollectionsDb, defOf, definitions } from "./harness.ts";

/**
 * Every rule of the curator's collections screen, against the database (the authority). Each test
 * runs in a savepoint; the whole file is rolled back. Venues and staff are made up.
 */
const db = new CollectionsDb();
beforeAll(async () => {
  await db.open();
  await db.loadRules();
});
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

const NOT_CURATORS: Who[] = ["ops", "moderator", "member", "suspended"];

function msg(r: Awaited<ReturnType<typeof db.run>>): string {
  return r.ok ? "" : r.error.message;
}

describe("loading the rules (founder only)", () => {
  it("the founder loads the 12 rules; a curator cannot", async () => {
    expect(definitions()).toHaveLength(12);
    const before = await db.q(`select count(*)::int as n from public.app_config where key like 'collections.def.%'`);
    expect(before[0]).toMatchObject({ n: 12 });
    expect(codeOf(await db.run("curator", "collection.define", { definitions: definitions() }))).toBe("forbidden");
    const log = await db.q(`select actor, detail from public.audit_log where action = 'admin.collection.define' order by seq desc limit 1`);
    expect(log[0]!.detail).toMatchObject({ count: 12, staff_role: "founder" });
  });

  it("refuses a title over 80 characters and a maximum below the minimum", async () => {
    const d = defOf("big-table");
    const bad1 = await db.run("founder", "collection.define", { definitions: [{ ...d, title: "x".repeat(81) }] });
    expect(codeOf(bad1)).toBe("invalid");
    const bad2 = await db.run("founder", "collection.define", { definitions: [{ ...d, min_items: 9, max_items: 3 }] });
    expect(codeOf(bad2)).toBe("invalid");
  });
});

describe("starting a collection", () => {
  it("opens an empty, unpublished collection in Nairobi from its rules", async () => {
    const id = await db.start("friday-westlands");
    const row = await db.row(id);
    expect(row).toMatchObject({ published: false, published_at: null, slug: "friday-westlands", title: "Friday night in Westlands" });
    expect(row.items).toEqual([]);
    expect(await db.one(`select city_id from public.curated_collections where id = $1`, [id])).toMatchObject({ city_id: db.world.nairobi });
    expect(codeOf(await db.run("curator", "collection.start", { slug: "friday-westlands" }))).toBe("conflict");
  });

  it("an events collection starts the same way; a collection with no loaded rules is not found", async () => {
    const id = await db.start("live-music-week");
    expect(await db.row(id)).toMatchObject({ published: false, slug: "live-music-week", items: [] });
    expect(codeOf(await db.run("curator", "collection.start", { slug: "no-such-collection" }))).toBe("not_found");
  });
});

describe("events collections", () => {
  const SLUG = "live-music-week";
  const ok = () => db.confirmAll(SLUG);
  const add = (c: string, eventId: string, confirmed: string[] = ok()) => db.run("curator", "collection.addEvent", { collectionId: c, eventId, confirmed });
  async function fillEvents(c: string, n: number): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const e = await db.event();
      await db.okc("curator", "collection.addEvent", { collectionId: c, eventId: e, confirmed: ok() });
      ids.push(e);
    }
    return ids;
  }

  it("takes an upcoming live event once, with every by-hand rule confirmed, and the audit keeps it", async () => {
    const c = await db.start(SLUG);
    const e = await db.event();
    expect(msg(await add(c, e, []))).toMatch(/confirm each rule/);
    await db.okc("curator", "collection.addEvent", { collectionId: c, eventId: e, confirmed: ok() });
    expect((await db.row(c)).items).toMatchObject([{ event_id: e }]);
    expect((await db.audit("admin.collection.add", c))[0]!.detail).toMatchObject({ event_id: e, confirmed: ok() });
    expect(codeOf(await add(c, e))).toBe("conflict");
  });

  it("refuses a past, cancelled or hidden event and one in another city, with the reason", async () => {
    const c = await db.start(SLUG);
    expect(msg(await add(c, await db.event({ inDays: -3 })))).toMatch(/it is over/);
    expect(msg(await add(c, await db.event({ status: "cancelled" })))).toMatch(/it is cancelled/);
    expect(msg(await add(c, await db.event({ listing: "hidden" })))).toMatch(/its listing is hidden/);
    expect(msg(await add(c, await db.event({ cityId: null })))).toMatch(/another city/);
    expect((await db.row(c)).items).toEqual([]);
  });

  it("venues and events do not mix", async () => {
    const events = await db.start(SLUG);
    expect(msg(await db.run("curator", "collection.add", { collectionId: events, placeId: await db.venue(), confirmed: [] }))).toMatch(/holds events/);
    const places = await db.start("new-this-month");
    expect(msg(await add(places, await db.event(), []))).toMatch(/holds venues/);
    expect(codeOf(await db.run("member", "collection.addEvent", { collectionId: events, eventId: await db.event(), confirmed: ok() }))).toBe("forbidden");
  });

  it("publishes at the minimum, and a removal below it takes the collection down", async () => {
    const c = await db.start(SLUG);
    const min = defOf(SLUG).min_items;
    const ids = await fillEvents(c, min - 1);
    expect(msg(await db.run("curator", "collection.publish", { collectionId: c }))).toMatch(/too few events/);
    ids.push(...(await fillEvents(c, 1)));
    await db.okc("curator", "collection.publish", { collectionId: c });
    expect((await db.row(c)).published).toBe(true);
    const out = await db.okc("curator", "collection.removeEvent", { collectionId: c, eventId: ids[0]!, reason: "Moved to another week" });
    expect(out).toMatchObject({ items: min - 1, unpublished: true });
    expect((await db.row(c)).published).toBe(false);
  });

  it("an event cancelled after it was added stops the publish, by name", async () => {
    const c = await db.start(SLUG);
    const ids = await fillEvents(c, defOf(SLUG).min_items);
    await db.q(`update public.events set status = 'cancelled', title = 'Fixture Cancelled Night' where id = $1`, [ids[2]!]);
    expect(msg(await db.run("curator", "collection.publish", { collectionId: c }))).toMatch(/Fixture Cancelled Night \(it is cancelled\)/);
  });
});

describe("what the curator publishes reaches the app's feed", () => {
  const list = async (): Promise<string[]> =>
    (await db.q<{ id: string }>(`select id from ranking.feed(null, 'collections', jsonb_build_object('city', 'nairobi'))`)).map((r) => r.id);
  const open = async (id: string): Promise<string[]> =>
    (
      await db.q<{ id: string }>(`select id from ranking.feed(null, 'collections', jsonb_build_object('city', 'nairobi', 'collection_id', $1::text))`, [id])
    ).map((r) => r.id);

  it("a published collection of events is listed and opens with its events", async () => {
    const c = await db.start("big-events-2027");
    const ids: string[] = [];
    for (let i = 0; i < defOf("big-events-2027").min_items; i++) {
      const e = await db.event({ inDays: 40 + i });
      await db.okc("curator", "collection.addEvent", { collectionId: c, eventId: e, confirmed: db.confirmAll("big-events-2027") });
      ids.push(e);
    }
    expect(await list()).not.toContain(c);
    await db.okc("curator", "collection.publish", { collectionId: c });
    expect(await list()).toContain(c);
    expect((await open(c)).sort()).toEqual([...ids].sort());
  });

  it("a published collection of venues is listed and opens with its venues; a draft is not", async () => {
    const c = await db.start("new-this-month");
    const ids = await db.fill(c, "new-this-month", 5);
    expect(await list()).not.toContain(c);
    await db.okc("curator", "collection.publish", { collectionId: c });
    expect(await list()).toContain(c);
    expect((await open(c)).sort()).toEqual([...ids].sort());
  });

  it("publishing the real collection takes its demo stand-in down", async () => {
    const demo = randomUUID();
    await db.q(
      `insert into public.curated_collections (id, city_id, title, slug, items, published) values ($1, $2, 'New (demo)', 'demo-new-this-month', '[]', true)`,
      [demo, db.world.nairobi],
    );
    const c = await db.start("new-this-month");
    await db.fill(c, "new-this-month", 5);
    await db.okc("curator", "collection.publish", { collectionId: c });
    expect((await db.row(demo)).published).toBe(false);
  });
});

describe("adding a venue: the check date", () => {
  it("refuses a venue nobody has checked, with the reason", async () => {
    const c = await db.start("friday-westlands");
    const v = await db.venue({ checkedDaysAgo: null });
    const r = await db.run("curator", "collection.add", { collectionId: c, placeId: v, confirmed: db.confirmAll("friday-westlands") });
    expect(codeOf(r)).toBe("invalid");
    expect(msg(r)).toBe("venue refused: no person has checked it yet");
    expect((await db.row(c)).items).toHaveLength(0);
  });

  it("refuses a check older than the collection's re-check days, and says how old", async () => {
    const c = await db.start("friday-westlands"); // recheck_days = 14
    const v = await db.venue({ checkedDaysAgo: 20 });
    const r = await db.run("curator", "collection.add", { collectionId: c, placeId: v, confirmed: db.confirmAll("friday-westlands") });
    expect(codeOf(r)).toBe("invalid");
    expect(msg(r)).toBe("venue refused: its last check was 20 days ago, and this collection needs a check within 14 days");
    expect((await db.row(c)).items).toHaveLength(0);
  });

  it("accepts a check inside the window, and the window is each collection's own", async () => {
    const fri = await db.start("friday-westlands"); // 14 days
    const big = await db.start("big-table"); // 30 days
    const v13 = await db.venue({ checkedDaysAgo: 13 });
    const v20 = await db.venue({ checkedDaysAgo: 20 });
    expect(codeOf(await db.run("curator", "collection.add", { collectionId: fri, placeId: v13, confirmed: db.confirmAll("friday-westlands") }))).toBe("ok");
    expect(codeOf(await db.run("curator", "collection.add", { collectionId: fri, placeId: v20, confirmed: db.confirmAll("friday-westlands") }))).toBe("invalid");
    expect(codeOf(await db.run("curator", "collection.add", { collectionId: big, placeId: v20, confirmed: db.confirmAll("big-table") }))).toBe("ok");
  });

  it("refuses a hidden listing, a closed venue and a venue in another city", async () => {
    const c = await db.start("big-table");
    const confirmed = db.confirmAll("big-table");
    const hidden = await db.venue({ listing: "hidden" });
    const closed = await db.venue({ status: "closed_permanently" });
    const away = await db.venue();
    await db.q(`update public.places set city_id = (select id from public.cities where id <> $2 limit 1) where id = $1`, [away, db.world.nairobi]);
    expect(msg(await db.run("curator", "collection.add", { collectionId: c, placeId: hidden, confirmed }))).toMatch(/its listing is hidden/);
    expect(msg(await db.run("curator", "collection.add", { collectionId: c, placeId: closed, confirmed }))).toMatch(/it is closed permanently/);
    const otherCity = await db.q(`select 1 from public.cities where id <> $1 limit 1`, [db.world.nairobi]);
    if (otherCity.length > 0) {
      expect(msg(await db.run("curator", "collection.add", { collectionId: c, placeId: away, confirmed }))).toMatch(/another city/);
    }
  });

  it("refuses a venue a takedown request covers", async () => {
    const c = await db.start("big-table");
    const v = await db.venue();
    await db.q(
      `insert into public.takedown_requests (channel, scope, targets, due_at) values ('email', 'item', $1, now() + interval '1 day')`,
      [JSON.stringify([{ table: "places", id: v }])],
    );
    expect(msg(await db.run("curator", "collection.add", { collectionId: c, placeId: v, confirmed: db.confirmAll("big-table") }))).toBe("venue refused: a takedown request covers it");
  });
});

describe("adding a venue: opt-outs", () => {
  const add = (c: string, v: string) => db.run("curator", "collection.add", { collectionId: c, placeId: v, confirmed: db.confirmAll("big-table") });

  it("refuses a venue that said STOP, and one that paused messages", async () => {
    const c = await db.start("big-table");
    for (const col of ["opted_out_at = now(), paused = false", "opted_out_at = null, paused = true"]) {
      const v = await db.venue();
      await db.q(
        `insert into public.venue_messaging_optins (place_id, whatsapp_number, opted_in_at, how, evidence_ref) values ($1, $2, now(), 'claim_flow', 'fixture')`,
        [v, fakePhone("venue", 1)],
      );
      await db.q(`update public.venue_messaging_optins set ${col} where place_id = $1`, [v]);
      expect(msg(await add(c, v))).toBe("venue refused: the venue opted out");
      await db.q(`delete from public.venue_messaging_optins where place_id = $1`, [v]);
    }
  });

  it("refuses a venue on the discovery opt-out list (by id, and by name) and the source opt-out list", async () => {
    const c = await db.start("big-table");
    const a = await db.venue();
    await db.q(`insert into public.discovery_optouts (kind, value) values ('place_ids', $1)`, [a]);
    expect(msg(await add(c, a))).toBe("venue refused: the venue opted out");
    const b = await db.venue({ name: "Fixture Optout Name" });
    await db.q(`insert into public.discovery_optouts (kind, value) values ('venues', 'fixture optout name')`);
    expect(msg(await add(c, b))).toBe("venue refused: the venue opted out");
    const d = await db.venue();
    await db.q(`insert into public.source_optouts (pattern, scope) values ($1, 'venue')`, [d]);
    expect(msg(await add(c, d))).toBe("venue refused: the venue opted out");
  });

  it("refuses a venue opted out by an outside id (the Google place id the discovery takedown writes)", async () => {
    const c = await db.start("big-table");
    const a = await db.venue();
    await db.q(`insert into public.place_external_ids (place_id, system, external_id) values ($1, 'google', 'ChIJfixtureOutsideA')`, [a]);
    await db.q(`insert into public.discovery_optouts (kind, value) values ('place_ids', 'ChIJfixtureOutsideA')`);
    expect(msg(await add(c, a))).toBe("venue refused: the venue opted out");
    const b = await db.venue();
    await db.q(`insert into public.place_external_ids (place_id, system, external_id) values ($1, 'google', 'ChIJfixtureOutsideB')`, [b]);
    await db.q(`insert into public.source_optouts (pattern, scope) values ('ChIJfixtureOutsideB', 'venue')`);
    expect(msg(await add(c, b))).toBe("venue refused: the venue opted out");
  });

  it("matches names the way the importer does (accents, punctuation, spaces) and a domain or handle of the venue's own", async () => {
    const c = await db.start("big-table");
    const a = await db.venue({ name: "Café Deli Fixture " });
    await db.q(`insert into public.discovery_optouts (kind, value) values ('venues', 'cafe deli fixture')`);
    expect(msg(await add(c, a))).toBe("venue refused: the venue opted out");
    const b = await db.venue({ name: "Mama Fixture's Restaurant" });
    await db.q(`insert into public.source_optouts (pattern, scope) values ('Mama Fixture’s Restaurant', 'venue')`);
    expect(msg(await add(c, b))).toBe("venue refused: the venue opted out");
    const d = await db.venue();
    await db.q(`update public.places set website = 'https://optout-fixture.example/menu', instagram = '@optoutfixture' where id = $1`, [d]);
    await db.q(`insert into public.source_optouts (pattern, scope) values ('optout-fixture.example', 'domain')`);
    expect(msg(await add(c, d))).toBe("venue refused: the venue opted out");
    const e = await db.venue();
    await db.q(`update public.places set instagram = '@handlefixture' where id = $1`, [e]);
    await db.q(`insert into public.source_optouts (pattern, scope) values ('@handlefixture', 'handle')`);
    expect(msg(await add(c, e))).toBe("venue refused: the venue opted out");
  });

  it("publish refuses a member that opted out after it was added, by name", async () => {
    const c = await db.start("big-table");
    const ids = await db.fill(c, "big-table", defOf("big-table").min_items);
    const name = (await db.one<{ name: string }>(`select name from public.places where id = $1`, [ids[0]])).name;
    await db.q(`insert into public.discovery_optouts (kind, value) values ('place_ids', $1)`, [ids[0]]);
    const r = await db.run("curator", "collection.publish", { collectionId: c });
    expect(msg(r)).toContain(name);
    expect(msg(r)).toContain("the venue opted out");
  });
});

describe("adding a venue: the 'never' rules", () => {
  it("big-table never takes a walk-in-only venue", async () => {
    const c = await db.start("big-table");
    const v = await db.venue({ booking: "walk_in" });
    const r = await db.run("curator", "collection.add", { collectionId: c, placeId: v, confirmed: db.confirmAll("big-table") });
    expect(codeOf(r)).toBe("invalid");
    expect(msg(r)).toMatch(/breaks a "never" rule \(walk-in only\): it is walk-in only/);
    expect((await db.row(c)).items).toHaveLength(0);
  });

  it("family-saturday never takes an 18+ venue or one whose main business is alcohol", async () => {
    const c = await db.start("family-saturday");
    const confirmed = db.confirmAll("family-saturday");
    const adults = await db.venue({ ageLimit: 18 });
    const bar = await db.venue({ category: "drinks" });
    const park = await db.venue({ category: "family", ageLimit: 0 });
    expect(msg(await db.run("curator", "collection.add", { collectionId: c, placeId: adults, confirmed }))).toMatch(/it is 18\+/);
    expect(msg(await db.run("curator", "collection.add", { collectionId: c, placeId: bar, confirmed }))).toMatch(/main business is alcohol/);
    expect(codeOf(await db.run("curator", "collection.add", { collectionId: c, placeId: park, confirmed }))).toBe("ok");
  });

  it("after-work never takes a club", async () => {
    const c = await db.start("after-work");
    const club = await db.venue({ category: "nightlife", subcategory: "clubs" });
    expect(msg(await db.run("curator", "collection.add", { collectionId: c, placeId: club, confirmed: db.confirmAll("after-work") }))).toMatch(/it is a club/);
  });

  it("the rules no field can show must each be confirmed by the curator, and the audit keeps what they confirmed", async () => {
    const c = await db.start("friday-westlands");
    const v = await db.venue();
    const none = await db.run("curator", "collection.add", { collectionId: c, placeId: v, confirmed: [] });
    expect(codeOf(none)).toBe("invalid");
    expect(msg(none)).toMatch(/confirm each rule you checked by hand/);
    expect(msg(none)).toMatch(/must: area is westlands/);
    expect(msg(none)).toMatch(/never: venues that refused groups in the check call/);
    const some = await db.run("curator", "collection.add", { collectionId: c, placeId: v, confirmed: ["must:0"] });
    expect(codeOf(some)).toBe("invalid");
    expect((await db.row(c)).items).toHaveLength(0);
    const keys = db.confirmAll("friday-westlands");
    expect(keys).toEqual(expect.arrayContaining(["must:0", "must:1", "must:2", "never:0"]));
    await db.okc("curator", "collection.add", { collectionId: c, placeId: v, confirmed: keys });
    const log = await db.audit("admin.collection.add", c);
    expect(log).toHaveLength(1);
    expect(log[0]!.detail).toMatchObject({ slug: "friday-westlands", place_id: v, staff_role: "curator" });
    expect((log[0]!.detail as { confirmed: string[] }).confirmed.sort()).toEqual([...keys].sort());
  });
});

describe("adding a venue: size and who", () => {
  it("a venue goes in once, and a full collection takes no more", async () => {
    const c = await db.start("new-this-month"); // 5 to 12
    const [first] = await db.fill(c, "new-this-month", 12);
    const again = await db.run("curator", "collection.add", { collectionId: c, placeId: first!, confirmed: db.confirmAll("new-this-month") });
    expect(codeOf(again)).toBe("conflict");
    expect(msg(again)).toMatch(/already in this collection/);
    const extra = await db.venue();
    const full = await db.run("curator", "collection.add", { collectionId: c, placeId: extra, confirmed: db.confirmAll("new-this-month") });
    expect(codeOf(full)).toBe("conflict");
    expect(msg(full)).toMatch(/collection is full \(12 venues at most\)/);
  });

  it.each(NOT_CURATORS)("%s cannot add a venue", async (who) => {
    const c = await db.start("big-table");
    const v = await db.venue();
    expect(codeOf(await db.run(who, "collection.add", { collectionId: c, placeId: v, confirmed: db.confirmAll("big-table") }))).toBe("forbidden");
    expect((await db.row(c)).items).toHaveLength(0);
  });

  it("a venue that does not exist, or a collection that does not exist, is not found", async () => {
    const c = await db.start("big-table");
    expect(codeOf(await db.run("curator", "collection.add", { collectionId: c, placeId: randomUUID(), confirmed: db.confirmAll("big-table") }))).toBe("invalid");
    expect(codeOf(await db.run("curator", "collection.add", { collectionId: randomUUID(), placeId: randomUUID(), confirmed: [] }))).toBe("not_found");
  });
});

describe("publishing", () => {
  it("a collection below its minimum cannot be published", async () => {
    const c = await db.start("new-this-month"); // minimum 5
    await db.fill(c, "new-this-month", 4);
    const r = await db.run("curator", "collection.publish", { collectionId: c });
    expect(codeOf(r)).toBe("conflict");
    expect(msg(r)).toMatch(/too few venues to publish: 4 of at least 5/);
    expect(await db.row(c)).toMatchObject({ published: false, published_at: null });
    expect(await db.audit("admin.collection.publish", c)).toHaveLength(0);
  });

  it("publish at the minimum writes the publish date and one audit row", async () => {
    const c = await db.start("new-this-month");
    await db.fill(c, "new-this-month", 5);
    const before = Date.now();
    const out = await db.okc("curator", "collection.publish", { collectionId: c });
    const row = await db.row(c);
    expect(row.published).toBe(true);
    const at = new Date(row.published_at!).getTime();
    expect(at).toBeGreaterThan(before - 60_000);
    expect(at).toBeLessThan(Date.now() + 60_000);
    expect(new Date(String(out.published_at)).getTime()).toBe(at);
    const log = await db.audit("admin.collection.publish", c);
    expect(log).toHaveLength(1);
    expect(log[0]!.actor).toBe(db.world.users.curator);
    expect(log[0]!.detail).toMatchObject({ slug: "new-this-month", items: 5, staff_role: "curator" });
    expect(codeOf(await db.run("curator", "collection.publish", { collectionId: c }))).toBe("conflict");
  });

  it("a member whose check has run out since it was added stops the publish, by name", async () => {
    const c = await db.start("new-this-month"); // recheck 14 days
    const ids = await db.fill(c, "new-this-month", 5);
    await db.q(`update public.places set last_verified = now() - interval '40 days', name = 'Stale Fixture Cafe' where id = $1`, [ids[2]]);
    const r = await db.run("curator", "collection.publish", { collectionId: c });
    expect(codeOf(r)).toBe("conflict");
    expect(msg(r)).toMatch(/Stale Fixture Cafe \(its last check was 40 days ago/);
    expect((await db.row(c)).published).toBe(false);
  });

  it("a member that closed since it was added stops the publish", async () => {
    const c = await db.start("new-this-month");
    const ids = await db.fill(c, "new-this-month", 5);
    await db.q(`update public.places set status = 'closed_permanently' where id = $1`, [ids[0]]);
    expect(msg(await db.run("curator", "collection.publish", { collectionId: c }))).toMatch(/it is closed permanently/);
  });

  it.each(NOT_CURATORS)("%s cannot publish or unpublish", async (who) => {
    const c = await db.start("new-this-month");
    await db.fill(c, "new-this-month", 5);
    expect(codeOf(await db.run(who, "collection.publish", { collectionId: c }))).toBe("forbidden");
    expect(await db.row(c)).toMatchObject({ published: false, published_at: null });
    await db.okc("curator", "collection.publish", { collectionId: c });
    expect(codeOf(await db.run(who, "collection.unpublish", { collectionId: c, reason: "Trying it" }))).toBe("forbidden");
    expect((await db.row(c)).published).toBe(true);
    expect(await db.audit("admin.collection.unpublish", c)).toHaveLength(0);
  });

  it("the founder can publish and unpublish too", async () => {
    const c = await db.start("new-this-month");
    await db.fill(c, "new-this-month", 5);
    await db.okc("founder", "collection.publish", { collectionId: c });
    await db.okc("founder", "collection.unpublish", { collectionId: c, reason: "Founder check" });
    expect((await db.row(c)).published).toBe(false);
  });
});

describe("unpublishing and the feed table", () => {
  it("unpublish needs a reason, clears the publish date, writes an audit row and hides the collection from the feed", async () => {
    const c = await db.start("new-this-month");
    await db.fill(c, "new-this-month", 5);
    await db.okc("curator", "collection.publish", { collectionId: c });
    // What the feed reads: curated_collections where published, as an app user (anon) sees it.
    const feed = () => db.asUser("member", `select id from public.curated_collections where published and id = $1`, [c]);
    expect(await feed()).toHaveLength(1);

    expect(codeOf(await db.run("curator", "collection.unpublish", { collectionId: c }))).toBe("invalid");
    expect(codeOf(await db.run("curator", "collection.unpublish", { collectionId: c, reason: "ab" }))).toBe("invalid");
    await db.okc("curator", "collection.unpublish", { collectionId: c, reason: "Two venues closed this week" });
    expect(await db.row(c)).toMatchObject({ published: false, published_at: null });
    expect(await feed()).toHaveLength(0);
    // Not even listed to a signed-in person who is not staff; staff still see it to fix it.
    expect(await db.asUser("member", `select id from public.curated_collections where id = $1`, [c])).toHaveLength(0);
    expect(await db.asUser("curator", `select id from public.curated_collections where id = $1`, [c], null)).toHaveLength(1);
    const log = await db.audit("admin.collection.unpublish", c);
    expect(log).toHaveLength(1);
    expect(log[0]!.actor).toBe(db.world.users.curator);
    expect(log[0]!.detail).toMatchObject({ reason: "Two venues closed this week", staff_role: "curator" });
    expect(codeOf(await db.run("curator", "collection.unpublish", { collectionId: c, reason: "Again please" }))).toBe("conflict");
  });
});

describe("removing a venue", () => {
  it("drops the venue and writes an audit row with the reason; a reason is required", async () => {
    const c = await db.start("new-this-month");
    const ids = await db.fill(c, "new-this-month", 6);
    expect(codeOf(await db.run("curator", "collection.remove", { collectionId: c, placeId: ids[0]!, reason: "" }))).toBe("invalid");
    const out = await db.okc("curator", "collection.remove", { collectionId: c, placeId: ids[0]!, reason: "Closed for refurbishment" });
    expect(out).toMatchObject({ items: 5, unpublished: false });
    expect((await db.row(c)).items.map((i) => i.place_id)).not.toContain(ids[0]);
    expect((await db.audit("admin.collection.remove", c))[0]!.detail).toMatchObject({ place_id: ids[0], reason: "Closed for refurbishment", items_left: 5 });
    expect(codeOf(await db.run("curator", "collection.remove", { collectionId: c, placeId: ids[0]!, reason: "Again" }))).toBe("not_found");
  });

  it("removing from a published collection below its minimum takes it down the same moment", async () => {
    const c = await db.start("new-this-month");
    const ids = await db.fill(c, "new-this-month", 5);
    await db.okc("curator", "collection.publish", { collectionId: c });
    const out = await db.okc("curator", "collection.remove", { collectionId: c, placeId: ids[1]!, reason: "Opted out of featuring" });
    expect(out).toMatchObject({ items: 4, unpublished: true });
    expect(await db.row(c)).toMatchObject({ published: false, published_at: null });
    const log = await db.audit("admin.collection.unpublish", c);
    expect(log).toHaveLength(1);
    expect(log[0]!.detail).toMatchObject({ automatic: true, items_left: 4 });
    expect(await db.asUser("member", `select id from public.curated_collections where published and id = $1`, [c])).toHaveLength(0);
  });

  it("a venue can still be taken out when the rules are missing; a live collection then comes down", async () => {
    const c = await db.start("new-this-month");
    const ids = await db.fill(c, "new-this-month", 5);
    await db.okc("curator", "collection.publish", { collectionId: c });
    await db.q(`delete from public.app_config where key = 'collections.def.new_this_month'`);
    const out = await db.okc("curator", "collection.remove", { collectionId: c, placeId: ids[0]!, reason: "Opted out" });
    expect(out).toMatchObject({ items: 4, unpublished: true });
    expect(await db.row(c)).toMatchObject({ published: false, published_at: null });
    expect((await db.audit("admin.collection.unpublish", c))[0]!.detail).toMatchObject({ automatic: true });
  });

  it("a collection stays published when the removal leaves it at or above the minimum", async () => {
    const c = await db.start("new-this-month");
    const ids = await db.fill(c, "new-this-month", 6);
    await db.okc("curator", "collection.publish", { collectionId: c });
    expect(await db.okc("curator", "collection.remove", { collectionId: c, placeId: ids[0]!, reason: "Closed down" })).toMatchObject({ unpublished: false });
    expect((await db.row(c)).published).toBe(true);
  });

  it.each(NOT_CURATORS)("%s cannot remove a venue", async (who) => {
    const c = await db.start("new-this-month");
    const [v] = await db.fill(c, "new-this-month", 1);
    expect(codeOf(await db.run(who, "collection.remove", { collectionId: c, placeId: v!, reason: "No reason" }))).toBe("forbidden");
  });
});

describe("the screen's checks and the database give the same answers", () => {
  it("venueProblems (TypeScript) equals private.admin_collection_problems (SQL) for each kind of venue", async () => {
    const kinds = [
      { checkedDaysAgo: 1 },
      { checkedDaysAgo: null },
      { checkedDaysAgo: 40 },
      { listing: "hidden" },
      { status: "closed_temporarily" },
      { booking: "walk_in" },
      { ageLimit: 21, category: "nightlife", subcategory: "clubs" },
      { category: "drinks", checkedDaysAgo: 20 },
      { ageLimit: 18, booking: "walk_in", status: "closed_permanently", checkedDaysAgo: null },
      { optout: "list" },
      { optout: "stop", status: "closed_temporarily", checkedDaysAgo: 20 },
    ];
    for (const slug of ["big-table", "family-saturday", "after-work", "friday-westlands"]) {
      const def = defOf(slug);
      const defJson = { recheck_days: def.recheck_days, never: def.never };
      for (const k of kinds) {
        const { optout, ...venueOpts } = k as typeof k & { optout?: string };
        const id = await db.venue(venueOpts);
        if (optout === "list") await db.q(`insert into public.discovery_optouts (kind, value) values ('place_ids', $1)`, [id]);
        if (optout === "stop") {
          await db.q(
            `insert into public.venue_messaging_optins (place_id, whatsapp_number, opted_in_at, opted_out_at, how, evidence_ref) values ($1, $2, now(), now(), 'claim_flow', 'fixture')`,
            [id, fakePhone("venue", 2)],
          );
        }
        const row = await db.one<VenueFacts>(
          `select id, name, locality, listing_status, status, last_verified, city_id, category, subcategory, booking_method, age_limit,
                  (exists (select 1 from public.venue_messaging_optins o where o.place_id = places.id and (o.opted_out_at is not null or o.paused))
                   or private.admin_venue_opted_out(places.id)) as opted_out
             from public.places where id = $1`,
          [id],
        );
        const sql = (await db.one<{ p: string[] }>(`select private.admin_collection_problems($1::jsonb, $2, $3) as p`, [JSON.stringify(defJson), id, db.world.nairobi])).p;
        expect(venueProblems(def, row, db.world.nairobi), `${slug} ${JSON.stringify(k)}`).toEqual(sql);
      }
    }
  });
});
