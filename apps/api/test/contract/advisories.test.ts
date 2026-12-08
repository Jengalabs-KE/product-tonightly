/**
 * Area advisories (ps30) through the API on the test database: GET /advisories, the events list and
 * a place's own page. Each test uses its own made-up city and areas. Advisory rows are written with
 * the test's own database rights (the console's raise and lift are tested in apps/admin/test/db and
 * supabase/tests/ps30_advisory_test.sql).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const MSG_HIDE = "Made-up protest march: roads closed in the area.";
const MSG_WARN = "Made-up march nearby: expect slow traffic.";

async function world() {
  const slug = `test-adv-${randomUUID().slice(0, 8)}`;
  const [c] = await env.admin.sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency) values (${slug}, 'Test Advisory City', 'KE', 'Africa/Nairobi', 'KES') returning id`;
  const area = async (s: string, name: string) =>
    (await env.admin.sql<{ id: string }[]>`insert into public.areas (city_id, slug, name) values (${c!.id}, ${s}, ${name}) returning id`)[0]!.id;
  const hidden = await area("test-centre", "Test Centre");
  const warned = await area("test-west", "Test West");
  const place = async (areaId: string) =>
    (await env.admin.sql<{ id: string }[]>`
      insert into public.places (name, category, location, city_id, area_id, listing_status, currency)
      values (${`Test Advisory Bar ${randomUUID().slice(0, 6)}`}, 'drinks',
              extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography, ${c!.id}, ${areaId}, 'live', 'KES')
      returning id`)[0]!.id;
  const event = async (placeId: string) =>
    (await env.admin.sql<{ id: string }[]>`
      insert into public.events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id)
      values (${`Test Advisory Night ${randomUUID().slice(0, 6)}`}, 'events', now() + interval '1 hour', now() + interval '4 hours',
              ${c!.id}, 'live', 'found', ${placeId})
      returning id`)[0]!.id;
  const pHidden = await place(hidden);
  const pWarned = await place(warned);
  // Today and tomorrow in Nairobi, so an event an hour from now is covered whatever the hour.
  const raise = async (areaId: string, level: "warn" | "hide", message: string) =>
    (await env.admin.sql<{ id: string }[]>`
      insert into public.area_advisories (area_id, first_day, last_day, level, message)
      values (${areaId}, (now() at time zone 'Africa/Nairobi')::date, (now() at time zone 'Africa/Nairobi')::date + 1, ${level}, ${message})
      returning id`)[0]!.id;
  return { cityId: c!.id, hidden, warned, pHidden, pWarned, eHidden: await event(pHidden), eWarned: await event(pWarned), raise };
}

describe("area advisories", () => {
  it("GET /advisories lists the ones on now, without who raised them, and a lift counts at once", async () => {
    const w = await world();
    const hideId = await w.raise(w.hidden, "hide", MSG_HIDE);
    await w.raise(w.warned, "warn", MSG_WARN);
    const visitor = caller(env);
    const r = await visitor.client.call("listAdvisories", { query: { cityId: w.cityId } });
    expect(r.advisories.map((a) => [a.areaName, a.level, a.message]).sort()).toEqual([
      ["Test Centre", "hide", MSG_HIDE],
      ["Test West", "warn", MSG_WARN],
    ]);
    expect(Object.keys(r.advisories[0]!)).not.toContain("raisedBy");

    await env.admin.sql`update public.area_advisories set lifted_at = now() where id = ${hideId}`;
    const after = await visitor.client.call("listAdvisories", { query: { cityId: w.cityId } });
    expect(after.advisories.map((a) => a.level)).toEqual(["warn"]);
  });

  it("the events list leaves the hidden area's event out and notes the warned one", async () => {
    const w = await world();
    await w.raise(w.hidden, "hide", MSG_HIDE);
    await w.raise(w.warned, "warn", MSG_WARN);
    const r = await caller(env).client.call("listEvents", { query: { cityId: w.cityId } });
    expect(r.events.map((e) => e.id)).toEqual([w.eWarned]);
    expect(r.events[0]!.advisory).toMatchObject({ areaId: w.warned, level: "warn", message: MSG_WARN });
    expect((r.advisories ?? []).length).toBe(2);
  });

  it("a place in a hidden area still opens on its own page, unchanged", async () => {
    const w = await world();
    await w.raise(w.hidden, "hide", MSG_HIDE);
    const r = await caller(env).client.call("getPlace", { params: { placeId: w.pHidden } });
    expect(r.place.id).toBe(w.pHidden);
    expect(r.place.areaId).toBe(w.hidden);
  });
});
