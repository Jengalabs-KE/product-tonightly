/**
 * ps25 (docs/product/23): events leave GET /events at their start time unless the caller sends a range;
 * GET /places and GET /events take an optional areaId; GET /areas lists a city's areas.
 * Database test: made-up places, events and one made-up city only.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, seedEvent, seedPlaces, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
let westlands: string;
let kilimani: string;
beforeAll(async () => {
  env = await testEnv();
  const rows = await env.admin.sql<{ id: string; slug: string }[]>`
    select a.id, a.slug from public.areas a join public.cities c on c.id = a.city_id
     where c.slug = 'nairobi' and a.slug in ('westlands', 'kilimani')`;
  westlands = rows.find((r) => r.slug === "westlands")!.id;
  kilimani = rows.find((r) => r.slug === "kilimani")!.id;
});
afterAll(async () => env.close());

async function eventAt(placeId: string | null, startsInMinutes: number): Promise<string> {
  const [city] = await env.admin.sql<{ id: string }[]>`select id from public.cities where slug = 'nairobi'`;
  const [e] = await env.admin.sql<{ id: string }[]>`
    insert into public.events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id, venue_text)
    values (${`Test Night ${randomUUID().slice(0, 6)}`}, 'events', now() + make_interval(mins => ${startsInMinutes}),
            now() + make_interval(mins => ${startsInMinutes + 180}), ${city!.id}, 'live', 'verified', ${placeId},
            ${placeId ? null : "Test Open Ground"})
    returning id`;
  return e!.id;
}

describe("GET /areas", () => {
  it("lists Nairobi's areas with id, name and slug, Westlands, Kilimani and Karen among them", async () => {
    const { areas } = await caller(env).client.call("listAreas", { query: {} });
    expect(areas.map((a) => a.slug)).toEqual(expect.arrayContaining(["westlands", "kilimani", "karen"]));
    expect(areas.find((a) => a.slug === "westlands")).toEqual({ id: westlands, name: "Westlands", slug: "westlands" });
    const [nbo] = await env.admin.sql<{ id: string }[]>`select id from public.cities where slug = 'nairobi'`;
    const byId = await caller(env).client.call("listAreas", { query: { cityId: nbo!.id } as never });
    expect(byId.areas).toEqual(areas);
  });
  // Today (web) shows only the first 12, so the order decides which areas a person can tap.
  it("lists areas by priority, the launch areas first, not from A to Z", async () => {
    const { areas } = await caller(env).client.call("listAreas", { query: {} });
    expect(areas.slice(0, 9).map((a) => a.slug)).toEqual([
      "cbd", "westlands", "parklands", "gigiri", "lavington", "kileleshwa", "kilimani", "karen", "south-b-c",
    ]);
  });
  it("an unknown city has no areas", async () => {
    const { areas } = await caller(env).client.call("listAreas", { query: { city: "no-such-city" } });
    expect(areas).toEqual([]);
  });
});

describe("GET /places with areaId", () => {
  it("narrows to the area; leaving it out changes nothing", async () => {
    const [p1, p2] = await seedPlaces(env, 2);
    await env.admin.sql`update public.places set area_id = ${westlands} where id = ${p1!}`;
    await env.admin.sql`update public.places set area_id = ${kilimani} where id = ${p2!}`;
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${p2!}`;
    const visitor = caller(env).client;
    const all = await visitor.call("searchPlaces", { query: { q: row!.name } });
    expect(all.places.some((p) => p.id === p2)).toBe(true);
    const inWestlands = await visitor.call("searchPlaces", { query: { q: row!.name, areaId: westlands } });
    expect(inWestlands.places.some((p) => p.id === p2)).toBe(false);
    const wl = await visitor.call("searchPlaces", { query: { areaId: westlands, limit: 50 } });
    expect(wl.places.length).toBeGreaterThan(0);
    expect(wl.places.every((p) => p.areaId === westlands)).toBe(true);
  });
  it("an area of another city gives no results", async () => {
    const [city] = await env.admin.sql<{ id: string }[]>`
      insert into public.cities (slug, name, country, time_zone, currency)
      values (${`ps25-${randomUUID().slice(0, 6)}`}, 'Test Other City', 'KE', 'Africa/Nairobi', 'KES') returning id`;
    const [area] = await env.admin.sql<{ id: string }[]>`
      insert into public.areas (city_id, slug, name) values (${city!.id}, 'test-other-area', 'Test Other Area') returning id`;
    const [nbo] = await env.admin.sql<{ id: string }[]>`select id from public.cities where slug = 'nairobi'`;
    const places = await caller(env).client.call("searchPlaces", { query: { cityId: nbo!.id, areaId: area!.id } });
    expect(places.places).toEqual([]);
    const events = await caller(env).client.call("listEvents", { query: { cityId: nbo!.id, areaId: area!.id } });
    expect(events.events).toEqual([]);
  });
});

describe("GET /events: events drop at start time", () => {
  it("an event that started a minute ago is gone; one starting in a minute is listed", async () => {
    const [p1] = await seedPlaces(env, 1);
    const started = await eventAt(p1!, -1);
    const soon = await eventAt(p1!, 1);
    const { events } = await caller(env).client.call("listEvents", { query: { placeId: p1! } });
    expect(events.map((e) => e.id)).toEqual([soon]);
    expect(events.some((e) => e.id === started)).toBe(false);
  });
  it("an explicit range is honoured: the started event comes back when the caller asks from earlier", async () => {
    const [p1] = await seedPlaces(env, 1);
    const started = await eventAt(p1!, -30);
    const from = new Date(Date.now() - 3_600_000).toISOString();
    const { events } = await caller(env).client.call("listEvents", { query: { placeId: p1!, from } });
    expect(events.map((e) => e.id)).toContain(started);
  });
  it("areaId narrows events through their place; an event with no place is left out", async () => {
    const [p1, p2] = await seedPlaces(env, 2);
    await env.admin.sql`update public.places set area_id = ${westlands} where id = ${p1!}`;
    await env.admin.sql`update public.places set area_id = ${kilimani} where id = ${p2!}`;
    const inW = await seedEvent(env, p1!);
    const inK = await seedEvent(env, p2!);
    const noPlace = await eventAt(null, 60);
    const visitor = caller(env).client;
    const narrowed = await visitor.call("listEvents", { query: { areaId: westlands, limit: 100 } });
    const ids = narrowed.events.map((e) => e.id);
    expect(ids).toContain(inW);
    expect(ids).not.toContain(inK);
    expect(ids).not.toContain(noPlace);
    const both = await visitor.call("listEvents", { query: { placeId: p2! } });
    expect(both.events.map((e) => e.id)).toEqual([inK]);
  });
});
