import { TAKE_RULES } from "./rules";

/**
 * The location check for a "Visited" Take (V1; docs/product/06, Verification): the phone was at the
 * venue during opening hours. Only the result is stored, never the position.
 */

/** Metres between two points (haversine). */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Opening hours as stored on places: {"0": ["09:00-17:00"], ...} with 0 = Monday, in the city's time. */
export type Hours = Record<string, string[]>;

function localParts(at: Date, timeZone: string): { weekday: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  return { weekday, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

function spans(day: unknown): [number, number][] {
  if (!Array.isArray(day)) return [];
  const out: [number, number][] = [];
  for (const s of day) {
    const m = typeof s === "string" ? /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(s) : null;
    if (!m) continue;
    out.push([Number(m[1]) * 60 + Number(m[2]), Number(m[3]) * 60 + Number(m[4])]);
  }
  return out;
}

/**
 * Open at that moment? `null` when the hours are unknown or unreadable: the caller decides (the
 * check passes on unknown hours, because most listings have none yet; see the module README).
 */
export function isOpenAt(hours: unknown, at: Date, timeZone: string): boolean | null {
  if (!hours || typeof hours !== "object" || Array.isArray(hours)) return null;
  const h = hours as Hours;
  if (!Object.values(h).some((d) => spans(d).length > 0)) return null;
  const { weekday, minutes } = localParts(at, timeZone);
  if (weekday < 0) return null;
  for (const [start, end] of spans(h[String(weekday)])) {
    if (end > start ? minutes >= start && minutes < end : minutes >= start) return true;
    if (end === start) return true; // "00:00-00:00": open all day
  }
  // Yesterday's late span that runs past midnight ("18:00-02:00").
  for (const [start, end] of spans(h[String((weekday + 6) % 7)])) {
    if (end < start && minutes < end) return true;
  }
  return false;
}

export interface LocationCheckInput {
  phone: { lat: number; lng: number };
  accuracyM: number;
  venue: { lat: number; lng: number };
  hours: unknown;
  at: Date;
  timeZone: string;
}

export type LocationCheckResult =
  | { passed: true; hoursKnown: boolean }
  | { passed: false; why: "too_far" | "inaccurate" | "closed" };

export function checkLocation(
  i: LocationCheckInput,
  radiusM: number = TAKE_RULES.locationRadiusM,
  maxAccuracyM: number = TAKE_RULES.locationMaxAccuracyM,
): LocationCheckResult {
  if (!(i.accuracyM >= 0) || i.accuracyM > maxAccuracyM) return { passed: false, why: "inaccurate" };
  if (metresBetween(i.phone, i.venue) > radiusM + i.accuracyM) return { passed: false, why: "too_far" };
  const open = isOpenAt(i.hours, i.at, i.timeZone);
  if (open === false) return { passed: false, why: "closed" };
  return { passed: true, hoursKnown: open === true };
}
