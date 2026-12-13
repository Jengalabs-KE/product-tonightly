/**
 * Trending now, end to end on the database: real counts → the hourly job (scoring in trending.ts) →
 * the admin queue → one-tap publish → the feed. Everything runs in a rolled-back transaction, in a
 * made-up city of its own, so the fixture world's activity never mixes in.
 */
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hourOf, readTrendingFeed, runTrendingHourly } from "../../src/trendingJob.js";
import { inTx, newPerson, openDb } from "./setup.js";

let db: pg.Client;
beforeAll(async () => {
  db = await openDb();
});
afterAll(async () => {
  await db?.end();
});

const H = hourOf(new Date(Date.now() - 3_600_000));
const ago = (h: number) => new Date(H.getTime() - h * 3_600_000).toISOString();

async function world() {
  const city = (await db.query<{ id: string }>(
    "insert into public.cities (slug, name, country, time_zone, currency) values ('pltrend-db', 'Test Trend Town', 'KE', 'Africa/Nairobi', 'KES') returning id",
  )).rows[0]!.id;
  const place = async (name: string) =>
    (await db.query<{ id: string }>(
      `insert into public.places (name, category, location, listing_status, source_ids, city_id)
       values ($1, 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography, 'live', '{}', $2) returning id`,
      [name, city],
    )).rows[0]!.id;
  const people: string[] = [];
  for (let i = 0; i < 8; i++) {
    const id = await newPerson(db);
    await db.query("insert into pseudo.pseudonym_keys (user_id) values ($1) on conflict do nothing", [id]);
    people.push(id);
  }
  return { city, place, people };
}

async function save(person: string, placeId: string, hoursAgo: number) {
  await db.query("insert into public.saves (user_id, place_id, created_at) values ($1, $2, $3)", [person, placeId, ago(hoursAgo)]);
}
async function tap(person: string, placeId: string, hoursAgo: number) {
  await db.query(
    `insert into public.events_raw (pseudo_user_id, name, occurred_at, place_id, properties)
     select pseudo_id, 'outbound_link_tapped', $3, $2, '{"kind":"menu"}' from pseudo.pseudonym_keys where user_id = $1`,
    [person, placeId, ago(hoursAgo)],
  );
}
async function publishAll(city: string) {
  const staff = await newPerson(db);
  await db.query("insert into public.staff_roles (user_id, role) values ($1, 'curator')", [staff]);
  const { rows } = await db.query<{ id: string }>("select id from ranking.trending_entries where city_id = $1 and status = 'waiting'", [city]);
  for (const r of rows) await db.query("select private.admin_trending_decide($1, $2, 'publish')", [staff, r.id]);
  return rows.length;
}

