/**
 * Weather and daylight in Explore's ranking (pex33).
 *
 * Rain in an item's hour lowers an outdoor item. After sunset, daytime-only outdoor items (parks,
 * viewpoints) are lowered. Indoor items are never touched. The change is a factor on the score,
 * never a removal: a weather effect never drops a card.
 *
 * - `contextFactor`: pure. One item, the forecast for its hour, the day's daylight and the time in
 *   question in; one number out (1 means no change).
 * - `applyContext`: pure. Multiplies the scores of Explore candidates, before `applyExploreRules`.
 * - `sunTimes`: sunrise and sunset worked out in code from the city's point and the date (the
 *   standard solar formula from the Almanac for Computers). No library, no network.
 *
 * The switch is off unless it is exactly `true` (same pattern as `ranking.affinity`). With it off,
 * or with no forecast for the hour, every score is unchanged. Pure: no database, no network and no
 * clock. The time is always passed in.
 */

export type PlaceSetting = "indoor" | "outdoor";

/** What the weather job stores for one city and one hour. */
export interface HourForecast {
  /** The start of the hour, an instant (`2026-12-05T12:00:00.000Z`). */
  hour: Date;
  /**
   * When the job last got or confirmed this forecast (`fetched_at`; a 304 moves it). A forecast
   * older than `maxAgeHours`, or with no readable `fetchedAt`, counts as no forecast.
   */
  fetchedAt: Date;
  /** Chance of rain in the hour, 0 to 100, when the source gives one. */
  rainChancePct?: number | null;
  /** Rain in the hour, in millimetres, when the source gives it. */
  rainMm?: number | null;
  temperatureC?: number | null;
  windMs?: number | null;
  /** The source's symbol code, `lightrain`. */
  symbol?: string | null;
}

export interface Daylight {
  /** The city date these times belong to, `2026-12-05`. */
  date: string;
  /**
   * `normal`: the sun rises and sets. `always_day` and `always_night`: polar day and polar night
   * (no sunrise or sunset that date).
   */
  kind: "normal" | "always_day" | "always_night";
  sunrise: Date | null;
  sunset: Date | null;
}

export interface ContextSettings {
  /** The switch. Off unless exactly true. */
  enabled: boolean;
  /** This much chance of rain or more counts as rain (60). */
  rainChancePct: number;
  /**
   * This much rain in the hour or more counts as rain (0.5 mm). The global forecast (Nairobi)
   * gives no rain chance, only this amount, so it is the rule that works there; the chance
   * rule above is a bonus where the source gives one.
   */
  rainMm: number;
  /** The factor for an outdoor item in rain (0.7). */
  rainFactor: number;
  /** The factor for a daytime-only outdoor item after sunset (0.5). */
  afterDarkFactor: number;
  /** A factor never goes below this (0.3), so a weather effect never removes a card. */
  minFactor: number;
  /** A forecast fetched longer ago than this many hours counts as no forecast (6). */
  maxAgeHours: number;
  /** Categories and subcategories that are daytime-only when the item does not say so itself. */
  daytimeOnlyKinds: readonly string[];
}

export const CONTEXT_DEFAULTS: ContextSettings = Object.freeze({
  enabled: false,
  rainChancePct: 60,
  rainMm: 0.5,
  rainFactor: 0.7,
  afterDarkFactor: 0.5,
  minFactor: 0.3,
  maxAgeHours: 6,
  daytimeOnlyKinds: Object.freeze(["park", "garden", "viewpoint", "nature_reserve"]),
}) as ContextSettings;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function numberOr(value: unknown, fallback: number, ok: (n: number) => boolean): number {
  return typeof value === "number" && Number.isFinite(value) && ok(value) ? value : fallback;
}

