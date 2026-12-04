/**
 * The weather store's four queries against a real database (pex33, review round 1, major 3).
 * `dbWeatherStore(db)` is run as the service role over `public.city_context` and `public.cities`;
 * the assertions read the table as the test's admin login.
 *
 * Each test makes its own made-up city, so other tests' rows never show. Only whole UTC hours near
 * the real `now()` are used, because the delete rule is written against the database's clock.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dbWeatherStore, type StoredHour, type StoredMeta, type WeatherCity } from "../../src/worker/weather";
import { testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const HOUR = 3_600_000;
const wholeHour = (offsetHours: number) => new Date(Math.floor(Date.now() / HOUR) * HOUR + offsetHours * HOUR);

async function makeCity(opts: { launched?: boolean; point?: boolean } = {}): Promise<WeatherCity & { slug: string }> {
  const slug = `test-wstore-${randomUUID().slice(0, 8)}`;
  const launched = opts.launched ?? true;
  const lat = -1.2921;
  const lng = 36.8219;
  const [c] =
    opts.point === false
      ? await env.admin.sql<{ id: string }[]>`
          insert into public.cities (slug, name, country, time_zone, currency, launched)
          values (${slug}, 'Test Weather City', 'KE', 'Africa/Nairobi', 'KES', ${launched}) returning id`
      : await env.admin.sql<{ id: string }[]>`
          insert into public.cities (slug, name, country, time_zone, currency, launched, centre)
          values (${slug}, 'Test Weather City', 'KE', 'Africa/Nairobi', 'KES', ${launched},
                  extensions.st_setsrid(extensions.st_makepoint(${lng}, ${lat}), 4326)::extensions.geography) returning id`;
  return { id: c!.id, slug, lat, lng, timeZone: "Africa/Nairobi" };
}

function hourRow(hour: Date, over: Partial<StoredHour["forecast"]> = {}): StoredHour {
  return {
    forecast: { hour, fetchedAt: new Date(), rainChancePct: 40, rainMm: 0.2, temperatureC: 21.5, windMs: 3.1, symbol: "cloudy", ...over },
    sunrise: new Date(hour.getTime() - 6 * HOUR),
    sunset: new Date(hour.getTime() + 6 * HOUR),
  };
}

const meta = (fetchedAt: Date, expiresAt: Date | null = null, lastModified: string | null = null): StoredMeta => ({ fetchedAt, expiresAt, lastModified });

type Row = {
  hour: Date;
  rainChancePct: number | null;
  rainMm: string | null;
  fetchedAt: Date;
  expiresAt: Date | null;
  lastModified: string | null;
  symbol: string | null;
  credit: string;
};
const rowsOf = (cityId: string) =>
  env.admin.sql<Row[]>`
    select hour, rain_chance_pct, rain_mm, fetched_at, expires_at, last_modified, symbol, credit
      from public.city_context where city_id = ${cityId} order by hour`;

describe("dbWeatherStore", () => {
  it("save twice: one row per hour, with the newer values", async () => {
    const city = await makeCity();
    const store = dbWeatherStore(env.deps.db);
    const h1 = wholeHour(1);
    const h2 = wholeHour(2);
    const first = meta(new Date(Date.now() - 2 * HOUR), new Date(Date.now() - HOUR), "Sat, 05 Dec 2026 10:00:00 GMT");
    await store.save(city, [hourRow(h1, { rainChancePct: 10 }), hourRow(h2, { rainChancePct: 20 })], first, "credit one");

    const second = meta(new Date(Date.now() - 60_000), new Date(Date.now() + HOUR), "Sat, 05 Dec 2026 12:00:00 GMT");
    await store.save(city, [hourRow(h1, { rainChancePct: 90, rainMm: 2.4, symbol: "rain" }), hourRow(h2, { rainChancePct: 80 })], second, "credit two");

    const rows = await rowsOf(city.id);
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.hour.getTime())).toEqual([h1.getTime(), h2.getTime()]);
    expect(rows[0]).toMatchObject({ rainChancePct: 90, symbol: "rain", credit: "credit two", lastModified: "Sat, 05 Dec 2026 12:00:00 GMT" });
    expect(Number(rows[0]!.rainMm)).toBe(2.4);
    expect(rows[1]!.rainChancePct).toBe(80);
    expect(rows[0]!.fetchedAt.getTime()).toBe(second.fetchedAt.getTime());
    expect(rows[0]!.expiresAt!.getTime()).toBe(second.expiresAt!.getTime());
  });

  it("meta returns the newest fetched_at of the city, and null for a city with no rows", async () => {
    const city = await makeCity();
    const other = await makeCity();
    const store = dbWeatherStore(env.deps.db);
    expect(await store.meta(city.id)).toBeNull();

    const older = new Date(Date.now() - 3 * HOUR);
    const newer = new Date(Date.now() - HOUR);
    const exp = new Date(Date.now() + HOUR);
    await store.save(city, [hourRow(wholeHour(1))], meta(older, null, "old"), "c");
    await store.save(city, [hourRow(wholeHour(2))], meta(newer, exp, "new"), "c");
    await store.save(other, [hourRow(wholeHour(1))], meta(new Date(), null, "other city"), "c");

    const got = await store.meta(city.id);
    expect(got!.fetchedAt.getTime()).toBe(newer.getTime());
    expect(got!.expiresAt!.getTime()).toBe(exp.getTime());
    expect(got!.lastModified).toBe("new");
  });

  it("touch moves fetched_at and expires_at only", async () => {
    const city = await makeCity();
    const store = dbWeatherStore(env.deps.db);
    const h = wholeHour(1);
    await store.save(city, [hourRow(h, { rainChancePct: 55, rainMm: 0.7, temperatureC: 19.5, windMs: 4.5, symbol: "rain" })], meta(new Date(Date.now() - 2 * HOUR), null, "lm"), "the credit");
    const [before] = await env.admin.sql<Record<string, unknown>[]>`select * from public.city_context where city_id = ${city.id}`;

    const fetchedAt = new Date(Date.now() - 1000);
    const expiresAt = new Date(Date.now() + HOUR);
    await store.touch(city.id, { fetchedAt, expiresAt });

    const [after] = await env.admin.sql<Record<string, unknown>[]>`select * from public.city_context where city_id = ${city.id}`;
    expect((after!.fetchedAt as Date).getTime()).toBe(fetchedAt.getTime());
    expect((after!.expiresAt as Date).getTime()).toBe(expiresAt.getTime());
    const without = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== "fetchedAt" && k !== "expiresAt"));
    const restBefore = without(before!);
    const restAfter = without(after!);
    expect(restAfter).toEqual(restBefore);
    expect(restAfter.rainChancePct).toBe(55);
    expect(restAfter.lastModified).toBe("lm");

    // A touch with no Expires clears it, as the job sends it.
    await store.touch(city.id, { fetchedAt, expiresAt: null });
    expect((await store.meta(city.id))!.expiresAt).toBeNull();
  });

  it("save deletes this city's hours more than 24 hours old and keeps the rest", async () => {
    const city = await makeCity();
    const other = await makeCity();
    const store = dbWeatherStore(env.deps.db);
    const m = meta(new Date(), null, null);
    // Rows that were stored earlier, written straight in: an old hour, one just inside the limit, and another city's old hour.
    for (const [id, h] of [
      [city.id, wholeHour(-30)],
      [city.id, wholeHour(-23)],
      [other.id, wholeHour(-30)],
    ] as const) {
      await env.admin.sql`
        insert into public.city_context (city_id, hour, fetched_at, credit)
        values (${id}, ${h.toISOString()}::timestamptz, now(), 'seed')`;
    }
    await store.save(city, [hourRow(wholeHour(1))], m, "c");

    const hours = (await rowsOf(city.id)).map((r) => r.hour.getTime());
    expect(hours).toEqual([wholeHour(-23).getTime(), wholeHour(1).getTime()]);
    // Another city's rows are not this save's business.
    expect(await rowsOf(other.id)).toHaveLength(1);
  });

  it("cities returns launched cities that have a point, with the point as lat and lng", async () => {
    const good = await makeCity();
    const notLaunched = await makeCity({ launched: false });
    const noPoint = await makeCity({ point: false });
    const store = dbWeatherStore(env.deps.db);

    const got = await store.cities();
    const slugs = got.map((c) => c.slug);
    expect(slugs).toContain(good.slug);
    expect(slugs).not.toContain(notLaunched.slug);
    expect(slugs).not.toContain(noPoint.slug);
    const mine = got.find((c) => c.slug === good.slug)!;
    expect(mine).toMatchObject({ id: good.id, timeZone: "Africa/Nairobi" });
    expect(mine.lat).toBeCloseTo(good.lat, 4);
    expect(mine.lng).toBeCloseTo(good.lng, 4);
  });
});
