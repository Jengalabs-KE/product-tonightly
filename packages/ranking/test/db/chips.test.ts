import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SearchFilters } from "../../src/types.js";
import { AT, inTx, newPerson, openDb, ranking } from "./setup.js";

/**
 * pt26 (plan/17 T26): the Explore quick chips on the search SQL. Open now, distance, price, rating and
 * the vibe tags each narrow the results; together they mean all of them; unknown hours, price or
 * rating never pass a chip; going-out places are the default (main's rule, ps13), so an everyday place
 * (category other) shows only when category other is asked, and Explore's goingOut never lets one in;
 * a vibe chip only counts tags from live Takes. Made-up places in a made-up city, rolled back after each test.
 * Run with the other database tests: `pnpm --filter @tonightly/ranking test:db`.
 */

const OPEN = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["10:00", "23:00"]]]));
const CENTRE = { lat: -1.2921, lng: 36.8219 };

let db: pg.Client;
beforeAll(async () => {
  db = await openDb();
});
afterAll(async () => {
  await db.end();
});

const idOf = async (sql: string, values: unknown[] = []) => (await db.query<{ id: string }>(sql, values)).rows[0]!.id;

interface Spec {
  name: string;
  category?: string;
  /** Metres north of the centre. */
  north?: number;
  hours?: unknown;
  priceMinor?: number | null;
  /** Five Takes at this overall (enough for a shown rating), with these tags. */
  rated?: number;
  takeTags?: string[];
  /** Tags the venue added (not from Takes). */
  venueTags?: string[];
}

/** A made-up city with four places around one point (AT is a Friday, 19:00 in Nairobi). */
async function town() {
  const city = await idOf(
    `insert into public.cities (slug, name, country, time_zone, currency, centre)
     values ('pt26-db', 'Test Chip Town', 'KE', 'Africa/Nairobi', 'KES',
             extensions.st_setsrid(extensions.st_makepoint($1, $2), 4326)::extensions.geography) returning id`,
    [CENTRE.lng, CENTRE.lat],
  );
  const place = async (s: Spec) => {
    const lat = CENTRE.lat + (s.north ?? 0) / 111_000;
    const id = await idOf(
      `insert into public.places (name, category, location, listing_status, source_ids, city_id, hours, price_per_head_minor, currency)
       values ($1, $2, extensions.st_setsrid(extensions.st_makepoint($3, $4), 4326)::extensions.geography, 'live', '{}', $5, $6, $7, 'KES')
       returning id`,
      [s.name, s.category ?? "food", CENTRE.lng, lat, city, s.hours === undefined ? null : JSON.stringify(s.hours), s.priceMinor ?? null],
    );
    await db.query("update public.places set city_id = $2 where id = $1", [id, city]);
    for (const tag of s.venueTags ?? []) {
      await db.query("insert into public.place_tags (place_id, tag_id, origin, count) select $1, id, 'venue', 1 from public.tags where slug = $2", [id, tag]);
    }
    if (s.rated !== undefined || s.takeTags?.length) {
      for (let i = 0; i < 5; i++) {
        const who = await newPerson(db);
        await db.query("insert into public.takes (place_id, author_id, overall, body, tags) values ($1, $2, $3, 'Test take', $4)",
          [id, who, s.rated ?? 4, s.takeTags ?? []]);
      }
    }
    return id;
  };
  // A: open, KSh 1,500 a head, rated 4.5, chill and date night from Takes, at the centre.
  const a = await place({ name: "Test Alpha Grill", hours: OPEN, priceMinor: 150_000, rated: 4.5, takeTags: ["chill", "good-for-dates"] });
  // B: nothing known (no hours, no price, no Takes); the venue calls itself chill. 500 m away.
  const b = await place({ name: "Test Bravo Diner", north: 500, venueTags: ["chill"] });
  // C: everyday (a shop): open, priced, rated 4.5, chill from Takes. At the centre.
  const c = await place({ name: "Test Charlie Store", category: "other", hours: OPEN, priceMinor: 100_000, rated: 4.5, takeTags: ["chill"] });
  // D: drinks, open, KSh 4,000 a head, rated 3, with friends from Takes, 5 km away.
  const d = await place({ name: "Test Delta Bar", category: "drinks", north: 5000, hours: OPEN, priceMinor: 400_000, rated: 3, takeTags: ["with-friends"] });
  await db.query("select ranking.refresh_places($1::uuid[])", [[a, b, c, d]]);
  return { a, b, c, d };
}

/** What Explore sends: goingOut, unless the test turns it off with false (a caller that sends nothing new). */
async function find(filters: SearchFilters, goingOut = true, q?: string): Promise<string[]> {
  const r = await ranking(db).search(null, {
    city: "pt26-db", lat: CENTRE.lat, lng: CENTRE.lng, at: AT, kinds: ["place"], limit: 49, q,
    filters: { ...filters, ...(goingOut ? { goingOut } : {}) },
  });
  return r.results.map((x) => x.id).sort();
}
const sorted = (...ids: string[]) => [...ids].sort();

const CHIPS: Record<string, SearchFilters> = {
  open: { openNow: true },
  distance: { radiusKm: 2 },
  price: { maxPriceMinor: 250_000 },
  rating: { minRating: 4 },
  chill: { vibes: ["chill"] },
};