/** The stored setting as the ranking reads it. Anything missing or wrong takes the default. */
export function parseContextSettings(value: unknown): ContextSettings {
  const v = record(value);
  const d = CONTEXT_DEFAULTS;
  const kinds = Array.isArray(v.daytime_only_kinds)
    ? v.daytime_only_kinds.filter((k): k is string => typeof k === "string" && k !== "")
    : null;
  return {
    enabled: v.enabled === true,
    rainChancePct: numberOr(v.rain_chance_pct, d.rainChancePct, (n) => n >= 0 && n <= 100),
    rainMm: numberOr(v.rain_mm, d.rainMm, (n) => n >= 0),
    rainFactor: numberOr(v.rain_factor, d.rainFactor, (n) => n > 0 && n <= 1),
    afterDarkFactor: numberOr(v.after_dark_factor, d.afterDarkFactor, (n) => n > 0 && n <= 1),
    minFactor: numberOr(v.min_factor, d.minFactor, (n) => n > 0 && n <= 1),
    maxAgeHours: numberOr(v.max_age_hours, d.maxAgeHours, (n) => n > 0),
    daytimeOnlyKinds: kinds ?? d.daytimeOnlyKinds,
  };
}

/** What the factor reads about one item. `ExploreCandidate` fits once it carries `setting`. */
export interface ContextItem {
  /** Indoor, outdoor, or not known. Only `outdoor` is ever lowered. */
  setting?: PlaceSetting | null;
  /** True for parks, viewpoints and the like: nothing to do there in the dark. */
  daytimeOnly?: boolean | null;
  category?: string | null;
  subcategory?: string | null;
}

const HOUR_MS = 3_600_000;

function ms(value: Date | undefined | null): number {
  return value instanceof Date ? value.getTime() : NaN;
}

/** Does the forecast say rain, by the thresholds? A forecast with neither number says no. */
export function isRain(forecast: HourForecast | null | undefined, settings: ContextSettings = CONTEXT_DEFAULTS): boolean {
  if (!forecast) return false;
  const chance = forecast.rainChancePct;
  const mm = forecast.rainMm;
  if (typeof chance === "number" && Number.isFinite(chance) && chance >= settings.rainChancePct) return true;
  if (typeof mm === "number" && Number.isFinite(mm) && mm >= settings.rainMm) return true;
  return false;
}

/**
 * Is the forecast fresh at `now`? Fetched no longer than `maxAgeHours` ago. No clock, or a
 * `fetchedAt` that cannot be read, says no. A time slightly ahead of `now` is fresh.
 */
export function isFresh(forecast: HourForecast | null | undefined, now: Date | null | undefined, settings: ContextSettings = CONTEXT_DEFAULTS): boolean {
  if (!forecast || !(now instanceof Date)) return false;
  const fetched = ms(forecast.fetchedAt);
  const t = now.getTime();
  if (Number.isNaN(fetched) || Number.isNaN(t)) return false;
  return t - fetched <= settings.maxAgeHours * HOUR_MS;
}

/** The forecast of the hour that holds `at`, or null. */
export function forecastForHour(forecasts: readonly HourForecast[] | null | undefined, at: Date): HourForecast | null {
  const t = at.getTime();
  if (Number.isNaN(t) || !forecasts) return null;
  for (const f of forecasts) {
    const start = ms(f.hour);
    if (!Number.isNaN(start) && t >= start && t < start + HOUR_MS) return f;
  }
  return null;
}

/** Is it dark at `at`, by the daylight of the item's city date? Unknown daylight says no. */
export function isAfterDark(daylight: Daylight | null | undefined, at: Date): boolean {
  if (!daylight) return false;
  const t = at.getTime();
  if (Number.isNaN(t)) return false;
  if (daylight.kind === "always_day") return false;
  if (daylight.kind === "always_night") return true;
  const rise = ms(daylight.sunrise);
  const set = ms(daylight.sunset);
  if (Number.isNaN(rise) || Number.isNaN(set)) return false;
  return t >= set || t < rise;
}

function isDaytimeOnly(item: ContextItem, settings: ContextSettings): boolean {
  if (item.daytimeOnly === true) return true;
  if (item.daytimeOnly === false) return false;
  const kinds = new Set(settings.daytimeOnlyKinds.map((k) => k.toLowerCase()));
  return [item.category, item.subcategory].some((k) => typeof k === "string" && kinds.has(k.toLowerCase()));
}

