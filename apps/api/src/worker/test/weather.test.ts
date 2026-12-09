import { describe, expect, it, vi } from "vitest";
import { CONTEXT_DEFAULTS, applyContext } from "../../../../../packages/ranking/src/context";
import {
  MET_CREDIT,
  MET_FORECAST_URL,
  parseForecast,
  runWeatherJob,
  weatherSettings,
  type StoredHour,
  type StoredMeta,
  type WeatherCity,
  type WeatherFetch,
  type WeatherJobInput,
  type WeatherResponse,
  type WeatherStore,
} from "../weather";

/**
 * The weather job (pex33). No database and no network: fetch, the clock and the store are fakes.
 * The User-Agent below is a made-up test value; it holds no real contact.
 * Fixed clock: Saturday 2026-12-05, 12:00 UTC (15:00 in Nairobi).
 */

const T0 = Date.parse("2026-12-05T12:00:00Z");
const MIN = 60_000;
const AGENT = "TestAgent/0.0 (test run only)";

const NAIROBI: WeatherCity = { id: "city-nairobi", slug: "nairobi", lat: -1.2921, lng: 36.8219, timeZone: "Africa/Nairobi" };
const MOMBASA: WeatherCity = { id: "city-mombasa", slug: "mombasa", lat: -4.0435, lng: 39.6682, timeZone: "Africa/Nairobi" };

/** A MET Norway `compact` body with hourly blocks from 12:00Z for `n` hours. */
function body(n = 6, rainMm = 0.4): unknown {
  return {
    properties: {
      timeseries: Array.from({ length: n }, (_, i) => ({
        time: new Date(T0 + i * 60 * MIN).toISOString().replace(".000", ""),
        data: {
          instant: { details: { air_temperature: 21.4 + i, wind_speed: 3.2 } },
          next_1_hours: { summary: { symbol_code: "lightrain" }, details: { precipitation_amount: rainMm } },
        },
      })),
    },
  };
}

function reply(status: number, headers: Record<string, string> = {}, json: unknown = body()): WeatherResponse {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { status, headers: { get: (name) => lower[name.toLowerCase()] ?? null }, json: async () => json };
}

/** A store in memory. */
function fakeStore(cities: WeatherCity[] = [NAIROBI]) {
  const meta = new Map<string, StoredMeta>();
  const hours = new Map<string, StoredHour[]>();
  const saved: { city: string; credit: string }[] = [];
  const store: WeatherStore = {
    cities: async () => cities,
    meta: async (id) => meta.get(id) ?? null,
    save: async (city, h, m, credit) => {
      hours.set(city.id, h);
      meta.set(city.id, m);
      saved.push({ city: city.id, credit });
    },
    touch: async (id, m) => {
      const old = meta.get(id)!;
      meta.set(id, { ...old, fetchedAt: m.fetchedAt, expiresAt: m.expiresAt });
    },
  };
  return { store, meta, hours, saved };
}

interface Call {
  url: string;
  headers: Record<string, string>;
}

function setup(opts: { cities?: WeatherCity[]; enabled?: boolean; userAgent?: string | null; answers?: (call: Call, n: number) => WeatherResponse | Promise<WeatherResponse> } = {}) {
  const clock = { now: T0 };
  const calls: Call[] = [];
  const fakeFetch: WeatherFetch = vi.fn(async (url, init) => {
    calls.push({ url, headers: init.headers });
    return (opts.answers ?? (() => reply(200, { Expires: new Date(clock.now + 30 * MIN).toUTCString(), "Last-Modified": new Date(clock.now).toUTCString() })))(
      { url, headers: init.headers },
      calls.length,
    );
  });
  const mem = fakeStore(opts.cities);
  const warn = vi.fn();
  const input: WeatherJobInput = {
    settings: { enabled: opts.enabled ?? true, userAgent: opts.userAgent === undefined ? AGENT : opts.userAgent },
    fetch: fakeFetch,
    now: () => new Date(clock.now),
    store: mem.store,
    log: { info: vi.fn(), warn },
    attempts: new Map(),
  };
  return { clock, calls, fakeFetch, mem, warn, input, run: () => runWeatherJob(input) };
}

