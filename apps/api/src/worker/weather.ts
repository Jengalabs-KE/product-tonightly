import type { Db } from "../lib/db";
import type { Logger } from "../lib/providers";
import type { JobHandler } from "./handlers";
// The ranking package, read from source (as the trending job does).
import { cityDateOf, sunTimes, type HourForecast } from "../../../../packages/ranking/src/context";

/**
 * Weather for Explore (pex33): one forecast call per city, at most once an hour, and no call at all
 * while the switch is off.
 *
 * Source: the MET Norway forecast API (open data, NLOD 2.0 and CC BY 4.0). Its terms: under 20
 * requests a second for the whole app; every request carries a User-Agent that names us and holds a
 * company contact; do not ask again before the `Expires` header says so; send `If-Modified-Since`.
 * A person in authority must read and accept the terms before any use. So:
 *
 * - `WEATHER_ENABLED` is off unless it is exactly `on` (same style as `STAGING_SEED_SIGNIN`).
 * - `WEATHER_USER_AGENT` has no default. Empty means no call. No contact is written into code.
 *
 * The job takes fetch, the clock and the store as parameters, so a test never touches the network
 * or a database. A failed call (429, 5xx, a network error) is not retried inside the run and logs the
 * status only; the next hourly run tries again.
 */

export const WEATHER_JOB = "weather.hourly";
export const MET_FORECAST_URL = "https://api.met.no/weatherapi/locationforecast/2.0/complete";
export const MET_CREDIT = "Weather data from MET Norway (api.met.no), licensed NLOD 2.0 and CC BY 4.0. Licence: https://api.met.no/doc/License";
/** The most often a city is asked, whatever `Expires` says. */
export const MIN_INTERVAL_MS = 3_600_000;
/** How far ahead hours are kept. */
const KEEP_HOURS_AHEAD = 48;

export interface WeatherSettings {
  enabled: boolean;
  /** The User-Agent sent to MET Norway. `null` when the setting is empty. */
  userAgent: string | null;
}

/** The two settings from the environment. Off, and no User-Agent, unless set. */
export function weatherSettings(env: Record<string, string | undefined> = process.env): WeatherSettings {
  const agent = (env.WEATHER_USER_AGENT ?? "").trim();
  return { enabled: env.WEATHER_ENABLED === "on", userAgent: agent === "" ? null : agent };
}

export interface WeatherCity {
  id: string;
  slug: string;
  lat: number;
  lng: number;
  timeZone: string;
}

/** What the store remembers about the last good call for a city. */
export interface StoredMeta {
  fetchedAt: Date;
  expiresAt: Date | null;
  lastModified: string | null;
}

/** One city-hour row: the forecast and the daylight of the city date it falls on. */
export interface StoredHour {
  forecast: HourForecast;
  sunrise: Date | null;
  sunset: Date | null;
}

export interface WeatherStore {
  /** The cities to ask about: launched, with a point. */
  cities(): Promise<WeatherCity[]>;
  meta(cityId: string): Promise<StoredMeta | null>;
  /** Keep a new forecast. Replaces the hours it covers. */
  save(city: WeatherCity, hours: StoredHour[], meta: StoredMeta, credit: string): Promise<void>;
  /** A 304: the stored hours stay as they are; only the check time and `Expires` move. */
  touch(cityId: string, meta: { fetchedAt: Date; expiresAt: Date | null }): Promise<void>;
}

/** What the job needs from a response. The platform's `Response` fits. */
export interface WeatherResponse {
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}
export type WeatherFetch = (
  url: string,
  init: { method: "GET"; headers: Record<string, string>; signal?: AbortSignal },
) => Promise<WeatherResponse>;

export interface WeatherJobInput {
  settings: WeatherSettings;
  fetch: WeatherFetch;
  now: () => Date;
  store: WeatherStore;
  log: Pick<Logger, "info" | "warn">;
  /** When each city was last asked, success or not. Keeps a failed city to one call an hour too. */
  attempts?: Map<string, number>;
}