describe("Explore chips on search", () => {
  it("with no chip, going-out is the default: the everyday place is left out with or without goingOut, and comes back when category other is asked", () =>
    inTx(db, async () => {
      const { a, b, c, d } = await town();
      expect(await find({})).toEqual(sorted(a, b, d));
      // A caller that sends no goingOut gets the same list (main's rule: going-out places by default).
      expect(await find({}, false)).toEqual(sorted(a, b, d));
      // Everyday places come back only when category other is asked (and goingOut is not sent).
      expect(await find({ categories: ["other"] }, false)).toContain(c);
    }));

  it("typed \"nightlife\" with goingOut narrows to nightlife (the word's category is kept)", () =>
    inTx(db, async () => {
      const { a, b, d } = await town();
      const nl = await idOf(
        `insert into public.places (name, category, location, listing_status, source_ids, city_id, currency)
         select 'Test Echo Club', 'nightlife', location, 'live', '{}', city_id, 'KES' from public.places where id = $1 returning id`, [a]);
      await db.query("select ranking.refresh_places($1::uuid[])", [[nl]]);
      expect(await find({}, true, "nightlife")).toEqual([nl]);
      expect(a).not.toBe(nl);
      expect([b, d]).not.toContain(nl);
    }));

  it("everyday places cannot use up the limit: goingOut still fills the list", () =>
    inTx(db, async () => {
      const { a, b, d } = await town();
      const cityId = await idOf("select city_id as id from public.places where id = $1", [a]);
      // Twelve everyday places closer to the centre than any going-out one.
      const ids: string[] = [];
      for (let i = 0; i < 12; i++) {
        ids.push(await idOf(
          `insert into public.places (name, category, location, listing_status, source_ids, city_id, currency)
           values ($1, 'other', extensions.st_setsrid(extensions.st_makepoint($2, $3), 4326)::extensions.geography, 'live', '{}', $4, 'KES') returning id`,
          [`Test Shop ${i}`, CENTRE.lng, CENTRE.lat - (i + 1) / 111_000, cityId]));
      }
      await db.query("select ranking.refresh_places($1::uuid[])", [ids]);
      const r = await ranking(db).search(null, { city: "pt26-db", lat: CENTRE.lat, lng: CENTRE.lng, at: AT, kinds: ["place"], limit: 3, filters: { goingOut: true } });
      expect(r.results.map((x) => x.id).sort()).toEqual(sorted(a, b, d));
    }));

  it("each chip narrows the results on its own", () =>
    inTx(db, async () => {
      const { a, b, d } = await town();
      const all = await find({});
      expect(await find(CHIPS.open!)).toEqual(sorted(a, d));
      expect(await find(CHIPS.distance!)).toEqual(sorted(a, b));
      expect(await find(CHIPS.price!)).toEqual([a]);
      expect(await find(CHIPS.rating!)).toEqual([a]);
      expect(await find(CHIPS.chill!)).toEqual([a]);
      for (const f of Object.values(CHIPS)) expect((await find(f)).length).toBeLessThan(all.length);
    }));

  it("open now leaves out unknown hours; price leaves out no price; rating leaves out no rating", () =>
    inTx(db, async () => {
      const { b } = await town();
      for (const f of [CHIPS.open!, CHIPS.price!, CHIPS.rating!, { maxPriceBand: 4 as const }, { minRating: 0.5 }]) {
        expect(await find(f)).not.toContain(b);
      }
    }));

  it("a rating chip uses the shown rating: under the Take count for a number, a place has no rating", () =>
    inTx(db, async () => {
      const { a } = await town();
      await db.query("update public.takes set status = 'removed' where place_id = $1 and id in (select id from public.takes where place_id = $1 limit 1)", [a]);
      await db.query("select ranking.refresh_places($1::uuid[])", [[a]]);
      expect(await find(CHIPS.rating!)).toEqual([]);
    }));

  it("two or more chips mean all of them", () =>
    inTx(db, async () => {
      const { a, d } = await town();
      expect(await find({ ...CHIPS.open, ...CHIPS.distance })).toEqual([a]);
      expect(await find({ ...CHIPS.open, minRating: 3 })).toEqual(sorted(a, d));
      expect(await find({ ...CHIPS.open, minRating: 3, ...CHIPS.price })).toEqual([a]);
      expect(await find({ vibes: ["chill", "good-for-dates"] })).toEqual([a]);
      expect(await find({ vibes: ["chill", "with-friends"] })).toEqual([]);
      expect(await find({ ...CHIPS.open, ...CHIPS.distance, ...CHIPS.price, ...CHIPS.rating, ...CHIPS.chill })).toEqual([a]);
    }));

  it("no chip combination brings back the everyday place", () =>
    inTx(db, async () => {
      const { c } = await town();
      const keys = Object.keys(CHIPS);
      for (let mask = 0; mask < 1 << keys.length; mask++) {
        const f = Object.assign({}, ...keys.filter((_, i) => mask & (1 << i)).map((k) => CHIPS[k])) as SearchFilters;
        expect(await find(f), JSON.stringify(f)).not.toContain(c);
      }
    }));

  it("a vibe chip counts only live Takes, and the place goes when the last live Take with the vibe goes", () =>
    inTx(db, async () => {
      const { a, b } = await town();
      expect(await find({ vibes: ["good-for-dates"] })).toEqual([a]);
      expect(await find(CHIPS.chill!)).not.toContain(b); // the venue's own "chill" is not a Take
      await db.query("update public.takes set status = 'removed' where place_id = $1", [a]);
      expect(await find({ vibes: ["good-for-dates"] })).toEqual([]);
      expect(await find(CHIPS.chill!)).toEqual([]);
    }));

  it("vibe and rating chips are for places: events are left out", () =>
    inTx(db, async () => {
      await town();
      const r = await ranking(db).search(null, { city: "pt26-db", lat: CENTRE.lat, lng: CENTRE.lng, at: AT, filters: { vibes: ["chill"] } });
      expect(r.results.every((x) => x.kind === "place")).toBe(true);
    }));
});
