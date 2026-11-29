import { assertLatLng, haversineKm } from "./distance.js";
import { isFridayEvening, timeBand, type TimeBand } from "./time.js";
import type { LatLng } from "./types.js";

/**
 * Travel-time estimate from straight-line distance, with road and time-of-day factors.
 * No routing, no live traffic, no paid API. See README "Limits".
 */

export type TravelMode = "car" | "walk";

export interface EstimateOptions {
  /** "car" covers own car, taxi and ride-hail (default). "walk" ignores traffic. */
  mode?: TravelMode;
  /** Override any factor, for tests and tuning. */
  factors?: Partial<EstimatorFactors>;
}

export interface TripEstimate {
  /** Best single guess, whole minutes, at least 1. */
  minutes: number;
  /** Plausible range. Wider in rush hours. */
  low: number;
  high: number;
  straightKm: number;
  roadKm: number;
  band: TimeBand;
  mode: TravelMode;
  /** "estimate": this model. A routing engine reports "routed". */
  source: "estimate";
}

export interface EstimatorFactors {
  /** Average moving speed in km/h for a trip of `referenceRoadKm`, for each time band. */
  speedKmh: Record<TimeBand, number>;
  /**
   * Longer trips are faster per km: short ones are mostly junctions, long ones reach
   * bypasses and highways. Speed scales with (roadKm / referenceRoadKm) ^ exponent.
   */
  referenceRoadKm: number;
  rushDistanceExponent: number;
  offPeakDistanceExponent: number;
  /** Bounds on that distance scaling, so very short or very long trips stay sane. */
  distanceScaleMin: number;
  distanceScaleMax: number;
  /** Friday 16:00–21:00 speed multiplier on top of evening rush. */
  fridayEveningFactor: number;
  /** Road distance ÷ straight-line distance, for very short and for long trips. */
  detourShort: number;
  detourLong: number;
  /** Straight-line km where the detour factor reaches `detourLong`. */
  detourLongFromKm: number;
  /** Speed multiplier in rush bands when either end is in the city core (CBD, Upper Hill). */
  coreRushFactor: number;
  /** Minutes added at each end: getting in, waiting for the ride, parking. */
  overheadMinutes: number;
  /** Extra minutes when either end is in a nightlife hot spot on a weekend night (Westlands). */
  hotspotWeekendNightMinutes: number;
  walkKmh: number;
  walkDetour: number;
}

export const DEFAULT_FACTORS: EstimatorFactors = {
  speedKmh: {
    night: 37,
    early: 30,
    morning_rush: 16,
    day: 23,
    evening_rush: 13,
    evening: 24,
    weekend_day: 21,
    weekend_evening: 22,
    weekend_night: 30,
  },
  referenceRoadKm: 5,
  rushDistanceExponent: 0.3,
  offPeakDistanceExponent: 0.3,
  distanceScaleMin: 0.55,
  distanceScaleMax: 1.8,
  fridayEveningFactor: 0.85,
  detourShort: 1.5,
  detourLong: 1.25,
  detourLongFromKm: 6,
  coreRushFactor: 0.7,
  overheadMinutes: 1,
  hotspotWeekendNightMinutes: 2.5,
  walkKmh: 4.8,
  walkDetour: 1.3,
};

/** Rough centres and radii in km. Kept here so the estimator does not depend on area shapes. */
const CORE: { centre: LatLng; radiusKm: number }[] = [
  { centre: { lat: -1.2864, lng: 36.8172 }, radiusKm: 1.6 }, // CBD
  { centre: { lat: -1.2985, lng: 36.8135 }, radiusKm: 0.9 }, // Upper Hill
];
const HOTSPOTS: { centre: LatLng; radiusKm: number }[] = [
  { centre: { lat: -1.2635, lng: 36.8045 }, radiusKm: 1.3 }, // Westlands
];
const near = (p: LatLng, zones: typeof CORE) => zones.some((z) => haversineKm(p, z.centre) <= z.radiusKm);

const RUSH: ReadonlySet<TimeBand> = new Set(["morning_rush", "evening_rush"]);

const merge = (f?: Partial<EstimatorFactors>): EstimatorFactors =>
  f ? { ...DEFAULT_FACTORS, ...f, speedKmh: { ...DEFAULT_FACTORS.speedKmh, ...f.speedKmh } } : DEFAULT_FACTORS;

function detourFactor(straightKm: number, f: EstimatorFactors): number {
  const t = Math.min(1, straightKm / f.detourLongFromKm);
  return f.detourShort + (f.detourLong - f.detourShort) * t;
}

/** Full estimate with range and the factors used. */
export function estimateTrip(from: LatLng, to: LatLng, at: Date, options: EstimateOptions = {}): TripEstimate {
  assertLatLng(from, "from");
  assertLatLng(to, "to");
  const f = merge(options.factors);
  const mode = options.mode ?? "car";
  const band = timeBand(at);
  const straightKm = haversineKm(from, to);

  if (mode === "walk") {
    const roadKm = straightKm * f.walkDetour;
    const minutes = Math.max(1, Math.round((roadKm / f.walkKmh) * 60));
    return { minutes, low: Math.max(1, Math.round(minutes * 0.85)), high: Math.round(minutes * 1.2) + 1, straightKm, roadKm, band, mode, source: "estimate" };
  }

  const roadKm = straightKm * detourFactor(straightKm, f);
  let speed = f.speedKmh[band];
  if (band === "evening_rush" && isFridayEvening(at)) speed *= f.fridayEveningFactor;
  if (RUSH.has(band) && (near(from, CORE) || near(to, CORE))) speed *= f.coreRushFactor;
  const exponent = RUSH.has(band) ? f.rushDistanceExponent : f.offPeakDistanceExponent;
  const scale = Math.pow(Math.max(roadKm, 0.1) / f.referenceRoadKm, exponent);
  speed *= Math.min(f.distanceScaleMax, Math.max(f.distanceScaleMin, scale));

  let raw = (roadKm / speed) * 60 + (straightKm < 0.05 ? 0 : f.overheadMinutes);
  if (band === "weekend_night" && (near(from, HOTSPOTS) || near(to, HOTSPOTS))) raw += f.hotspotWeekendNightMinutes;

  const minutes = Math.max(1, Math.round(raw));
  const rush = RUSH.has(band);
  const low = Math.max(1, Math.round(raw * (rush ? 0.7 : 0.75)));
  const high = Math.max(minutes + 1, Math.round(raw * (rush ? 1.6 : 1.35)));
  return { minutes, low, high, straightKm, roadKm, band, mode, source: "estimate" };
}

/**
 * Minutes to get from `from` to `to`, leaving at `at`. Whole minutes, at least 1.
 * This is the call the Huddle engine's `travelMinutes` should be filled from.
 */
export function estimateMinutes(from: LatLng, to: LatLng, at: Date, options?: EstimateOptions): number {
  return estimateTrip(from, to, at, options).minutes;
}
