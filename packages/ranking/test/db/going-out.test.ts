/**
 * Going-out places only: search and every feed leave out everyday places (shops, offices, clinics)
 * unless the category "other" is asked. Made-up places, in a rolled-back transaction.
 */
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FEEDS } from "../../src/types.js";
import { AT, inTx, newPerson, openDb, ranking } from "./setup.js";

let db: pg.Client;
beforeAll(async () => {
  db = await openDb();
});
afterAll(async () => {
  await db?.end();
});

const here = { lat: -1.2676, lng: 36.8108 };
const nairobi = "(select id from public.cities where slug = 'nairobi')";
/** In every made-up name, so a search by name finds these and nothing else. */
const WORD = "Zzgoing";

async function place(name: string, category: string, subcategory: string, status = "open"): Promise<string> {
  const opening = status === "opening_soon";
  return (await db.query<{ id: string }>(
    `insert into public.places (name, category, subcategory, location, city_id, listing_status, status, first_seen, last_verified,
                                confidence, booking_method, hours, opens_on)
     values ($1, $2, $3, extensions.st_setsrid(extensions.st_makepoint($4, $5), 4326)::extensions.geography, ${nairobi}, 'live', $6,
             $7::timestamptz - interval '2 days', $7::timestamptz - interval '1 day', 0.95, 'walk_in',
             '{"fri":[["10:00","23:59"]]}', case when $8 then ($7::timestamptz + interval '20 days')::date end)
     returning id`,
    [`${WORD} ${name}`, category, subcategory, here.lng + 0.0003, here.lat, status, AT, opening])).rows[0]!.id;
}

/** One going-out place, and one each of the three kinds of everyday place. */
async function four() {
  const kitchen = await place("Kitchen", "food", "restaurant");
  const mart = await place("Mart", "other", "supermarket");
  const desks = await place("Desks", "business", "coworking_space");
  // The vendor import writes the type with a space.
  const suites = await place("Suites", "business", "business center");
  return { kitchen, everyday: [mart, desks, suites], mart };
}

const found = async (r: ReturnType<typeof ranking>, categories?: string[], q: string | undefined = WORD) =>
  (await r.search(null, { q, kinds: ["place"], at: AT, ...here, limit: 49, filters: categories ? { categories } : undefined }))
    .results.map((x) => x.id);

describe("search", () => {
  it("returns no everyday place by default, by name or when browsing", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const p = await four();
      expect(await found(r)).toEqual([p.kitchen]);
      const browsed = (await r.search(null, { kinds: ["place"], at: AT, ...here, limit: 49, filters: { radiusKm: 0.2 } })).results.map((x) => x.id);
      expect(browsed).toContain(p.kitchen);
      for (const id of p.everyday) expect(browsed).not.toContain(id);
      // No going-out place of ours is "business": search falls back to other business places, never the offices.
      const business = await found(r, ["business"]);
      for (const id of p.everyday) expect(business).not.toContain(id);
      expect(await found(r, ["food"])).toEqual([p.kitchen]);
    });
  });

  it("returns everyday places when the category other is asked", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const p = await four();
      expect((await found(r, ["other"])).sort()).toEqual([...p.everyday].sort());
      expect((await found(r, ["food", "other"])).sort()).toEqual([p.kitchen, ...p.everyday].sort());
      const browsed = await found(r, ["other"], undefined);
      for (const id of p.everyday) expect(browsed).toContain(id);
      expect(browsed).not.toContain(p.kitchen);
    });
  });
});

describe("feeds", () => {
  it("no feed returns an everyday place", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const p = await four();
      const me = await newPerson(db);
      for (const viewer of [null, me]) {
        for (const feed of FEEDS) {
          const ids = (await r.feed(viewer, feed, { at: AT, ...here, pageSize: 50 })).items.map((i) => i.id);
          for (const id of p.everyday) expect(ids, feed).not.toContain(id);
        }
      }
      const near = (await r.feed(null, "nearby", { at: AT, ...here, pageSize: 50 })).items.map((i) => i.id);
      expect(near).toContain(p.kitchen);
    });
  });

  it("a curated collection shows and counts only its going-out places", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const p = await four();
      const id = (await db.query<{ id: string }>(
        `insert into public.curated_collections (city_id, occasion, title, items, published)
         values (${nairobi}, 'made-up', 'Made-up mixed list', $1::jsonb, true) returning id`,
        [JSON.stringify([p.kitchen, ...p.everyday].map((place_id) => ({ place_id })))])).rows[0]!.id;
      expect((await r.feed(null, "collections", { at: AT, collectionId: id })).items.map((i) => i.id)).toEqual([p.kitchen]);
      const card = (await r.feed(null, "collections", { at: AT, pageSize: 50 })).items.find((i) => i.id === id);
      expect(card?.display).toMatchObject({ places: 1 });
    });
  });

  it("Opening soon, which reads places its own way, leaves an office out", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const cafe = await place("New Cafe", "food", "cafe", "opening_soon");
      const office = await place("New Desks", "business", "coworking_space", "opening_soon");
      const shop = await place("New Mart", "other", "supermarket", "opening_soon");
      const items = (await r.feed(null, "opening_soon", { at: AT, ...here, pageSize: 50 })).items;
      const ids = items.map((i) => i.id);
      expect(ids).toContain(cafe);
      expect(ids).not.toContain(office);
      expect(ids).not.toContain(shop);
      // Each card draws its own place.
      for (const i of items) {
        const row = (await db.query<{ name: string }>("select name from public.places where id = $1", [i.id])).rows[0]!;
        expect(i.display.name).toBe(row.name);
      }
    });
  });

  it("a friend's Take on an everyday place is not shown", async () => {
    await inTx(db, async () => {
      const r = ranking(db);
      const p = await four();
      const me = await newPerson(db);
      const friend = await newPerson(db);
      await db.query("insert into public.follows (follower_id, followed_id) values ($1, $2)", [me, friend]);
      const take = async (placeId: string) =>
        (await db.query<{ id: string }>(
          "insert into public.takes (place_id, author_id, overall, body, status, created_at) values ($1, $2, 4, 'Made-up take', 'live', $3::timestamptz - interval '1 day') returning id",
          [placeId, friend, AT])).rows[0]!.id;
      const atKitchen = await take(p.kitchen);
      const atMart = await take(p.mart);
      const ids = (await r.feed(me, "friends", { at: AT, pageSize: 50 })).items.map((i) => i.id);
      expect(ids).toContain(atKitchen);
      expect(ids).not.toContain(atMart);
    });
  });
});