describe("the switch and the User-Agent", () => {
  it("with the switch off, no call is made and the store is not even asked", async () => {
    const t = setup({ enabled: false });
    const cities = vi.spyOn(t.mem.store, "cities");
    expect(await t.run()).toEqual({ skipped: "off" });
    expect(t.fakeFetch).toHaveBeenCalledTimes(0);
    expect(cities).not.toHaveBeenCalled();
  });

  it("an empty or missing User-Agent means no call", async () => {
    for (const userAgent of [null, "", "   "]) {
      const t = setup({ userAgent });
      const settings = weatherSettings({ WEATHER_ENABLED: "on", WEATHER_USER_AGENT: userAgent ?? undefined });
      expect(settings.userAgent).toBeNull();
      expect(await runWeatherJob({ ...t.input, settings })).toEqual({ skipped: "no_user_agent" });
      expect(t.fakeFetch).toHaveBeenCalledTimes(0);
    }
  });

  it("with the switch off and no User-Agent, the answer is `off`", async () => {
    const t = setup({ enabled: false, userAgent: null });
    expect(await t.run()).toEqual({ skipped: "off" });
    expect(t.fakeFetch).toHaveBeenCalledTimes(0);
  });

  it("the settings: off and empty unless set; only exactly `on` turns it on", () => {
    expect(weatherSettings({})).toEqual({ enabled: false, userAgent: null });
    for (const v of ["", "true", "1", "ON", "yes", " on"]) expect(weatherSettings({ WEATHER_ENABLED: v }).enabled).toBe(false);
    expect(weatherSettings({ WEATHER_ENABLED: "on", WEATHER_USER_AGENT: `  ${AGENT} ` })).toEqual({ enabled: true, userAgent: AGENT });
  });
});

describe("one call a city an hour", () => {
  it("sends the User-Agent, the point to four decimals and the licence credit is stored", async () => {
    const t = setup();
    expect(await t.run()).toEqual({ calls: 1, cities: { nairobi: "fetched" } });
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0]!.headers["User-Agent"]).toBe(AGENT);
    expect(t.calls[0]!.headers["If-Modified-Since"]).toBeUndefined();
    expect(t.calls[0]!.url).toBe("https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=-1.2921&lon=36.8219");
    expect(t.mem.saved[0]!.credit).toBe(MET_CREDIT);
    expect(MET_CREDIT).toContain("https://api.met.no/doc/License");
    expect(t.mem.hours.get("city-nairobi")).toHaveLength(6);
  });

  it("two runs inside the hour give one call", async () => {
    const t = setup();
    await t.run();
    t.clock.now = T0 + 20 * MIN;
    expect(await t.run()).toEqual({ calls: 0, cities: { nairobi: "fresh" } });
    t.clock.now = T0 + 59 * MIN;
    await t.run();
    expect(t.fakeFetch).toHaveBeenCalledTimes(1);
  });

  it("an hour on, with `Expires` passed, it asks again and sends If-Modified-Since", async () => {
    const t = setup();
    await t.run();
    const stored = t.mem.meta.get("city-nairobi")!;
    t.clock.now = T0 + 60 * MIN;
    expect(await t.run()).toMatchObject({ calls: 1, cities: { nairobi: "fetched" } });
    expect(t.fakeFetch).toHaveBeenCalledTimes(2);
    expect(t.calls[1]!.headers["If-Modified-Since"]).toBe(stored.lastModified);
  });

  it("each city is its own call, once an hour", async () => {
    const t = setup({ cities: [NAIROBI, MOMBASA] });
    expect(await t.run()).toMatchObject({ calls: 2 });
    t.clock.now = T0 + 10 * MIN;
    expect(await t.run()).toMatchObject({ calls: 0 });
    expect(t.fakeFetch).toHaveBeenCalledTimes(2);
    expect(t.calls[0]!.url).toContain("lat=-1.2921");
    expect(t.calls[1]!.url).toContain("lat=-4.0435");
  });
});