/**
 * The factor for one item at one time: 1 for no change, never under `minFactor`, never over 1.
 *
 * - The switch is off, or the item is not `outdoor`: 1.
 * - Rain in the item's hour (a forecast for that hour, by the thresholds): `rainFactor`.
 * - After sunset or before sunrise, for a daytime-only item: `afterDarkFactor`.
 * - Both: the two multiplied, then no lower than `minFactor`.
 * - No forecast (null, a forecast of another hour, or one older than `maxAgeHours` at `now`): the
 *   rain rule does nothing. No daylight: the dark rule does nothing. The dark rule never reads the
 *   forecast, so its age does not matter.
 */
export function contextFactor(
  item: ContextItem,
  forecast: HourForecast | null | undefined,
  daylight: Daylight | null | undefined,
  at: Date,
  settings: ContextSettings = CONTEXT_DEFAULTS,
  now?: Date | null,
): number {
  if (settings.enabled !== true) return 1;
  if (item.setting !== "outdoor") return 1;
  const t = at.getTime();
  if (Number.isNaN(t)) return 1;
  let factor = 1;
  // A forecast for another hour says nothing about this one.
  const start = forecast ? ms(forecast.hour) : NaN;
  const sameHour = !Number.isNaN(start) && t >= start && t < start + HOUR_MS;
  // A forecast older than `maxAgeHours` (or with no readable age) is no forecast: neutral.
  if (sameHour && isFresh(forecast, now, settings) && isRain(forecast, settings)) factor *= settings.rainFactor;
  if (isDaytimeOnly(item, settings) && isAfterDark(daylight, at)) factor *= settings.afterDarkFactor;
  return Math.min(1, Math.max(settings.minFactor, factor));
}

/** What `applyContext` reads. `ExploreCandidate` fits it once it carries `setting` and `daytimeOnly`. */
export interface ContextCandidate extends ContextItem {
  score: number;
}

export interface ApplyContextInput<T extends ContextCandidate = ContextCandidate> {
  /** The forecasts the job stored for the city. */
  forecasts: readonly HourForecast[] | null | undefined;
  /** The daylight of a city date. Return null when it is not known. */
  daylightOn: (cityDate: string) => Daylight | null;
  /** The city's time zone, to name an item's city date. */
  timeZone: string;
  /** The time each item is about: an event's start, or the window's start for a place. */
  atOf: (candidate: T) => Date;
  settings?: ContextSettings;
  /** The time now, to judge how old each forecast is. */
  now: Date;
}

/**
 * A score moved by a factor. A negative score is pushed further down, not up, so a factor under 1
 * always means "less liked". Not a number: unchanged.
 */
export function scaleScore(score: number, factor: number): number {
  if (typeof score !== "number" || Number.isNaN(score) || factor === 1) return score;
  return score >= 0 ? score * factor : score / factor;
}

const dayFormatters = new Map<string, Intl.DateTimeFormat>();

/** The city date (`2026-12-05`) an instant falls on, in the city's own time zone. */
export function cityDateOf(at: Date, timeZone: string): string {
  let f = dayFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone, calendar: "gregory", numberingSystem: "latn", year: "numeric", month: "2-digit", day: "2-digit" });
    dayFormatters.set(timeZone, f);
  }
  const v: Record<string, string> = {};
  for (const p of f.formatToParts(at)) v[p.type] = p.value;
  return `${v.year}-${v.month}-${v.day}`;
}

/**
 * Candidates with their scores moved by `contextFactor`. Same rows, same count, same order: only
 * `score` changes, and only for an outdoor item with rain or darkness against it. With the switch
 * off, the very same array contents come back.
 */
export function applyContext<T extends ContextCandidate>(candidates: readonly T[], input: ApplyContextInput<T>): T[] {
  const settings = input.settings ?? CONTEXT_DEFAULTS;
  if (settings.enabled !== true) return [...candidates];
  return candidates.map((c) => {
    const at = input.atOf(c);
    if (!(at instanceof Date) || Number.isNaN(at.getTime())) return c;
    const forecast = forecastForHour(input.forecasts, at);
    const daylight = input.daylightOn(cityDateOf(at, input.timeZone));
    const factor = contextFactor(c, forecast, daylight, at, settings, input.now);
    return factor === 1 ? c : { ...c, score: scaleScore(c.score, factor) };
  });
}

