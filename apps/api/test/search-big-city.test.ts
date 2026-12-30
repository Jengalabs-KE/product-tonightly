/**
 * pxsearch1: GET /search and Tilly's finder in a city with more places than the search takes at once.
 * 5,100 made-up places near the centre that cannot be booked, and 63 far out that can: the list, its
 * pages and "more" are true, and a hidden area stays out. Its own made-up city, removed at the end.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DbCatalog } from "../src/modules/ask/catalog";
import { caller, testEnv, type TestEnv } from "./helpers";

const SLUG = `test-big-${randomUUID().slice(0, 8)}`;
let env: TestEnv;
let cityId: string;
/** Far places that can be booked: 60 in an open area, 3 in the hidden one. */
let open: string[];
let hidden: string[];

beforeAll(async () => {
  env = await testEnv();
  const sql = env.admin.sql;
  const [c] = await sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency, centre)
    values (${SLUG}, 'Test Big City', 'KE', 'Africa/Nairobi', 'KES', extensions.st_setsrid(extensions.st_makepoint(35.3, 0.5), 4326)::extensions.geography) returning id`;
  cityId = c!.id;
  const area = async (s: string) => (await sql<{ id: string }[]>`insert into public.areas (city_id, slug, name) values (${cityId}, ${s}, ${`Test ${s}`}) returning id`)[0]!.id;
  const [openArea, hiddenArea] = [await area("open"), await area("shut")];
  await sql`
    insert into public.places (name, category, location, city_id, area_id, listing_status, booking_method, price_per_head_minor, currency)
    select 'Test Near ' || i, 'food', extensions.st_setsrid(extensions.st_makepoint(35.3 + (i % 100) * 0.0002, 0.5 + (i / 100) * 0.0002), 4326)::extensions.geography,
           ${cityId}, ${openArea}, 'live', 'walk_in', 900000, 'KES' from generate_series(1, 5100) i`;
  const far = async (from: number, to: number, areaId: string) =>
    (await sql<{ id: string }[]>`
      insert into public.places (name, category, location, city_id, area_id, listing_status, booking_method, price_per_head_minor, currency)
      select 'Test Far ' || i, 'food', extensions.st_setsrid(extensions.st_makepoint(35.48 + i * 0.0001, 0.5), 4326)::extensions.geography,
             ${cityId}, ${areaId}, 'live', 'whatsapp', 100000, 'KES' from generate_series(${from}::int, ${to}::int) i returning id`).map((r) => r.id);
  open = await far(1, 60, openArea);
  hidden = await far(61, 63, hiddenArea);
  await sql`select ranking.refresh_dirty(100000)`;
  await sql`
    insert into public.area_advisories (area_id, first_day, last_day, level, message)
    values (${hiddenArea}, (now() at time zone 'Africa/Nairobi')::date, (now() at time zone 'Africa/Nairobi')::date + 1, 'hide', 'Made-up road closure for a test')`;
}, 120_000);

afterAll(async () => {
  await env.admin.sql`delete from public.places where city_id = ${cityId}`;
  await env.close();
}, 120_000);

const page = (offset: number, q?: string) =>
  caller(env).client.call("search", { query: { city: SLUG, kinds: "place", bookable: "true", limit: 48, offset, ...(q ? { q } : {}) } as never });

describe("a filtered search in a big city", () => {
  it("shows every match over its pages, says more only while there is more, and leaves the hidden area out", async () => {
    const [first, second] = [await page(0), await page(48)];
    expect([first.hasMore, second.hasMore]).toEqual([true, false]);
    const ids = [...first.results, ...second.results].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...open].sort());
    expect(ids.filter((id) => hidden.includes(id))).toEqual([]);
  });

  it("does the same with words", async () => {
    const [first, second] = [await page(0, "food"), await page(48, "food")];
    expect([first.hasMore, second.hasMore]).toEqual([true, false]);
    expect([...first.results, ...second.results].map((r) => r.id).sort()).toEqual([...open].sort());
  });

  it("Tilly's finder reaches the places that fit a budget, however far, and none in the hidden area", async () => {
    const { data } = await new DbCatalog(env.deps).search({ city: SLUG, limits: { diet: [], allergies: [], budgetMaxKes: 2000 }, limit: 40 } as never);
    expect(data.length).toBeGreaterThanOrEqual(37);
    expect(data.every((p) => open.includes(p.id))).toBe(true);
  });
});