export type WeatherJobResult =
  | { skipped: "off" | "no_user_agent" }
  | { calls: number; cities: Record<string, string> };

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : new Date(t);
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function obj(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/**
 * The hours of a MET Norway `complete` body that have a one-hour block: rain in the hour, the
 * chance of rain, temperature, wind and the symbol. Only `complete` names
 * `probability_of_precipitation`; `compact` leaves it out. Each hour is stamped `fetchedAt: from`. Hours before `from` or more than 48 hours on are left out.
 * Nothing usable gives an empty list.
 */
export function parseForecast(body: unknown, from: Date, city: WeatherCity): StoredHour[] {
  const series = obj(obj(body).properties).timeseries;
  if (!Array.isArray(series)) return [];
  const earliest = Math.floor(from.getTime() / MIN_INTERVAL_MS) * MIN_INTERVAL_MS;
  const latest = earliest + KEEP_HOURS_AHEAD * MIN_INTERVAL_MS;
  const daylight = new Map<string, { sunrise: Date | null; sunset: Date | null }>();
  const out: StoredHour[] = [];
  for (const entry of series) {
    const e = obj(entry);
    const hour = typeof e.time === "string" ? new Date(e.time) : null;
    if (!hour || Number.isNaN(hour.getTime()) || hour.getTime() % MIN_INTERVAL_MS !== 0) continue;
    if (hour.getTime() < earliest || hour.getTime() >= latest) continue;
    const data = obj(e.data);
    const next = obj(data.next_1_hours);
    if (Object.keys(next).length === 0) continue;
    const instant = obj(obj(data.instant).details);
    const details = obj(next.details);
    const chance = num(details.probability_of_precipitation);
    const symbol = obj(next.summary).symbol_code;
    const date = cityDateOf(hour, city.timeZone);
    let sun = daylight.get(date);
    if (!sun) {
      const d = sunTimes(date, { lat: city.lat, lng: city.lng }, city.timeZone);
      sun = { sunrise: d.sunrise, sunset: d.sunset };
      daylight.set(date, sun);
    }
    out.push({
      forecast: {
        hour,
        fetchedAt: from,
        rainChancePct: chance === null ? null : Math.min(100, Math.max(0, Math.round(chance))),
        rainMm: num(details.precipitation_amount),
        temperatureC: num(instant.air_temperature),
        windMs: num(instant.wind_speed),
        symbol: typeof symbol === "string" && symbol !== "" ? symbol : null,
      },
      ...sun,
    });
  }
  return out;
}

/**
 * One run. Per city, no call when the stored forecast is before its `Expires` or under an hour old,
 * or when the city was asked within the hour (a failed call counts). Otherwise one GET, with the
 * User-Agent and, when a forecast is stored, `If-Modified-Since`. 200 stores the hours; 304 keeps
 * them; anything else is logged by status and left for the next hourly run.
 */
export async function runWeatherJob(input: WeatherJobInput): Promise<WeatherJobResult> {
  const { settings, store, log } = input;
  if (!settings.enabled) return { skipped: "off" };
  if (!settings.userAgent) return { skipped: "no_user_agent" };
  const attempts = input.attempts ?? new Map<string, number>();
  const result: Record<string, string> = {};
  let calls = 0;

  for (const city of await store.cities()) {
    const now = input.now();
    const meta = await store.meta(city.id);
    const asked = attempts.get(city.id);
    const stillGood = meta?.expiresAt ? now.getTime() < meta.expiresAt.getTime() : false;
    const young = meta ? now.getTime() - meta.fetchedAt.getTime() < MIN_INTERVAL_MS : false;
    const recent = asked !== undefined && now.getTime() - asked < MIN_INTERVAL_MS;
    if (stillGood || young || recent) {
      result[city.slug] = "fresh";
      continue;
    }

    const headers: Record<string, string> = { "User-Agent": settings.userAgent, Accept: "application/json" };
    if (meta?.lastModified) headers["If-Modified-Since"] = meta.lastModified;
    const lat = city.lat.toFixed(4);
    const lng = city.lng.toFixed(4);
    attempts.set(city.id, now.getTime());
    calls++;

    let res: WeatherResponse;
    try {
      res = await input.fetch(`${MET_FORECAST_URL}?lat=${lat}&lon=${lng}`, { method: "GET", headers, signal: AbortSignal.timeout(15_000) });
    } catch {
      log.warn("weather: no answer", { city: city.slug });
      result[city.slug] = "failed:no_answer";
      continue;
    }

    const expiresAt = parseDate(res.headers.get("expires"));
    if (res.status === 304 && meta) {
      await store.touch(city.id, { fetchedAt: now, expiresAt: expiresAt ?? meta.expiresAt });
      result[city.slug] = "not_modified";
      continue;
    }
    if (res.status !== 200) {
      // Status only: no body, no headers.
      log.warn("weather: not ok", { city: city.slug, status: res.status });
      result[city.slug] = `failed:${res.status}`;
      // Asked too often or turned away: do not go on to the next city this run.
      if (res.status === 429 || res.status === 403) break;
      continue;
    }

    let hours: StoredHour[] = [];
    try {
      hours = parseForecast(await res.json(), now, city);
    } catch {
      hours = [];
    }
    if (hours.length === 0) {
      log.warn("weather: body not usable", { city: city.slug, status: res.status });
      result[city.slug] = "failed:bad_body";
      continue;
    }
    await store.save(city, hours, { fetchedAt: now, expiresAt, lastModified: res.headers.get("last-modified") }, MET_CREDIT);
    result[city.slug] = "fetched";
  }
  return { calls, cities: result };
}

/** The store over `public.city_context`. Each call is its own short transaction as the service. */
export function dbWeatherStore(db: Db): WeatherStore {
  return {
    cities: () =>
      db.service(null, async (tx) => {
        const rows = await tx<{ id: string; slug: string; timeZone: string; lat: number; lng: number }[]>`
          select id, slug, time_zone, extensions.st_y(centre::extensions.geometry) as lat,
                 extensions.st_x(centre::extensions.geometry) as lng
            from public.cities where launched and centre is not null order by slug`;
        return rows.map((r) => ({ id: r.id, slug: r.slug, timeZone: r.timeZone, lat: Number(r.lat), lng: Number(r.lng) }));
      }),

    meta: (cityId) =>
      db.service(null, async (tx) => {
        const [row] = await tx<{ fetchedAt: Date; expiresAt: Date | null; lastModified: string | null }[]>`
          select fetched_at, expires_at, last_modified from public.city_context
           where city_id = ${cityId} order by fetched_at desc limit 1`;
        return row ? { fetchedAt: row.fetchedAt, expiresAt: row.expiresAt, lastModified: row.lastModified } : null;
      }),

    save: (city, hours, meta, credit) =>
      db.service(null, async (tx) => {
        for (const h of hours) {
          const f = h.forecast;
          await tx`
            insert into public.city_context
              (city_id, hour, rain_chance_pct, rain_mm, temperature_c, wind_ms, symbol, fetched_at, expires_at, last_modified,
               sunrise_at, sunset_at, credit)
            values (${city.id}, ${f.hour.toISOString()}::timestamptz, ${f.rainChancePct ?? null}::smallint, ${f.rainMm ?? null}::numeric,
                    ${f.temperatureC ?? null}::numeric, ${f.windMs ?? null}::numeric, ${f.symbol ?? null}::text,
                    ${meta.fetchedAt.toISOString()}::timestamptz, ${meta.expiresAt ? meta.expiresAt.toISOString() : null}::timestamptz,
                    ${meta.lastModified}::text, ${h.sunrise ? h.sunrise.toISOString() : null}::timestamptz,
                    ${h.sunset ? h.sunset.toISOString() : null}::timestamptz, ${credit}::text)
            on conflict (city_id, hour) do update set
              rain_chance_pct = excluded.rain_chance_pct, rain_mm = excluded.rain_mm, temperature_c = excluded.temperature_c,
              wind_ms = excluded.wind_ms, symbol = excluded.symbol, fetched_at = excluded.fetched_at,
              expires_at = excluded.expires_at, last_modified = excluded.last_modified, sunrise_at = excluded.sunrise_at,
              sunset_at = excluded.sunset_at, credit = excluded.credit`;
        }
        // Hours already gone are not kept for long.
        await tx`delete from public.city_context where city_id = ${city.id} and hour < now() - interval '24 hours'`;
      }),

    touch: (cityId, meta) =>
      db.service(null, async (tx) => {
        await tx`
          update public.city_context
             set fetched_at = ${meta.fetchedAt.toISOString()}::timestamptz,
                 expires_at = ${meta.expiresAt ? meta.expiresAt.toISOString() : null}::timestamptz
           where city_id = ${cityId}`;
      }),
  };
}

/** When each city was last asked, for the life of the worker process. */
const ATTEMPTS = new Map<string, number>();

/** Registered in handlers.ts. The schedule row `weather_hourly` (kind `weather.hourly`) runs it each hour. */
export const weatherJobHandlers: Record<string, JobHandler> = {
  [WEATHER_JOB]: async (deps) =>
    ({
      ...(await runWeatherJob({
        settings: weatherSettings(),
        fetch: (url, init) => fetch(url, init),
        now: () => new Date(),
        store: dbWeatherStore(deps.db),
        log: deps.log,
        attempts: ATTEMPTS,
      })),
    }),
};
