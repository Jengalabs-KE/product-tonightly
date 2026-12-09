import { describe, expect, it } from "vitest";
import {
  CONTEXT_DEFAULTS,
  applyContext,
  cityDateOf,
  contextFactor,
  forecastForHour,
  parseContextSettings,
  scaleScore,
  sunTimes,
  type ContextCandidate,
  type ContextSettings,
  type Daylight,
  type HourForecast,
} from "../src/context";

/**
 * Weather and daylight in the ranking (pex33). A fixed clock: Africa/Nairobi (UTC+3, no daylight
 * saving), Saturday 2026-12-05. 15:00 in Nairobi is 12:00 UTC. Made-up items only.
 */

const ZONE = "Africa/Nairobi";
const NAIROBI = { lat: -1.29, lng: 36.82 };
const nairobi = (hhmm: string) => new Date(`2026-12-05T${hhmm}:00+03:00`);
const ON: ContextSettings = { ...CONTEXT_DEFAULTS, enabled: true };

/** The clock the tests ask the ranking with: 14:30, and forecasts fetched an hour before it. */
const NOW = nairobi("14:30");
const HOUR_MS = 3_600_000;
const hourAt = (hhmm: string, rest: Partial<HourForecast> = {}): HourForecast => ({ hour: nairobi(hhmm), fetchedAt: new Date(NOW.getTime() - HOUR_MS), ...rest });
const DAYLIGHT = sunTimes("2026-12-05", NAIROBI, ZONE);

