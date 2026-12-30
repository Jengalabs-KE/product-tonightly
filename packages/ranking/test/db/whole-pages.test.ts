/**
 * pxsearch1-fix1: a list is whole over its pages, asked for as the phone asks (docs in
 * .review/pxsearch1-r1.md, majors 1 and 2). Made-up places in a made-up city, in a rolled-back
 * transaction.
 *
 * What the phone sends (apps/mobile/src/features/search/model.ts, `toQuery`): with "Everything" on it
 * names no kind. It asks for 20 rows, and for the next page it skips as many rows as it holds
 * (SearchScreen.tsx, `loadMore`). It goes on while the answer says that there is more.
 */
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SearchFilters, SearchRequest, SearchResult } from "../../src/types.js";
import { AT, inTx, openDb, ranking } from "./setup.js";

let db: pg.Client;
beforeAll(async () => {
  db = await openDb();
});
afterAll(async () => {
  await db?.end();
});

const CITY = "pxs-pages";
const POINT = "extensions.st_setsrid(extensions.st_makepoint(35.3, 0.5 + i * $STEP), 4326)::extensions.geography";
const PHONE_PAGE = 20;

async function city() {
  await db.query(
    `insert into public.cities (slug, name, country, time_zone, currency, centre)
     values ($1, 'Test Pages', 'KE', 'Africa/Nairobi', 'KES', extensions.st_setsrid(extensions.st_makepoint(35.3, 0.5), 4326)::extensions.geography)`,
    [CITY],
  );
}

/** `n` places northwards from the centre, `step` degrees apart. IDs run the other way: the nearest has the highest. */
async function places(n: number, step: string, matches: boolean): Promise<string[]> {
  const ids = (await db.query<{ id: string }>(
    `insert into public.places (id, name, category, subcategory, location, city_id, listing_status, status, booking_method, price_band, first_seen)
     select (lpad(to_hex(99999 - i), 8, '0') || '-0000-4000-8000-0000000000' || $2)::uuid, 'Test Lantern', 'food', 'cafe', ${POINT.replace("$STEP", step)},
            (select id from public.cities where slug = $1), 'live', 'open', $3, $4, now() - interval '100 days'
       from generate_series(1, $5::int) i returning id`,
    [CITY, matches ? "aa" : "bb", matches ? "whatsapp" : "walk_in", matches ? 2 : 4, n])).rows.map((r) => r.id);
  if (matches) {
    await db.query(
      `insert into public.place_tags (place_id, tag_id, origin, count)
       select p, t.id, case t.slug when 'chill' then 'takes' else 'venue' end, 1 from unnest($1::uuid[]) p, public.tags t where t.slug in ('chill', 'live-music')`, [ids]);
  }
  await db.query("select ranking.refresh_dirty(100000)");
  if (matches) {
    await db.query("update ranking.place_docs set diet_yes = '{halal}', allergen_safe = '{peanut}', own_rating = 4.6, own_weight = 9, take_count = 9 where place_id = any($1)", [ids]);
  }
  return ids;
}

async function events(n: number): Promise<string[]> {
  const ids = (await db.query<{ id: string }>(
    `insert into public.events (title, category, city_id, venue_text, starts_at, ends_at, status, listing_status, label)
     select 'Test Lantern show ' || i, 'culture', (select id from public.cities where slug = $1), 'Test hall',
            $2::timestamptz + make_interval(hours => i), $2::timestamptz + make_interval(hours => i + 3), 'scheduled', 'live', 'found'
       from generate_series(1, $3::int) i returning id`, [CITY, AT, n])).rows.map((r) => r.id);
  await db.query("select ranking.refresh_events($1::uuid[])", [ids]);
  return ids;
}

/** The list as a person reads it: page after page until the answer says that there is no more. */
async function walk(req: SearchRequest, page = PHONE_PAGE): Promise<SearchResult[]> {
  const held: SearchResult[] = [];
  for (let calls = 0; calls < 60; calls++) {
    const r = await ranking(db).search(null, { city: CITY, at: AT, limit: page, offset: held.length, ...req });
    held.push(...r.results);
    if (!r.hasMore) return held;
    expect(r.results.length).toBe(page);
  }
  throw new Error("the list has no end");
}

const PLACE_ONLY: [string, SearchFilters][] = [
  ["can book", { bookable: true }],
  ["rating", { minRating: 4 }],
  ["price band", { maxPriceBand: 2 }],
  ["tag", { tagsAll: ["live-music"] }],
  ["vibe", { vibes: ["chill"] }],
  ["diet", { diets: ["halal"] }],
  ["allergen", { allergenFree: ["peanut"] }],
];

describe("a filter only places have, with more than one kind or none named", () => {
  it("gives every match to the end of the list, for each of the seven, alone and with a word", async () => {
    await inTx(db, async () => {
      await city();
      const match = (await places(65, "0.001", true)).sort();
      await places(30, "0.0001", false);
      await events(30);
      for (const [name, filters] of PLACE_ONLY) {
        for (const q of [undefined, "lantern"]) {
          // As the phone asks: no kind. Then both named, either way round, twice the same, and an empty list.
          for (const kinds of [undefined, ["place", "event"], ["event", "place"], ["place", "place"], []] as SearchRequest["kinds"][]) {
            const what = `${name}, ${q ?? "no word"}, kinds ${JSON.stringify(kinds)}`;
            expect((await walk({ q, kinds, filters })).map((r) => r.id).sort(), what).toEqual(match);
          }
        }
        // Events alone cannot have it: an empty list, not everything.
        expect(await walk({ kinds: ["event"], filters }), name).toEqual([]);
      }
    });
  });

  it("without such a filter, places and events still come together, each once", async () => {
    await inTx(db, async () => {
      await city();
      const all = [...(await places(45, "0.001", true)), ...(await events(30))].sort();
      for (const q of [undefined, "lantern"]) {
        for (const kinds of [undefined, []] as SearchRequest["kinds"][]) expect((await walk({ q, kinds })).map((r) => r.id).sort()).toEqual(all);
      }
    });
  });
});

describe("places whose scores differ only after the sixth digit", () => {
  it("come in the database's own order: none twice, none left out at the edge of a page", async () => {
    await inTx(db, async () => {
      await city();
      // About 1.5 cm apart: 0.0000003 of score from one to the next, and the IDs run against the scores.
      const near = await places(60, "0.000000135", true);
      const own = (await db.query<{ id: string; score: string; short: string }>(
        `select id, score::float8::text as score, round(score::numeric, 6)::text as short
           from generate_series(0, 50, 50) o, lateral ranking.search(null, $1::jsonb || jsonb_build_object('offset', o))`,
        [JSON.stringify({ city: CITY, at: AT, kinds: ["place"], limit: 50 })])).rows;
      expect(own.map((r) => r.id)).toEqual(near);
      expect(new Set(own.map((r) => r.score)).size).toBeGreaterThan(50);
      expect(new Set(own.map((r) => r.short)).size).toBeLessThan(40);
      for (const page of [1, 7, 20]) {
        expect((await walk({ kinds: ["place"] }, page)).map((r) => r.id), `pages of ${page}`).toEqual(near);
        expect((await walk({ filters: { bookable: true } }, page)).map((r) => r.id), `no kind, pages of ${page}`).toEqual(near);
      }
      // With events between them, the places keep that order.
      const shows = await events(5);
      const mixed = (await walk({}, 7)).map((r) => r.id);
      expect(mixed.filter((id) => !shows.includes(id))).toEqual(near);
      expect(mixed.filter((id) => shows.includes(id)).sort()).toEqual(shows.sort());
    });
  });
});