describe("`Expires` is obeyed", () => {
  it("no call before Expires, even when the stored forecast is over an hour old", async () => {
    const t = setup({ answers: () => reply(200, { Expires: new Date(T0 + 3 * 60 * MIN).toUTCString(), "Last-Modified": new Date(T0).toUTCString() }) });
    await t.run();
    t.clock.now = T0 + 2 * 60 * MIN;
    expect(await t.run()).toEqual({ calls: 0, cities: { nairobi: "fresh" } });
    t.clock.now = T0 + 3 * 60 * MIN - 1000;
    await t.run();
    expect(t.fakeFetch).toHaveBeenCalledTimes(1);
    t.clock.now = T0 + 3 * 60 * MIN;
    await t.run();
    expect(t.fakeFetch).toHaveBeenCalledTimes(2);
  });

  it("with no Expires header, the one-hour floor still holds", async () => {
    const t = setup({ answers: () => reply(200, {}) });
    await t.run();
    t.clock.now = T0 + 30 * MIN;
    await t.run();
    expect(t.fakeFetch).toHaveBeenCalledTimes(1);
    t.clock.now = T0 + 61 * MIN;
    await t.run();
    expect(t.fakeFetch).toHaveBeenCalledTimes(2);
  });
});

describe("a 304 keeps what is stored", () => {
  it("the hours stay, the check time and Expires move, and no new call comes inside the hour", async () => {
    const t = setup({
      answers: (_c, n) =>
        n === 1
          ? reply(200, { Expires: new Date(T0 + 30 * MIN).toUTCString(), "Last-Modified": "Sat, 05 Dec 2026 11:55:00 GMT" })
          : reply(304, { Expires: new Date(T0 + 150 * MIN).toUTCString() }, null),
    });
    await t.run();
    const before = t.mem.hours.get("city-nairobi");
    t.clock.now = T0 + 61 * MIN;
    expect(await t.run()).toEqual({ calls: 1, cities: { nairobi: "not_modified" } });
    expect(t.calls[1]!.headers["If-Modified-Since"]).toBe("Sat, 05 Dec 2026 11:55:00 GMT");
    // The stored hours are the very same rows.
    expect(t.mem.hours.get("city-nairobi")).toBe(before);
    expect(t.mem.saved).toHaveLength(1);
    const meta = t.mem.meta.get("city-nairobi")!;
    expect(meta.fetchedAt.getTime()).toBe(T0 + 61 * MIN);
    expect(meta.expiresAt!.getTime()).toBe(T0 + 150 * MIN);
    expect(meta.lastModified).toBe("Sat, 05 Dec 2026 11:55:00 GMT");
    // And it is not asked again before the new Expires.
    t.clock.now = T0 + 120 * MIN;
    await t.run();
    expect(t.fakeFetch).toHaveBeenCalledTimes(2);
  });

  it("a 304 with no Expires keeps the old one", async () => {
    const t = setup({ answers: (_c, n) => (n === 1 ? reply(200, { Expires: new Date(T0 + 30 * MIN).toUTCString() }) : reply(304, {}, null)) });
    await t.run();
    t.clock.now = T0 + 61 * MIN;
    await t.run();
    expect(t.mem.meta.get("city-nairobi")!.expiresAt!.getTime()).toBe(T0 + 30 * MIN);
  });
});