describe("contextFactor", () => {
  const park = { setting: "outdoor" as const };
  const cafe = { setting: "indoor" as const };

  const rows: { name: string; item: { setting?: "indoor" | "outdoor" | null; daytimeOnly?: boolean | null; category?: string }; forecast: HourForecast | null; at: string; lower: boolean }[] = [
    { name: "rain at 15:00 lowers an outdoor item", item: park, forecast: hourAt("15:00", { rainChancePct: 80 }), at: "15:20", lower: true },
    { name: "an indoor item is unchanged in the same rain", item: cafe, forecast: hourAt("15:00", { rainChancePct: 80 }), at: "15:20", lower: false },
    { name: "an item with no setting is unchanged", item: {}, forecast: hourAt("15:00", { rainChancePct: 80 }), at: "15:20", lower: false },
    { name: "1 mm in the hour counts as rain", item: park, forecast: hourAt("15:00", { rainMm: 1 }), at: "15:00", lower: true },
    { name: "0.6 mm with no rain chance (the global forecast) lowers an outdoor item", item: park, forecast: hourAt("15:00", { rainMm: 0.6, rainChancePct: null }), at: "15:00", lower: true },
    { name: "0.5 mm with no rain chance counts as rain", item: park, forecast: hourAt("15:00", { rainMm: 0.5 }), at: "15:00", lower: true },
    { name: "0.4 mm with no rain chance changes nothing", item: park, forecast: hourAt("15:00", { rainMm: 0.4, rainChancePct: null }), at: "15:00", lower: false },
    { name: "0.4 mm and 59% do not", item: park, forecast: hourAt("15:00", { rainMm: 0.4, rainChancePct: 59 }), at: "15:00", lower: false },
    { name: "0.4 mm with 60% still lowers", item: park, forecast: hourAt("15:00", { rainMm: 0.4, rainChancePct: 60 }), at: "15:00", lower: true },
    { name: "60% counts as rain", item: park, forecast: hourAt("15:00", { rainChancePct: 60 }), at: "15:59", lower: true },
    { name: "no forecast: unchanged", item: park, forecast: null, at: "15:20", lower: false },
    { name: "a forecast for another hour: unchanged", item: park, forecast: hourAt("14:00", { rainChancePct: 100 }), at: "15:20", lower: false },
    { name: "a forecast with no numbers: unchanged", item: park, forecast: hourAt("15:00"), at: "15:20", lower: false },
  ];
  for (const r of rows) {
    it(r.name, () => {
      const f = contextFactor(r.item, r.forecast, DAYLIGHT, nairobi(r.at), ON, NOW);
      if (r.lower) {
        expect(f).toBe(CONTEXT_DEFAULTS.rainFactor);
        expect(f).toBeLessThan(1);
      } else expect(f).toBe(1);
    });
  }

  it("the switch is off by default: rain changes nothing", () => {
    expect(CONTEXT_DEFAULTS.enabled).toBe(false);
    expect(CONTEXT_DEFAULTS.rainMm).toBe(0.5);
    expect(contextFactor(park, hourAt("15:00", { rainChancePct: 100 }), DAYLIGHT, nairobi("15:00"), undefined, NOW)).toBe(1);
    expect(contextFactor({ ...park, daytimeOnly: true }, null, DAYLIGHT, nairobi("21:00"))).toBe(1);
  });

  describe("after sunset", () => {
    const viewpoint = { setting: "outdoor" as const, daytimeOnly: true };
    it("a daytime-only outdoor item is lowered after sunset", () => {
      expect(contextFactor(viewpoint, null, DAYLIGHT, nairobi("19:00"), ON)).toBe(CONTEXT_DEFAULTS.afterDarkFactor);
    });
    it("...and before sunrise", () => {
      expect(contextFactor(viewpoint, null, DAYLIGHT, nairobi("04:30"), ON)).toBe(CONTEXT_DEFAULTS.afterDarkFactor);
    });
    it("...but not in daylight", () => {
      expect(contextFactor(viewpoint, null, DAYLIGHT, nairobi("11:00"), ON)).toBe(1);
      expect(contextFactor(viewpoint, null, DAYLIGHT, nairobi("17:30"), ON)).toBe(1);
    });
    it("an outdoor item that is not daytime-only is not lowered after sunset", () => {
      expect(contextFactor({ setting: "outdoor", daytimeOnly: false }, null, DAYLIGHT, nairobi("21:00"), ON)).toBe(1);
      expect(contextFactor({ setting: "outdoor" }, null, DAYLIGHT, nairobi("21:00"), ON)).toBe(1);
    });
    it("a park or viewpoint category counts as daytime-only when the item does not say", () => {
      expect(contextFactor({ setting: "outdoor", category: "Park" }, null, DAYLIGHT, nairobi("21:00"), ON)).toBe(0.5);
      expect(contextFactor({ setting: "outdoor", category: "drinks" }, null, DAYLIGHT, nairobi("21:00"), ON)).toBe(1);
    });
    it("an indoor item is unchanged after sunset", () => {
      expect(contextFactor({ setting: "indoor", daytimeOnly: true }, null, DAYLIGHT, nairobi("21:00"), ON)).toBe(1);
    });
    it("no daylight known: unchanged", () => {
      expect(contextFactor(viewpoint, null, null, nairobi("21:00"), ON)).toBe(1);
    });
    it("polar night lowers it all day; polar day never", () => {
      const night: Daylight = { date: "2026-12-05", kind: "always_night", sunrise: null, sunset: null };
      const day: Daylight = { ...night, kind: "always_day" };
      expect(contextFactor(viewpoint, null, night, nairobi("12:00"), ON)).toBe(0.5);
      expect(contextFactor(viewpoint, null, day, nairobi("23:00"), ON)).toBe(1);
    });
  });

  it("rain and dark together multiply, and never go under the floor", () => {
    const item = { setting: "outdoor" as const, daytimeOnly: true };
    const both = contextFactor(item, hourAt("21:00", { rainChancePct: 90 }), DAYLIGHT, nairobi("21:10"), ON, NOW);
    expect(both).toBeCloseTo(0.35);
    const harsh = contextFactor(item, hourAt("21:00", { rainChancePct: 90 }), DAYLIGHT, nairobi("21:10"), { ...ON, rainFactor: 0.2, afterDarkFactor: 0.2 }, NOW);
    expect(harsh).toBe(ON.minFactor);
    expect(harsh).toBeGreaterThan(0);
  });

  it("an invalid time changes nothing", () => {
    expect(contextFactor(park, hourAt("15:00", { rainChancePct: 90 }), DAYLIGHT, new Date(NaN), ON, NOW)).toBe(1);
  });
});