describe("Trending now on the database", () => {
  it("never lists an everyday place, however busy, also one that stops being a going-out place", async () => {
    await inTx(db, async () => {
      const { city, place, people } = await world();
      const bar = await place("Test Busy Bar");
      const mart = await place("Test Busy Mart");
      const desks = await place("Test Busy Desks");
      await db.query("update public.places set category = 'other', subcategory = 'supermarket' where id = $1", [mart]);
      await db.query("update public.places set category = 'business', subcategory = 'coworking_space' where id = $1", [desks]);
      // Two kinds of activity from several people: what it takes to trend.
      for (const [i, p] of people.slice(0, 6).entries()) {
        for (const id of [bar, mart, desks]) await save(p, id, 1 + i);
      }
      for (const p of people.slice(0, 3)) {
        for (const id of [bar, mart, desks]) await tap(p, id, 2);
      }
      await runTrendingHourly(db, H);
      const queued = (await db.query<{ itemId: string }>('select item_id as "itemId" from ranking.trending_entries where city_id = $1', [city])).rows;
      expect(queued.map((q) => q.itemId)).toEqual([bar]);
      expect(await publishAll(city)).toBe(1);
      expect((await readTrendingFeed(db, city, "place")).map((x) => x.id)).toEqual([bar]);
      await db.query("update public.places set category = 'other' where id = $1", [bar]);
      expect(await readTrendingFeed(db, city, "place")).toEqual([]);
    });
  });

  it("cold start: no activity gives an empty feed and an empty queue", async () => {
    await inTx(db, async () => {
      const { city, place } = await world();
      await place("Test Quiet Bar");
      const run = await runTrendingHourly(db, H);
      expect(run.hour).toBe(H.toISOString());
      expect(await readTrendingFeed(db, city, "place")).toEqual([]);
      expect((await db.query("select 1 from ranking.trending_entries where city_id = $1", [city])).rows).toEqual([]);
    });
  });

  it("recent real signals rank higher than the same signals a week ago, and both queue with reasons", async () => {
    await inTx(db, async () => {
      const { city, place, people } = await world();
      const fresh = await place("Test Fresh Bar");
      const stale = await place("Test Stale Bar");
      for (const [i, p] of people.slice(0, 6).entries()) {
        await save(p, fresh, 1 + i);
        await save(p, stale, 140 + i);
      }
      for (const p of people.slice(0, 3)) {
        await tap(p, fresh, 2);
        await tap(p, stale, 141);
      }
      await runTrendingHourly(db, H);
      const list = (await db.query<{ id: string; rank: number }>("select id, rank from ranking.trending_lists where city_id = $1 order by rank", [city])).rows;
      expect(list.map((r) => r.id)).toEqual([fresh, stale]);
      const queue = (await db.query<{ item_id: string; why: string; reason_text: string; status: string }>(
        "select item_id, why, reason_text, status from ranking.trending_entries where city_id = $1 order by rank", [city])).rows;
      expect(queue.map((q) => [q.item_id, q.why, q.status])).toEqual([[fresh, "entered", "waiting"], [stale, "entered", "waiting"]]);
      expect(queue[0]!.reason_text).toBe("New on the list at #1 · 6 saves, 3 ticket or menu taps");
      // Nothing shows until a person publishes it.
      expect(await readTrendingFeed(db, city, "place")).toEqual([]);
    });
  });

  it("a published item shows in the feed; the next hour's run queues nothing twice", async () => {
    await inTx(db, async () => {
      const { city, place, people } = await world();
      const bar = await place("Test Busy Bar");
      for (const [i, p] of people.slice(0, 5).entries()) {
        await save(p, bar, 1 + i);
        await tap(p, bar, 1 + i);
      }
      await runTrendingHourly(db, H);
      expect(await publishAll(city)).toBe(1);
      const feed = await readTrendingFeed(db, city, "place");
      expect(feed.map((f) => [f.id, f.rank])).toEqual([[bar, 1]]);
      expect(feed[0]!.reasons).toEqual([{ signal: "link_out", count: 5 }, { signal: "save", count: 5 }]);
      const again = await runTrendingHourly(db, H);
      expect(again.queued).toBe(0);
      expect((await readTrendingFeed(db, city, "place")).map((f) => f.id)).toEqual([bar]);
    });
  });

  it("one account alone cannot put a place on the list; three different people can (finding 7)", async () => {
    await inTx(db, async () => {
      const { city, place, people } = await world();
      const own = await place("Test Own Venue Bar");
      const liked = await place("Test Liked Bar");
      // One account: a save and a link tap a day for six days. Enough counts and two signals.
      await save(people[0]!, own, 1);
      for (let d = 0; d < 6; d++) await tap(people[0]!, own, 2 + 24 * d);
      // Three people: a save and a tap each.
      for (const p of people.slice(1, 4)) {
        await save(p, liked, 1);
        await tap(p, liked, 2);
      }
      await runTrendingHourly(db, H);
      const list = (await db.query<{ id: string }>("select id from ranking.trending_lists where city_id = $1 order by rank", [city])).rows;
      expect(list.map((r) => r.id)).toEqual([liked]);
      const queue = (await db.query<{ item_id: string }>("select item_id from ranking.trending_entries where city_id = $1", [city])).rows;
      expect(queue.map((q) => q.item_id)).toEqual([liked]);
    });
  });

  it("a published item that climbs moves up the feed on the next run, without a second queue entry", async () => {
    await inTx(db, async () => {
      const { city, place, people } = await world();
      const bars: string[] = [];
      for (let i = 0; i < 5; i++) bars.push(await place(`Test Bar ${i}`));
      // Hour 1: bars 0..3 lead, bar 4 is last with a little activity.
      for (const [b, id] of bars.entries()) {
        const n = b === 4 ? 3 : 6;
        for (const p of people.slice(0, n)) {
          await save(p, id, 30);
          await tap(p, id, 30);
        }
      }
      const earlier = new Date(H.getTime() - 3_600_000);
      await runTrendingHourly(db, earlier);
      const before = (await db.query<{ rank: number }>("select rank from ranking.trending_lists where id = $1", [bars[4]])).rows[0]!.rank;
      expect(before).toBe(5);
      // Staff publish all five.
      await publishAll(city);
      // Hour 2: bar 4 gets a rush of fresh activity.
      for (const p of people) {
        await db.query("insert into public.takes (place_id, author_id, overall, body, status, created_at) values ($1, $2, 4.5, 'Test take', 'live', $3)", [bars[4], p, ago(0.5)]);
      }
      const run = await runTrendingHourly(db, H);
      expect(run.queued).toBe(0); // bar 4 is already published: never queued twice
      const rank = (await db.query<{ rank: number }>("select rank from ranking.trending_lists where id = $1", [bars[4]])).rows[0]!.rank;
      expect(rank).toBe(1);
      expect((await readTrendingFeed(db, city, "place"))[0]!.id).toBe(bars[4]);
    });
  });
});
