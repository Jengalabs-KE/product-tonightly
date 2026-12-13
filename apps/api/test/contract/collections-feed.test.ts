/**
 * ps14: every published collection opens. Through the built app against the real local test
 * database: the list at GET /feeds/collections, one collection at ?collectionId=, and what a person
 * gets for one that is unknown, unpublished or emptied (an empty answer, never an error).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedEvent, seedPlaces, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
let places: string[];
let events: string[];
const made: string[] = [];

beforeAll(async () => {
  env = await testEnv();
  places = await seedPlaces(env, 3);
  events = [await seedEvent(env, places[0]!), await seedEvent(env, places[1]!)];
});
afterAll(async () => {
  for (const id of made) await env.admin.sql`delete from public.curated_collections where id = ${id}`;
  await env.close();
});

async function collection(items: Record<string, string>[], published = true): Promise<string> {
  const id = randomUUID();
  await env.admin.sql`insert into public.curated_collections (id, city_id, title, items, published)
    values (${id}, (select id from public.cities where slug = 'nairobi'), ${`Fixture list ${id.slice(0, 6)}`}, ${env.admin.sql.json(items)}, ${published})`;
  made.push(id);
  return id;
}

const list = () => caller(env).client.call("getFeed", { params: { feed: "collections" }, query: { pageSize: 50 } });
const open = (collectionId: string) => caller(env).client.call("getFeed", { params: { feed: "collections" }, query: { collectionId, pageSize: 50 } });

describe("a published collection", () => {
  it("of places is listed and opens with its places", async () => {
    const id = await collection(places.map((place_id) => ({ place_id })));
    const row = (await list()).items.find((i) => i.id === id);
    expect(row).toMatchObject({ kind: "list", display: { places: 3, kind: "curated" } });
    const r = await open(id);
    expect(r.items.map((i) => i.id).sort()).toEqual([...places].sort());
    expect(r.items.every((i) => i.kind === "place" && typeof i.display.name === "string")).toBe(true);
  });

  it("of events is listed and opens with its upcoming events, not the ones that are over", async () => {
    const over = await seedEvent(env, places[2]!);
    await env.admin.sql`update public.events set starts_at = now() - interval '3 days', ends_at = now() - interval '2 days' where id = ${over}`;
    const id = await collection([...events, over].map((event_id) => ({ event_id })));
    const row = (await list()).items.find((i) => i.id === id);
    expect(row).toMatchObject({ kind: "list", display: { events: 2 } });
    const r = await open(id);
    expect(r.items.map((i) => i.id).sort()).toEqual([...events].sort());
    expect(r.items.every((i) => i.kind === "event" && typeof i.display.title === "string")).toBe(true);
  });
});

describe("a collection that cannot be shown", () => {
  it("unknown or unpublished answers an empty list, and is not in the list", async () => {
    const draft = await collection([{ place_id: places[0]! }], false);
    expect((await list()).items.map((i) => i.id)).not.toContain(draft);
    expect((await open(draft)).items).toEqual([]);
    expect((await open(randomUUID())).items).toEqual([]);
  });

  it("emptied (nothing in it can be opened) drops out of the list and opens empty", async () => {
    const gone = (await seedPlaces(env, 1))[0]!;
    const id = await collection([{ place_id: gone }]);
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${gone}`;
    expect((await list()).items.map((i) => i.id)).not.toContain(id);
    expect((await open(id)).items).toEqual([]);
  });

  it("an ID that is not one is refused as a bad request", async () => {
    await expectApiError(caller(env).client.call("getFeed", { params: { feed: "collections" }, query: { collectionId: "not-an-id" } }), 400);
  });
});