describe("forecast age", () => {
  const park = { setting: "outdoor" as const };
  const at = nairobi("15:20");
  const aged = (hours: number): HourForecast => ({ hour: nairobi("15:00"), rainChancePct: 80, fetchedAt: new Date(NOW.getTime() - hours * HOUR_MS) });

  it("the default maximum age is 6 hours", () => {
    expect(CONTEXT_DEFAULTS.maxAgeHours).toBe(6);
    expect(parseContextSettings({}).maxAgeHours).toBe(6);
    expect(parseContextSettings({ max_age_hours: 2 }).maxAgeHours).toBe(2);
    for (const bad of [0, -1, "6", null, Number.NaN]) expect(parseContextSettings({ max_age_hours: bad }).maxAgeHours).toBe(6);
  });
  it("a forecast 7 hours old changes nothing", () => {
    expect(contextFactor(park, aged(7), DAYLIGHT, at, ON, NOW)).toBe(1);
  });
  it("a forecast under 6 hours old still lowers", () => {
    expect(contextFactor(park, aged(5.9), DAYLIGHT, at, ON, NOW)).toBe(ON.rainFactor);
    expect(contextFactor(park, aged(6), DAYLIGHT, at, ON, NOW)).toBe(ON.rainFactor);
  });
  it("an unreadable or missing fetchedAt, or no clock, counts as no forecast", () => {
    expect(contextFactor(park, { ...aged(1), fetchedAt: new Date(NaN) }, DAYLIGHT, at, ON, NOW)).toBe(1);
    expect(contextFactor(park, { ...aged(1), fetchedAt: undefined as unknown as Date }, DAYLIGHT, at, ON, NOW)).toBe(1);
    expect(contextFactor(park, aged(1), DAYLIGHT, at, ON)).toBe(1);
    expect(contextFactor(park, aged(1), DAYLIGHT, at, ON, new Date(NaN))).toBe(1);
  });
  it("a forecast stamped in the future is not trusted older, and is used", () => {
    expect(contextFactor(park, aged(-0.5), DAYLIGHT, at, ON, NOW)).toBe(ON.rainFactor);
  });
  it("a looser maximum age keeps an older forecast", () => {
    expect(contextFactor(park, aged(7), DAYLIGHT, at, { ...ON, maxAgeHours: 8 }, NOW)).toBe(ON.rainFactor);
  });
  it("the after-dark rule does not depend on the forecast's age", () => {
    const view = { setting: "outdoor" as const, daytimeOnly: true };
    expect(contextFactor(view, aged(30), DAYLIGHT, nairobi("21:00"), ON, NOW)).toBe(ON.afterDarkFactor);
    expect(contextFactor(view, null, DAYLIGHT, nairobi("21:00"), ON, undefined)).toBe(ON.afterDarkFactor);
  });
  it("applyContext: a stale forecast changes no score; a 304 that moves fetchedAt keeps it fresh", () => {
    const rows = [{ setting: "outdoor" as const, score: 0.8 }];
    const base = { daylightOn: (d: string) => sunTimes(d, NAIROBI, ZONE), timeZone: ZONE, atOf: () => at, settings: ON, now: NOW };
    expect(applyContext(rows, { ...base, forecasts: [aged(7)] })[0]!.score).toBe(0.8);
    // The job's 304 moves fetched_at to "now": the same hours are fresh again.
    const touched = { ...aged(7), fetchedAt: NOW };
    expect(applyContext(rows, { ...base, forecasts: [touched] })[0]!.score).toBeCloseTo(0.8 * 0.7);
    expect(applyContext(rows, { ...base, forecasts: [aged(2)] })[0]!.score).toBeCloseTo(0.8 * 0.7);
  });
});

