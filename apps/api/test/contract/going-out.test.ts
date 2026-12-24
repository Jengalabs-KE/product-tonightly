/**
 * Going-out places only: GET /places leaves out everyday places (shops, offices, clinics) unless
 * `category=other` or the venue owner's `scope=all` asks for them, and the database's rule says the
 * same as packages/core. Made-up places only, in a made-up city of their own.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CATEGORIES, isGoingOut, PLACE_CATEGORIES } from "../../../../packages/core/src/categories";
import { GOING_OUT } from "../../../../packages/ranking/src/engine/index";
import { caller, signIn, testEnv, type TestEnv } from "../helpers";

const WORD = `zq${randomUUID().replace(/[^a-f]/g, "").slice(0, 8)}x`;

let env: TestEnv;
let cityId: string;
let bar: string;
let grill: string;
let hotelBar: string;
let shop: string;
let desks: string;
let suites: string;
let everyday: string[];

async function place(name: string, category: string, subcategory: string): Promise<string> {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, subcategory, location, city_id, listing_status)
    values (${`${WORD} ${name}`}, ${category}, ${subcategory},
            extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography, ${cityId}, 'live')
    returning id`;
  return p!.id;
}

beforeAll(async () => {
  env = await testEnv();
  const [c] = await env.admin.sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency)
    values (${`test-out-${WORD}`}, 'Test Going Out City', 'KE', 'Africa/Nairobi', 'KES') returning id`;
  cityId = c!.id;
  bar = await place("Bar", "drinks", "bar");
  grill = await place("Grill", "food", "restaurant");
  hotelBar = await place("Snug", "hospitality", "Wine Bar");
  shop = await place("Shop", "other", "supermarket");
  desks = await place("Desks", "business", "coworking_space");
  suites = await place("Suites", "business", "business_center");
  everyday = [shop, desks, suites];
});
afterAll(async () => env.close());

async function search(query: { q?: string; category?: string; scope?: "all" } = {}): Promise<string[]> {
  const r = await caller(env).client.call("searchPlaces", { query: { cityId, limit: 50, ...query } });
  return r.places.map((p) => p.id).sort();
}

describe("searchPlaces: going-out places by default", () => {
  it("with no category returns no everyday place, with and without a name", async () => {
    // No name and no kind asked for: bars are left out too, whatever they were filed under.
    expect(await search()).toEqual([grill]);
    expect(await search({ q: WORD })).toEqual([bar, grill, hotelBar].sort());
    expect(await search({ q: `${WORD} Shop` })).not.toContain(shop);
    expect(await search({ q: `${WORD} Desks` })).not.toContain(desks);
  });

  it("with a category keeps to it, and never an office filed under it", async () => {
    expect(await search({ category: "drinks" })).toEqual([bar]);
    expect(await search({ category: "business" })).toEqual([]);
  });

  it("category=other returns the everyday places", async () => {
    expect(await search({ category: "other" })).toEqual([...everyday].sort());
    expect(await search({ category: "other", q: `${WORD} Shop` })).toContain(shop);
  });

  it("signed in, it is the same", async () => {
    const me = await signIn(env);
    const r = await me.client.call("searchPlaces", { query: { cityId, limit: 50 } });
    expect(r.places.map((p) => p.id)).toEqual([grill]);
  });

  it("scope=all (a venue owner finding their place) finds any place by name", async () => {
    for (const [name, id] of [["Shop", shop], ["Desks", desks], ["Suites", suites], ["Bar", bar]] as const) {
      expect(await search({ q: `${WORD} ${name}`, scope: "all" })).toContain(id);
    }
    expect(await search({ scope: "all" })).toEqual([bar, grill, hotelBar, ...everyday].sort());
  });

  it("an everyday place's own page still opens", async () => {
    const r = await caller(env).client.call("getPlace", { params: { placeId: shop } });
    expect(JSON.stringify(r)).toContain(shop);
  });
});

describe("one rule in two places", () => {
  it("the suggestion engine's going-out list is core's CATEGORIES", () => {
    expect([...GOING_OUT]).toEqual([...CATEGORIES]);
  });

  it("packages/core and private.is_going_out agree for every category and the office types", async () => {
    const subs = [null, "", "cafe", "bar", "conference-centre", "coworking_space", "business_center", "coworking space",
      "Business Center", "coworking", "business centre", "supermarket"];
    const cases = [...PLACE_CATEGORIES, "casino"].flatMap((category) => subs.map((subcategory) => ({ category, subcategory })));
    for (const x of cases) {
      const [row] = await env.admin.sql<{ ok: boolean }[]>`select private.is_going_out(${x.category}, ${x.subcategory}) as ok`;
      expect(row!.ok, `${x.category} / ${x.subcategory}`).toBe(isGoingOut(x.category, x.subcategory));
    }
  });
});
