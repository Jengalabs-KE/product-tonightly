/**
 * The editorial lane (ps29): GET /editorial against the real database. Each test makes its own
 * made-up city, area and places, so other tests' rows never show in its lists. The rules of adding
 * and publishing are in supabase/tests/ps29_editorial_test.sql; the database-free version of these
 * checks is src/modules/editorial/test/editorial.test.ts.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function area(): Promise<{ cityId: string; areaId: string }> {
  const slug = `test-edit-${randomUUID().slice(0, 8)}`;
  const [c] = await env.admin.sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency) values (${slug}, 'Test Editorial City', 'KE', 'Africa/Nairobi', 'KES')
    returning id`;
  const [a] = await env.admin.sql<{ id: string }[]>`
    insert into public.areas (city_id, slug, name) values (${c!.id}, ${slug}, 'Test Editorial Area') returning id`;
  return { cityId: c!.id, areaId: a!.id };
}

async function places(where: { cityId: string; areaId: string }, n: number): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const [p] = await env.admin.sql<{ id: string }[]>`
      insert into public.places (name, category, location, city_id, area_id, listing_status, status, last_verified, currency)
      values (${`Test Editorial Place ${i + 1} ${randomUUID().slice(0, 6)}`}, 'food',
              extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography,
              ${where.cityId}, ${where.areaId}, 'live', 'open', now() - interval '2 days', 'KES')
      returning id`;
    ids.push(p!.id);
  }
  return ids;
}

/** Writes picks straight in (as the database owner), in order; `month` is relative to this month. */
async function pick(areaId: string, placeIds: string[], opts: { published: boolean; monthOffset?: number }): Promise<string> {
  const [m] = await env.admin.sql<{ month: string }[]>`
    select (private.editorial_month(${areaId}::uuid) + make_interval(months => ${opts.monthOffset ?? 0}))::date::text as month`;
  for (const [i, id] of placeIds.entries()) {
    await env.admin.sql`
      insert into public.editorial_picks (area_id, month, place_id, reason, position, published, published_at)
      values (${areaId}, ${m!.month}::date, ${id}, ${`Test reason for pick number ${i + 1}.`}, ${i + 1}, ${opts.published},
              ${opts.published ? new Date() : null})`;
  }
  return m!.month;
}

describe("GET /editorial", () => {
  it("is an empty list while the month is not published, and never shows last month", async () => {
    const w = await area();
    const ids = await places(w, 12);
    await pick(w.areaId, ids.slice(0, 10), { published: true, monthOffset: -1 });
    const month = await pick(w.areaId, ids.slice(0, 12), { published: false });
    const out = await caller(env).client.call("getEditorial", { query: { areaId: w.areaId } });
    expect(out).toEqual({ areaId: w.areaId, month, items: [] });
  });

  it("gives this month's published picks in order, with the reason and the place card", async () => {
    const w = await area();
    const ids = await places(w, 10);
    const month = await pick(w.areaId, ids, { published: true });
    await pick(w.areaId, ids.slice(0, 3).reverse(), { published: true, monthOffset: 1 });
    const out = await caller(env).client.call("getEditorial", { query: { areaId: w.areaId } });
    expect(out.month).toBe(month);
    expect(out.items.map((i) => i.place.id)).toEqual(ids);
    expect(out.items.map((i) => i.position)).toEqual(ids.map((_, i) => i + 1));
    expect(out.items[0]).toMatchObject({ reason: "Test reason for pick number 1.", place: { areaId: w.areaId, status: "open" } });
  });

  it("leaves out a closed, paused or taken-down place at read time; the rest keep showing", async () => {
    const w = await area();
    const ids = await places(w, 10);
    await pick(w.areaId, ids, { published: true });
    await env.admin.sql`update public.places set status = 'closed_temporarily' where id = ${ids[1]!}`;
    await env.admin.sql`
      insert into public.venue_messaging_optins (place_id, whatsapp_number, opted_in_at, how, evidence_ref, paused)
      values (${ids[2]!}, '+000 test', now(), 'claim_flow', 'test', true)`;
    await env.admin.sql`
      insert into public.takedown_requests (channel, scope, received_at, state, targets)
      values ('email', 'item', now(), 'received', ${env.admin.sql.json([{ table: "places", id: ids[3]! }])})`;
    // A hidden listing keeps its pick but is left out while hidden.
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${ids[4]!}`;
    const out = await caller(env).client.call("getEditorial", { query: { areaId: w.areaId } });
    expect(out.items.map((i) => i.place.id)).toEqual([ids[0], ...ids.slice(5)]);
    const [left] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.editorial_picks where area_id = ${w.areaId}`;
    expect(left!.n).toBe(10);
    // Back to live, it shows again in the same position.
    await env.admin.sql`update public.places set listing_status = 'live' where id = ${ids[4]!}`;
    const back = await caller(env).client.call("getEditorial", { query: { areaId: w.areaId } });
    expect(back.items.map((i) => i.place.id)).toEqual([ids[0], ...ids.slice(4)]);
    // A removed listing loses the pick.
    await env.admin.sql`update public.places set listing_status = 'removed' where id = ${ids[4]!}`;
    const gone = await caller(env).client.call("getEditorial", { query: { areaId: w.areaId } });
    expect(gone.items.map((i) => i.place.id)).toEqual([ids[0], ...ids.slice(5)]);
    const [after] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.editorial_picks where area_id = ${w.areaId}`;
    expect(after!.n).toBe(9);
  });

  it("answers 404 for an area it does not know", async () => {
    await expectApiError(caller(env).client.call("getEditorial", { query: { areaId: randomUUID() } }), 404, "not_found");
  });
});