describe("applyContext", () => {
  interface Row extends ContextCandidate {
    id: string;
    at: Date;
  }
  const rows: Row[] = [
    { id: "park", setting: "outdoor", score: 0.8, at: nairobi("15:30") },
    { id: "cafe", setting: "indoor", score: 0.7, at: nairobi("15:30") },
    { id: "rooftop", setting: "outdoor", score: 0.6, at: nairobi("21:00") },
    { id: "view", setting: "outdoor", daytimeOnly: true, score: 0.5, at: nairobi("21:00") },
    { id: "odd", setting: "outdoor", score: -0.4, at: nairobi("15:30") },
  ];
  const forecasts = [hourAt("15:00", { rainMm: 2.4 }), hourAt("21:00", { rainChancePct: 10 })];
  const input = (settings: ContextSettings) => ({
    forecasts,
    daylightOn: (d: string) => sunTimes(d, NAIROBI, ZONE),
    timeZone: ZONE,
    atOf: (c: Row) => c.at,
    settings,
    now: NOW,
  });

  it("lowers by the factor and keeps every row, in the same order", () => {
    const out = applyContext(rows, input(ON));
    expect(out.map((r) => r.id)).toEqual(rows.map((r) => r.id));
    expect(out).toHaveLength(rows.length);
    const score = (id: string) => out.find((r) => r.id === id)!.score;
    expect(score("park")).toBeCloseTo(0.8 * 0.7);
    expect(score("cafe")).toBe(0.7);
    expect(score("rooftop")).toBe(0.6);
    expect(score("view")).toBeCloseTo(0.5 * 0.5);
    // A negative score goes further down, not up.
    expect(score("odd")).toBeLessThan(-0.4);
  });

  it("with the switch off, every score is unchanged", () => {
    const out = applyContext(rows, input(CONTEXT_DEFAULTS));
    expect(out.map((r) => r.score)).toEqual(rows.map((r) => r.score));
  });

  it("with no forecast at all, rain changes nothing; the dark rule still can", () => {
    const out = applyContext(rows, { ...input(ON), forecasts: null });
    expect(out.find((r) => r.id === "park")!.score).toBe(0.8);
    expect(out.find((r) => r.id === "view")!.score).toBeCloseTo(0.25);
  });

  it("does not change the rows it was given", () => {
    const before = JSON.stringify(rows);
    applyContext(rows, input(ON));
    expect(JSON.stringify(rows)).toBe(before);
  });

  it("a row with no usable time is left alone, not dropped", () => {
    const out = applyContext([{ id: "x", setting: "outdoor" as const, score: 1, at: new Date(NaN) }], input(ON));
    expect(out).toHaveLength(1);
    expect(out[0]!.score).toBe(1);
  });

  it("the worst case never reaches zero", () => {
    const worst = applyContext([{ id: "w", setting: "outdoor" as const, daytimeOnly: true, score: 1, at: nairobi("21:10") }], {
      ...input({ ...ON, rainFactor: 0.01, afterDarkFactor: 0.01 }),
      forecasts: [hourAt("21:00", { rainChancePct: 100 })],
    });
    expect(worst[0]!.score).toBe(ON.minFactor);
  });
});

describe("settings and helpers", () => {
  it("parseContextSettings is off unless exactly true, and falls back on bad numbers", () => {
    expect(parseContextSettings(undefined)).toEqual(CONTEXT_DEFAULTS);
    expect(parseContextSettings({ enabled: "true" }).enabled).toBe(false);
    expect(parseContextSettings({ enabled: 1 }).enabled).toBe(false);
    const s = parseContextSettings({ enabled: true, rain_chance_pct: 70, rain_mm: -3, rain_factor: 2, after_dark_factor: 0.4 });
    expect(s).toMatchObject({ enabled: true, rainChancePct: 70, rainMm: 0.5, rainFactor: 0.7, afterDarkFactor: 0.4 });
  });

  it("scaleScore", () => {
    expect(scaleScore(1, 0.5)).toBe(0.5);
    expect(scaleScore(-1, 0.5)).toBe(-2);
    expect(scaleScore(Number.NaN, 0.5)).toBeNaN();
    expect(scaleScore(3, 1)).toBe(3);
  });

  it("forecastForHour finds the hour that holds the time", () => {
    const list = [hourAt("14:00"), hourAt("15:00", { symbol: "rain" })];
    expect(forecastForHour(list, nairobi("15:59"))?.symbol).toBe("rain");
    expect(forecastForHour(list, nairobi("16:00"))).toBeNull();
    expect(forecastForHour(null, nairobi("15:00"))).toBeNull();
  });

  it("cityDateOf uses the city's own day", () => {
    expect(cityDateOf(new Date("2026-12-05T22:30:00Z"), ZONE)).toBe("2026-12-06");
    expect(cityDateOf(new Date("2026-12-05T20:30:00Z"), ZONE)).toBe("2026-12-05");
  });
});

