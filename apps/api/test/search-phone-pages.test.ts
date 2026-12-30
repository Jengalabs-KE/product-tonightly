/**
 * pxsearch1-fix1: GET /search as the phone asks, to the end of the list. With "Everything" on, the
 * phone sends no `kinds` (apps/mobile/src/features/search/model.ts, `toQuery`), limit 20, and as offset
 * the number of rows it holds (SearchScreen.tsx, `loadMore`). Its sheet and chips set tags, price band,
 * rating and "can book"; vibe, diet and allergen are asked the same way here, for all seven filters
 * that only places have. A made-up city, removed at the end.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, testEnv, type TestEnv } from "./helpers";

const SLUG = `test-phone-${randomUUID().slice(0, 8)}`;
let env: TestEnv;
let cityId: string;
let match: string[];

beforeAll(async () => {
  env = await testEnv();
  const sql = env.admin.sql;
  const [c] = await sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency, centre)
    values (${SLUG}, 'Test Phone City', 'KE', 'Africa/Nairobi', 'KES', extensions.st_setsrid(extensions.st_makepoint(35.3, 0.5), 4326)::extensions.geography) returning id`;
  cityId = c!.id;
  const add = async (n: number, lng: number, how: string, band: number) =>
    (await sql<{ id: string }[]>`
      insert into public.places (name, category, location, city_id, listing_status, booking_method, price_band)
      select 'Test Lantern ' || i, 'food', extensions.st_setsrid(extensions.st_makepoint(${lng}::float8 + i * 0.0005, 0.5), 4326)::extensions.geography,
             ${cityId}, 'live', ${how}, ${band} from generate_series(1, ${n}::int) i returning id`).map((r) => r.id);
  match = await add(65, 35.31, "whatsapp", 2);
  await add(30, 35.3, "walk_in", 4);
  await sql`
    insert into public.place_tags (place_id, tag_id, origin, count)
    select p, t.id, case t.slug when 'chill' then 'takes' else 'venue' end, 1 from unnest(${match}::uuid[]) p, public.tags t where t.slug in ('chill', 'live-music')`;
  const shows = (await sql<{ id: string }[]>`
    insert into public.events (title, category, city_id, venue_text, starts_at, ends_at, status, listing_status, label)
    select 'Test Lantern show ' || i, 'culture', ${cityId}, 'Test hall', now() + make_interval(hours => i), now() + make_interval(hours => i + 3), 'scheduled', 'live', 'found'
      from generate_series(1, 30) i returning id`).map((r) => r.id);
  await sql`select ranking.refresh_dirty(100000)`;
  await sql`select ranking.refresh_events(${shows}::uuid[])`;
  await sql`update ranking.place_docs set diet_yes = '{halal}', allergen_safe = '{peanut}', own_rating = 4.6, own_weight = 9, take_count = 9 where place_id = any(${match}::uuid[])`;
}, 120_000);

afterAll(async () => {
  await env.admin.sql`delete from public.events where city_id = ${cityId}`;
  await env.admin.sql`delete from public.places where city_id = ${cityId}`;
  await env.close();
}, 120_000);

describe("the phone's search with Everything on and a filter only places have", () => {
  it.each([
    ["can book", { bookable: "true" }],
    ["rating", { minRating: 4 }],
    ["price band", { maxPriceBand: 2 }],
    ["tag", { tags: "live-music" }],
    ["vibe", { vibes: "chill" }],
    ["diet", { diets: "halal" }],
    ["allergen", { allergenFree: "peanut" }],
  ])("%s: every match, alone and with a word, and then no more", async (_name, filter) => {
    for (const q of [undefined, "lantern"]) {
      const held: string[] = [];
      for (let more = true; more; ) {
        expect(held.length).toBeLessThanOrEqual(match.length);
        const r = await caller(env).client.call("search", { query: { city: SLUG, ...(q ? { q } : {}), ...filter, limit: 20, ...(held.length ? { offset: held.length } : {}) } as never });
        held.push(...r.results.map((x) => x.id));
        more = r.hasMore;
      }
      expect([...held].sort()).toEqual([...match].sort());
    }
  });
});
