/**
 * ps14: the web home's collection tiles against the real API and database. The web's own code
 * (apps/web/src/consumer/lib/collections.ts) does the asking, so each built-in occasion is proved
 * to find what it names, and a published collection to open from the tile.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { collectionHref, homeTiles, loadCollection, OCCASIONS } from "../../../web/src/consumer/lib/collections";
import { caller, seedEvent, seedPlaces, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
const made = { lists: [] as string[], places: [] as string[], events: [] as string[] };
const ids: Record<"date" | "group" | "brunch" | "music" | "roof" | "plain" | "gig" | "expo", string> = {} as never;

async function place(tag?: string, subcategory?: string): Promise<string> {
  const id = (await seedPlaces(env, 1))[0]!;
  if (subcategory) await env.admin.sql`update public.places set subcategory = ${subcategory}, category = 'nightlife' where id = ${id}`;
  if (tag) await env.admin.sql`insert into public.place_tags (place_id, tag_id, origin) select ${id}, id, 'venue' from public.tags where slug = ${tag}`;
  made.places.push(id);
  return id;
}

beforeAll(async () => {
  env = await testEnv();
  ids.date = await place("good-for-dates");
  ids.group = await place("big-groups");
  ids.brunch = await place("brunch");
  ids.roof = await place("rooftop");
  ids.music = await place(undefined, "music_venue");
  ids.plain = await place();
  ids.gig = await seedEvent(env, ids.plain);
  await env.admin.sql`update public.events set category = 'nightlife', subcategories = array['live-music'] where id = ${ids.gig}`;
  ids.expo = await seedEvent(env, ids.plain);
  await env.admin.sql`update public.events set category = 'business' where id = ${ids.expo}`;
  made.events.push(ids.gig, ids.expo);
});
afterAll(async () => {
  for (const id of made.lists) await env.admin.sql`delete from public.curated_collections where id = ${id}`;
  await env.close();
});

const api = () => caller(env).client;

async function holds(key: string): Promise<string[]> {
  const view = await loadCollection(api(), key);
  if (view.state !== "ok") return [];
  return view.rows.map((r) => r.id);
}

describe("each built-in occasion finds what its title names", () => {
  const WANT = [
    ["date-nights", "date"],
    ["big-groups", "group"],
    ["sunday-brunch", "brunch"],
    ["rooftops", "roof"],
    ["live-music", "music"],
    ["live-music", "gig"],
    ["business-this-month", "expo"],
  ] as const;

  it.each(WANT)("%s holds the %s fixture", async (key, what) => {
    const got = await holds(key);
    expect(got).toContain(ids[what]);
    // A place with no tag and no telling subcategory belongs to none of them.
    expect(got).not.toContain(ids.plain);
  });

  it("does not mix occasions up", async () => {
    expect(await holds("rooftops")).not.toContain(ids.date);
    expect(await holds("date-nights")).not.toContain(ids.roof);
    expect(await holds("business-this-month")).not.toContain(ids.gig);
    expect(await holds("live-music")).not.toContain(ids.expo);
  });

  it("home shows a tile for each of them while nothing is published", async () => {
    const tiles = await homeTiles(api());
    // Another test file may have published a collection in the shared database; then those show.
    if (tiles.some((t) => t.href === collectionHref(OCCASIONS[0]!.key))) expect(tiles.map((t) => t.title)).toEqual(OCCASIONS.map((o) => o.title));
    else expect(tiles.length).toBeGreaterThan(0);
  });
});

describe("lists that do not name a night out", () => {
  it.each([["date-nights", "good-for-dates"], ["big-groups", "big-groups"], ["sunday-brunch", "brunch"]] as const)("%s holds no bar and no club", async (key, tag) => {
    const bar = await place(tag, "bar");
    const club = await place(tag);
    await env.admin.sql`update public.places set category = 'drinks' where id = ${bar}`;
    await env.admin.sql`update public.places set category = 'nightlife' where id = ${club}`;
    const got = await holds(key);
    expect(got).not.toContain(bar);
    expect(got).not.toContain(club);
    // The same filter with the word typed, or the Drinks filter on, still finds the bar.
    const drinks = await api().call("search", { query: { kinds: "place", tags: tag, categories: "drinks", limit: 24 } });
    expect(drinks.results.map((r) => r.id)).toContain(bar);
  });

  it("rooftops and live music may hold a bar: the list names what it puts on", async () => {
    const bar = await place("rooftop", "bar");
    expect(await holds("rooftops")).toContain(bar);
  });
});

describe("a published collection", () => {
  it("gets a tile that opens it with its places and events", async () => {
    const id = randomUUID();
    await env.admin.sql`insert into public.curated_collections (id, city_id, title, items, published)
      values (${id}, (select id from public.cities where slug = 'nairobi'), 'Fixture team picks',
              ${env.admin.sql.json([{ place_id: ids.roof }, { event_id: ids.gig }])}, true)`;
    made.lists.push(id);
    expect(await homeTiles(api())).toContainEqual(expect.objectContaining({ title: "Fixture team picks", href: collectionHref(id) }));
    const view = await loadCollection(api(), id);
    expect(view).toMatchObject({ state: "ok", title: "Fixture team picks" });
    expect((await holds(id)).sort()).toEqual([ids.roof, ids.gig].sort());
    await env.admin.sql`update public.curated_collections set published = false where id = ${id}`;
    expect(await loadCollection(api(), id)).toEqual({ state: "unavailable" });
  });
});