describe("sunTimes", () => {
  /**
   * COMPUTED, NOT SOURCED. Reference values for Nairobi (-1.29, 36.82) on 2026-12-05, worked out
   * with a different method from the code's (the NOAA Julian-day equations, zenith 90.833), by
   * hand-run script. They are not read from an almanac or a website. The code must agree within
   * 5 minutes: sunrise 03:17:25 UTC (06:17 in Nairobi), sunset 15:29:08 UTC (18:29 in Nairobi).
   */
  const REF_SUNRISE = Date.parse("2026-12-05T03:17:25Z");
  const REF_SUNSET = Date.parse("2026-12-05T15:29:08Z");
  const FIVE_MIN = 5 * 60_000;

  it("Nairobi, 5 Dec 2026: within 5 minutes of the computed reference", () => {
    const d = sunTimes("2026-12-05", NAIROBI, ZONE);
    expect(d.kind).toBe("normal");
    expect(Math.abs(d.sunrise!.getTime() - REF_SUNRISE)).toBeLessThanOrEqual(FIVE_MIN);
    expect(Math.abs(d.sunset!.getTime() - REF_SUNSET)).toBeLessThanOrEqual(FIVE_MIN);
  });

  it("is on the city date, in order, and about 12 hours of day near the equator", () => {
    const d = sunTimes("2026-12-05", NAIROBI, ZONE);
    expect(cityDateOf(d.sunrise!, ZONE)).toBe("2026-12-05");
    expect(cityDateOf(d.sunset!, ZONE)).toBe("2026-12-05");
    const hours = (d.sunset!.getTime() - d.sunrise!.getTime()) / 3_600_000;
    expect(hours).toBeGreaterThan(11.9);
    expect(hours).toBeLessThan(12.4);
  });

  it("a city east of the date line side stays on its own date", () => {
    // Auckland in summer: sunrise is on the city date though the UT day is the day before.
    const d = sunTimes("2026-12-05", { lat: -36.85, lng: 174.76 }, "Pacific/Auckland");
    expect(cityDateOf(d.sunrise!, "Pacific/Auckland")).toBe("2026-12-05");
    expect(cityDateOf(d.sunset!, "Pacific/Auckland")).toBe("2026-12-05");
    expect(d.sunset!.getTime()).toBeGreaterThan(d.sunrise!.getTime());
  });

  it("polar night and polar day are named, not guessed", () => {
    expect(sunTimes("2026-12-21", { lat: 78.2, lng: 15.6 }, "Arctic/Longyearbyen").kind).toBe("always_night");
    expect(sunTimes("2026-06-21", { lat: 78.2, lng: 15.6 }, "Arctic/Longyearbyen").kind).toBe("always_day");
  });

  it("refuses a bad date or point", () => {
    expect(() => sunTimes("2026-13-01", NAIROBI, ZONE)).toThrow(RangeError);
    expect(() => sunTimes("5 Dec 2026", NAIROBI, ZONE)).toThrow(RangeError);
    expect(() => sunTimes("2026-12-05", { lat: 95, lng: 0 }, ZONE)).toThrow(RangeError);
  });
});
