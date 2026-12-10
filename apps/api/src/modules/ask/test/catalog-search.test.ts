/**
 * `DbCatalog.rankingSearch` hands the whole request to `ranking.search`: area, kinds, opening time
 * and limit all count. Made-up places only; one made-up word in every name keeps other rows out.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nairobi, testEnv, type TestEnv } from "../../../../test/helpers";
import { DbCatalog } from "../catalog";

const WORD = `zq${randomUUID().replace(/[^a-f]/g, "").slice(0, 8)}x`;

let env: TestEnv;
let catalog: DbCatalog;
let areaA: string;
let openInA: string;
let closedInA: string;
let openInB: string;
let eventInA: string;
/** Tomorrow at 12:00 in Nairobi (09:00 UTC). */
let noon: Date;

async function place(areaId: string, hours: string, n: number): Promise<string> {
  const week = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), [hours]]));
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, location, city_id, area_id, listing_status, hours, booking_method, confidence, last_verified)
    values (${`Made-up ${WORD} ${n}`}, 'food',
            extensions.st_setsrid(extensions.st_makepoint(${36.81 + n * 0.001}, -1.268), 4326)::extensions.geography,
            ${await nairobi(env)}, ${areaId}, 'live', ${env.admin.sql.json(week)}, 'walk_in', 0.9, now())
    returning id`;
  return p!.id;
}

beforeAll(async () => {
  env = await testEnv();
  catalog = new DbCatalog(env.deps);
  const city = await nairobi(env);
  const areas = await env.admin.sql<{ id: string }[]>`select id from public.areas where city_id = ${city} order by name limit 2`;
  areaA = areas[0]!.id;
  noon = new Date(Date.now() + 86_400_000);
  noon.setUTCHours(9, 0, 0, 0);
  openInA = await place(areaA, "10:00-23:00", 1);
  closedInA = await place(areaA, "18:00-23:00", 2);
  openInB = await place(areas[1]!.id, "10:00-23:00", 3);
  const [e] = await env.admin.sql<{ id: string }[]>`
    insert into public.events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id)
    values (${`Made-up ${WORD} gig`}, 'events', ${noon}, ${new Date(noon.getTime() + 3 * 3600_000)}, ${city}, 'live', 'verified', ${openInA})
    returning id`;
  eventInA = e!.id;
  await env.admin.sql`select ranking.refresh_places(${[openInA, closedInA, openInB]}::uuid[])`;
  await env.admin.sql`select ranking.refresh_events(${[eventInA]}::uuid[])`;
});

afterAll(async () => {
  await env.close();
});

async function ids(req: Parameters<DbCatalog["rankingSearch"]>[1]): Promise<string[]> {
  const res = await catalog.rankingSearch(null, { city: "nairobi", q: WORD, parse: false, ...req });
  return res.results.map((r) => r.id).sort();
}

describe("DbCatalog.rankingSearch passes the request on", () => {
  it("returns only the places of the asked-for area", async () => {
    expect(await ids({ kinds: ["place"], filters: { areaIds: [areaA] } })).toEqual([openInA, closedInA].sort());
  });

  it("returns no events when only places are asked for", async () => {
    // The event is there to be found.
    expect(await ids({ kinds: ["event"] })).toEqual([eventInA]);
    expect(await ids({ kinds: ["place"] })).toEqual([openInA, closedInA, openInB].sort());
  });

  it("leaves out a place that is closed at openAt and keeps the open ones", async () => {
    expect(await ids({ kinds: ["place"], filters: { openAt: noon } })).toEqual([openInA, openInB].sort());
  });

  it("keeps to the limit", async () => {
    expect(await ids({ kinds: ["place"], limit: 1 })).toHaveLength(1);
  });

  it("applies the limit to places and events together, not to each kind", async () => {
    // Four listings match across the two kinds; a limit of 1 that reached each kind separately would return 2.
    expect(await ids({ kinds: ["place", "event"], limit: 1 })).toHaveLength(1);
    expect(await ids({ kinds: ["place", "event"], limit: 4 })).toHaveLength(4);
  });
});