describe("failures", () => {
  it("429: one call, no retry in the run, the status only is logged, and the next city is left alone", async () => {
    const t = setup({ cities: [NAIROBI, MOMBASA], answers: () => reply(429, {}, { secret: "do not log" }) });
    expect(await t.run()).toEqual({ calls: 1, cities: { nairobi: "failed:429" } });
    expect(t.fakeFetch).toHaveBeenCalledTimes(1);
    expect(t.mem.saved).toHaveLength(0);
    expect(t.warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(t.warn.mock.calls)).not.toContain("do not log");
    expect(t.warn.mock.calls[0]![1]).toMatchObject({ status: 429 });
  });

  it("503: no retry, other cities still asked, and a second run inside the hour makes no call", async () => {
    const t = setup({ cities: [NAIROBI, MOMBASA], answers: (c) => (c.url.includes("lat=-1.2921") ? reply(503) : reply(200, { Expires: new Date(T0 + 30 * MIN).toUTCString() })) });
    expect(await t.run()).toEqual({ calls: 2, cities: { nairobi: "failed:503", mombasa: "fetched" } });
    t.clock.now = T0 + 20 * MIN;
    expect(await t.run()).toMatchObject({ calls: 0 });
    expect(t.fakeFetch).toHaveBeenCalledTimes(2);
    // An hour on, the failed city is tried again.
    t.clock.now = T0 + 61 * MIN;
    await t.run();
    expect(t.calls.filter((c) => c.url.includes("lat=-1.2921"))).toHaveLength(2);
  });

  it("a stored forecast survives a failed call", async () => {
    const t = setup({ answers: (_c, n) => (n === 1 ? reply(200, { Expires: new Date(T0 + 30 * MIN).toUTCString() }) : reply(500)) });
    await t.run();
    const before = t.mem.hours.get("city-nairobi");
    t.clock.now = T0 + 61 * MIN;
    expect(await t.run()).toMatchObject({ cities: { nairobi: "failed:500" } });
    expect(t.mem.hours.get("city-nairobi")).toBe(before);
  });

  it("a network error is one call, not retried, not logged with details", async () => {
    const t = setup();
    (t.input.fetch as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => {
      throw new Error("socket hang up secret-detail");
    });
    expect(await t.run()).toEqual({ calls: 1, cities: { nairobi: "failed:no_answer" } });
    expect(JSON.stringify(t.warn.mock.calls)).not.toContain("secret-detail");
    t.clock.now = T0 + 5 * MIN;
    expect(await t.run()).toMatchObject({ calls: 0 });
  });

  it("an answer with no usable hours stores nothing", async () => {
    const t = setup({ answers: () => reply(200, {}, { properties: { timeseries: [] } }) });
    expect(await t.run()).toEqual({ calls: 1, cities: { nairobi: "failed:bad_body" } });
    expect(t.mem.saved).toHaveLength(0);
  });
});

/**
 * A MADE-UP body in the shape of MET Norway's `complete` answer: `next_1_hours.details` holds
 * `probability_of_precipitation` next to `precipitation_amount`. It is not a recorded answer;
 * a real one waits until the terms are accepted.
 */
function completeBody(chance: number, mm: number): unknown {
  return {
    properties: {
      timeseries: Array.from({ length: 3 }, (_, i) => ({
        time: new Date(T0 + i * 60 * MIN).toISOString().replace(".000", ""),
        data: {
          instant: { details: { air_temperature: 22, wind_speed: 2 } },
          next_1_hours: { summary: { symbol_code: "rain" }, details: { precipitation_amount: mm, probability_of_precipitation: chance } },
        },
      })),
    },
  };
}

describe("the complete endpoint and the rain chance", () => {
  it("asks for the `complete` forecast, never `compact`", async () => {
    const t = setup();
    await t.run();
    expect(MET_FORECAST_URL).toMatch(/\/locationforecast\/2\.0\/complete$/);
    expect(t.calls[0]!.url.startsWith(`${MET_FORECAST_URL}?`)).toBe(true);
    expect(t.calls[0]!.url).not.toContain("compact");
  });

  it("a complete-shaped body gives a stored rain chance, and 80% with 0.6 mm lowers an outdoor item", async () => {
    const t = setup({ answers: () => reply(200, { Expires: new Date(T0 + 30 * MIN).toUTCString() }, completeBody(80, 0.6)) });
    await t.run();
    const stored = t.mem.hours.get("city-nairobi")!;
    expect(stored[0]!.forecast.rainChancePct).toBe(80);
    expect(stored[0]!.forecast.rainMm).toBe(0.6);
    expect(stored[0]!.forecast.fetchedAt.getTime()).toBe(T0);

    const settings = { ...CONTEXT_DEFAULTS, enabled: true };
    const at = new Date(T0 + 10 * MIN);
    const out = applyContext([{ setting: "outdoor" as const, score: 1 }, { setting: "indoor" as const, score: 1 }], {
      forecasts: stored.map((h) => h.forecast),
      daylightOn: () => null,
      timeZone: NAIROBI.timeZone,
      atOf: () => at,
      settings,
      now: new Date(T0 + 30 * MIN),
    });
    expect(out[0]!.score).toBeCloseTo(0.7);
    expect(out[1]!.score).toBe(1);
  });
});