// ---------------------------------------------------------------------------------------------
// Sunrise and sunset
// ---------------------------------------------------------------------------------------------

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
/** The sun's centre 90.833 degrees from straight up: its edge on the horizon, with refraction. */
const ZENITH = 90.833;

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/** Hours after UT midnight of the given calendar day, or "never" for polar day and night. */
function solarEventUt(year: number, month: number, day: number, lat: number, lon: number, rising: boolean): number | "never_rises" | "never_sets" {
  const n1 = Math.floor((275 * month) / 9);
  const n2 = Math.floor((month + 9) / 12);
  const n3 = 1 + Math.floor((year - 4 * Math.floor(year / 4) + 2) / 3);
  const dayOfYear = n1 - n2 * n3 + day - 30;
  const lngHour = lon / 15;
  const t = dayOfYear + ((rising ? 6 : 18) - lngHour) / 24;
  const m = 0.9856 * t - 3.289;
  const l = mod(m + 1.916 * Math.sin(m * RAD) + 0.02 * Math.sin(2 * m * RAD) + 282.634, 360);
  let ra = mod(DEG * Math.atan(0.91764 * Math.tan(l * RAD)), 360);
  ra += Math.floor(l / 90) * 90 - Math.floor(ra / 90) * 90;
  ra /= 15;
  const sinDec = 0.39782 * Math.sin(l * RAD);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosH = (Math.cos(ZENITH * RAD) - sinDec * Math.sin(lat * RAD)) / (cosDec * Math.cos(lat * RAD));
  if (cosH > 1) return "never_rises";
  if (cosH < -1) return "never_sets";
  const h = (rising ? 360 - DEG * Math.acos(cosH) : DEG * Math.acos(cosH)) / 15;
  const localMean = h + ra - 0.06571 * t - 6.622;
  return mod(localMean - lngHour, 24);
}

/**
 * Sunrise and sunset on a city date, worked out from the city's point (`lat`, `lng`) with the
 * standard solar formula. Good to a few minutes between 60 degrees north and south; nearer the
 * poles the sun can stay up or down all day, and `kind` says so. Throws a RangeError for a date
 * that is not `YYYY-MM-DD`, a point off the earth or an unknown time zone.
 */
export function sunTimes(cityDate: string, point: { lat: number; lng: number }, timeZone: string): Daylight {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cityDate);
  if (!match) throw new RangeError("sunTimes: the date must look like 2026-12-05");
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    throw new RangeError("sunTimes: not a real date");
  }
  if (!(Math.abs(point.lat) <= 90) || !(Math.abs(point.lng) <= 180)) throw new RangeError("sunTimes: the point is off the earth");
  const rise = solarEventUt(year, month, day, point.lat, point.lng, true);
  const set = solarEventUt(year, month, day, point.lat, point.lng, false);
  if (rise === "never_rises" || set === "never_rises") return { date: cityDate, kind: "always_night", sunrise: null, sunset: null };
  if (rise === "never_sets" || set === "never_sets") return { date: cityDate, kind: "always_day", sunrise: null, sunset: null };
  // The formula gives hours after UT midnight of the same calendar day. A city far from Greenwich
  // can have its sunrise on another UT day; move the instant until it lands on the city date.
  const place = (ut: number): Date => {
    let t = Date.UTC(year, month - 1, day) + ut * HOUR_MS;
    for (let n = 0; n < 2 && cityDateOf(new Date(t), timeZone) !== cityDate; n++) {
      t += cityDateOf(new Date(t), timeZone) > cityDate ? -24 * HOUR_MS : 24 * HOUR_MS;
    }
    return new Date(Math.round(t / 1000) * 1000);
  };
  return { date: cityDate, kind: "normal", sunrise: place(rise), sunset: place(set) };
}
