/**
 * PF21: what GET /today says about the trend run, from a real database: the hour of the published
 * list, and the hourly job switched off. A made-up city and bar. Run with the database gate:
 * pnpm --filter @tonightly/api test:db, then vitest.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { trendState } from "../../src/modules/places/trending";
import { caller, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
let slug: string;
let cityId: string;
let placeId: string;

/** The start of the hour `hoursAgo` hours back. */
const hourAgo = (hoursAgo: number) => new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000 - hoursAgo * 3_600_000);

beforeAll(async () => {
  env = await testEnv();
  slug = `today-t-${randomUUID().slice(0, 8)}`;
  const [c] = await env.admin.sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency, centre, launched)
    values (${slug}, 'Today Trend City', 'KE', 'Africa/Nairobi', 'KES',
            extensions.st_setsrid(extensions.st_makepoint(34.5, 0.6), 4326)::extensions.geography, false) returning id`;
  cityId = c!.id;
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, location, city_id, listing_status, currency)
    values (${`Test Trend Bar ${randomUUID().slice(0, 6)}`}, 'drinks',
            extensions.st_setsrid(extensions.st_makepoint(34.5, 0.6), 4326)::extensions.geography, ${cityId}, 'live', 'KES') returning id`;
  placeId = p!.id;
});
afterAll(async () => {
  await env.admin.sql`update public.job_schedules set enabled = true where name = 'trending_hourly'`;
  await env.close();
});

describe("GET /today: the trend run", () => {
  it("with nothing listed, claims no time", async () => {
    const r = await caller(env).client.call("getToday", { query: { city: slug } });
    expect(r.trends).toEqual({ countedAt: null, paused: false });
  });

  it("gives the hour of the published list, old or not", async () => {
    const hour = hourAgo(5);
    await env.admin.sql`
      insert into ranking.trending_lists (kind, id, city_id, rank, score, reasons, total, last24h, is_new, hour)
      values ('place', ${placeId}, ${cityId}, 1, 3.5, '[{"signal":"save","count":5}]'::jsonb, 5, 5, false, ${hour})`;
    await env.admin.sql`
      insert into ranking.trending_entries (kind, item_id, city_id, rank, score, why, reason_text, reasons, status, hour, published_at)
      values ('place', ${placeId}, ${cityId}, 1, 3.5, 'entered', 'Made up for a test', '[]'::jsonb, 'published', ${hour}, now())`;
    const r = await caller(env).client.call("getToday", { query: { city: slug } });
    expect(r.trends).toEqual({ countedAt: hour.toISOString(), paused: false });
    expect(r.rows.find((x) => x.key === "trending_near")!.cards.map((c) => c.id)).toContain(placeId);
    expect(await trendState(env.deps, cityId)).toEqual({ countedAt: hour.toISOString(), paused: false });
  });

  it("with the hourly run switched off, says paused and shows no trend card", async () => {
    await env.admin.sql`update public.job_schedules set enabled = false where name = 'trending_hourly'`;
    const r = await caller(env).client.call("getToday", { query: { city: slug } });
    expect(r.trends).toEqual({ countedAt: null, paused: true });
    const trending = r.rows.find((x) => x.key === "trending_near")!;
    expect(trending.cards).toEqual([]);
    expect(trending.empty).toBe("Trend counts are switched off for now.");
  });
});