describe("the global forecast: amount only, no rain chance (Nairobi)", () => {
  it("0.6 mm and no chance lowers an outdoor item; 0.4 mm does not", async () => {
    const run = async (mm: number) => {
      // body() is the global shape: precipitation_amount only, no probability_of_precipitation.
      const t = setup({ answers: () => reply(200, { Expires: new Date(T0 + 30 * MIN).toUTCString() }, body(3, mm)) });
      await t.run();
      const stored = t.mem.hours.get("city-nairobi")!;
      expect(stored[0]!.forecast.rainChancePct).toBeNull();
      const at = new Date(T0 + 10 * MIN);
      return applyContext([{ setting: "outdoor" as const, score: 1 }, { setting: "indoor" as const, score: 1 }], {
        forecasts: stored.map((h) => h.forecast),
        daylightOn: () => null,
        timeZone: NAIROBI.timeZone,
        atOf: () => at,
        settings: { ...CONTEXT_DEFAULTS, enabled: true },
        now: new Date(T0 + 30 * MIN),
      });
    };
    const wet = await run(0.6);
    expect(wet[0]!.score).toBeCloseTo(0.7);
    expect(wet[1]!.score).toBe(1);
    const dry = await run(0.4);
    expect(dry[0]!.score).toBe(1);
  });
});

describe("parseForecast", () => {
  const from = new Date(T0 + 20 * MIN);

  it("reads rain, temperature, wind, the symbol and the daylight of the city date", () => {
    const rows = parseForecast(body(3, 1.6), from, NAIROBI);
    expect(rows).toHaveLength(3);
    const first = rows[0]!;
    expect(first.forecast).toMatchObject({ rainMm: 1.6, rainChancePct: null, temperatureC: 21.4, windMs: 3.2, symbol: "lightrain" });
    expect(first.forecast.hour.toISOString()).toBe("2026-12-05T12:00:00.000Z");
    // Sunrise 06:17 and sunset 18:29 in Nairobi, within a few minutes (the formula's own tests are in the ranking package).
    expect(first.sunrise!.toISOString().slice(0, 13)).toBe("2026-12-05T03");
    expect(first.sunset!.toISOString().slice(0, 13)).toBe("2026-12-05T15");
  });

  it("keeps a rain chance when the source gives one, as a whole number from 0 to 100", () => {
    const b = body(1) as { properties: { timeseries: { data: { next_1_hours: { details: Record<string, number> } } }[] } };
    b.properties.timeseries[0]!.data.next_1_hours.details.probability_of_precipitation = 73.6;
    expect(parseForecast(b, from, NAIROBI)[0]!.forecast.rainChancePct).toBe(74);
  });

  it("leaves out hours with no one-hour block, off-the-hour times, past hours and anything past 48 hours", () => {
    const b = body(60) as { properties: { timeseries: { time: string; data: { next_1_hours?: unknown } }[] } };
    delete b.properties.timeseries[2]!.data.next_1_hours;
    b.properties.timeseries[3]!.time = "2026-12-05T15:30:00Z";
    const rows = parseForecast(b, new Date(T0 + 60 * MIN), NAIROBI);
    // from 13:00Z: indices 1.., minus index 2 and 3, and only the 48 hours from 13:00Z.
    expect(rows.every((r) => r.forecast.hour.getTime() >= T0 + 60 * MIN)).toBe(true);
    expect(rows.every((r) => r.forecast.hour.getTime() < T0 + 49 * 60 * MIN)).toBe(true);
    expect(rows.some((r) => r.forecast.hour.getTime() === T0 + 2 * 60 * MIN)).toBe(false);
    expect(rows.some((r) => r.forecast.hour.getTime() === T0 + 3 * 60 * MIN)).toBe(false);
  });

  it("nonsense gives an empty list, not a throw", () => {
    for (const junk of [null, undefined, 3, "x", {}, { properties: {} }, { properties: { timeseries: "no" } }]) {
      expect(parseForecast(junk, from, NAIROBI)).toEqual([]);
    }
  });
});
