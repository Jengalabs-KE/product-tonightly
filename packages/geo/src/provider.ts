/**
 * The seam where a routing engine replaces the estimator (V1).
 *
 * Callers depend on `TravelTimeProvider`, never on the estimator directly.
 * MVP: `estimatorProvider`. V1: a self-hosted OSRM (or Valhalla) behind
 * `createOsrmProvider`, wrapped in `withFallback` so a down engine never
 * blocks a Plan.
 */
import { estimateTrip, type TravelMode } from "./estimate.js";
import { assertLatLng } from "./distance.js";
import { timeBand, type TimeBand } from "./time.js";
import type { LatLng } from "./types.js";

export interface TravelResult {
  minutes: number;
  /** Plausible range, when the provider knows one. */
  low?: number;
  high?: number;
  roadKm?: number;
  /** "estimate": straight-line model. "routed": real road network, times scaled for the time band. */
  source: "estimate" | "routed";
  /** Provider name, for logs and the warehouse. */
  provider: string;
}

export interface TravelTimeProvider {
  readonly name: string;
  /** One trip. */
  travel(from: LatLng, to: LatLng, at: Date, mode?: TravelMode): Promise<TravelResult>;
  /** Every origin to every destination: result[i][j] is origins[i] → destinations[j]. */
  matrix(origins: LatLng[], destinations: LatLng[], at: Date, mode?: TravelMode): Promise<TravelResult[][]>;
}

function estimateResult(from: LatLng, to: LatLng, at: Date, mode: TravelMode): TravelResult {
  const t = estimateTrip(from, to, at, { mode });
  return { minutes: t.minutes, low: t.low, high: t.high, roadKm: t.roadKm, source: "estimate", provider: "estimate-v1" };
}

/** The MVP provider: no network, no cost, answers in microseconds. Safe to destructure. */
export const estimatorProvider: TravelTimeProvider = {
  name: "estimate-v1",
  async travel(from, to, at, mode = "car") {
    return estimateResult(from, to, at, mode);
  },
  async matrix(origins, destinations, at, mode = "car") {
    return origins.map((o) => destinations.map((d) => estimateResult(o, d, at, mode)));
  },
};

/**
 * OSRM gives free-flow times from speed limits, which are far too fast for Nairobi.
 * These multipliers scale them per time band. Starting guesses: calibrate against
 * logged trips before trusting them (see README).
 */
export const OSRM_TRAFFIC_FACTOR: Record<TimeBand, number> = {
  night: 1.1,
  early: 1.3,
  morning_rush: 2.6,
  day: 1.7,
  evening_rush: 2.9,
  evening: 1.5,
  weekend_day: 1.8,
  weekend_evening: 1.8,
  weekend_night: 1.3,
};

export interface OsrmOptions {
  /** e.g. "http://routing.internal:5000". Self-hosted; the public demo server is not for production use. */
  baseUrl: string;
  /** Injected so tests and servers choose their own HTTP client. */
  fetch: (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
  /** OSRM profile per mode. Defaults: car → "driving", walk → "foot". */
  profiles?: Partial<Record<TravelMode, string>>;
  trafficFactor?: Partial<Record<TimeBand, number>>;
  /** Minutes added per trip for getting in and parking (car only). */
  overheadMinutes?: number;
  timeoutMs?: number;
  /** OSRM's table service limit (server flag --max-table-size). */
  maxTableSize?: number;
}

interface OsrmTable {
  code: string;
  message?: string;
  durations?: (number | null)[][];
  distances?: (number | null)[][];
}

export class RoutingError extends Error {
  override name = "RoutingError";
}

export function createOsrmProvider(opts: OsrmOptions): TravelTimeProvider {
  const name = "osrm";
  const base = opts.baseUrl.replace(/\/+$/, "");
  const factors = { ...OSRM_TRAFFIC_FACTOR, ...opts.trafficFactor };
  const overhead = opts.overheadMinutes ?? 1;
  const timeoutMs = opts.timeoutMs ?? 3000;
  const maxTable = opts.maxTableSize ?? 100;
  const profileFor = (mode: TravelMode) => opts.profiles?.[mode] ?? (mode === "walk" ? "foot" : "driving");

  async function matrix(origins: LatLng[], destinations: LatLng[], at: Date, mode: TravelMode = "car"): Promise<TravelResult[][]> {
    [...origins, ...destinations].forEach((p) => assertLatLng(p));
    if (origins.length === 0 || destinations.length === 0) return origins.map(() => []);
    if (origins.length + destinations.length > maxTable) {
      throw new RoutingError(`Matrix of ${origins.length}×${destinations.length} exceeds the table size limit ${maxTable}; split it`);
    }
    const coords = [...origins, ...destinations].map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
    const sources = origins.map((_, i) => i).join(";");
    const dests = destinations.map((_, j) => origins.length + j).join(";");
    const url = `${base}/table/v1/${profileFor(mode)}/${coords}?sources=${sources}&destinations=${dests}&annotations=duration,distance`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let body: OsrmTable;
    try {
      const res = await opts.fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new RoutingError(`OSRM HTTP ${res.status}`);
      body = (await res.json()) as OsrmTable;
    } catch (e) {
      throw e instanceof RoutingError ? e : new RoutingError(`OSRM request failed: ${(e as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
    if (body.code !== "Ok" || !body.durations) throw new RoutingError(`OSRM ${body.code}: ${body.message ?? "no durations"}`);

    const factor = mode === "walk" ? 1 : factors[timeBand(at)];
    return origins.map((_, i) =>
      destinations.map((_, j) => {
        const sec = body.durations![i]?.[j];
        if (sec === null || sec === undefined || !Number.isFinite(sec)) {
          throw new RoutingError(`OSRM found no route from origin ${i} to destination ${j}`);
        }
        const metres = body.distances?.[i]?.[j];
        const raw = (sec / 60) * factor + (mode === "car" && sec > 0 ? overhead : 0);
        const result: TravelResult = { minutes: Math.max(1, Math.round(raw)), source: "routed", provider: name };
        if (typeof metres === "number") result.roadKm = metres / 1000;
        return result;
      }),
    );
  }

  return {
    name,
    matrix,
    async travel(from, to, at, mode = "car") {
      const [[r]] = (await matrix([from], [to], at, mode)) as [[TravelResult]];
      return r;
    },
  };
}

/** Try the routing engine; on any error answer from the fallback (the estimator) and report the error. */
export function withFallback(
  primary: TravelTimeProvider,
  fallback: TravelTimeProvider = estimatorProvider,
  onError: (e: unknown) => void = () => {},
): TravelTimeProvider {
  return {
    name: `${primary.name}|${fallback.name}`,
    async travel(from, to, at, mode) {
      try {
        return await primary.travel(from, to, at, mode);
      } catch (e) {
        onError(e);
        return fallback.travel(from, to, at, mode);
      }
    },
    async matrix(origins, destinations, at, mode) {
      try {
        return await primary.matrix(origins, destinations, at, mode);
      } catch (e) {
        onError(e);
        return fallback.matrix(origins, destinations, at, mode);
      }
    },
  };
}

/**
 * Travel minutes from each member's start point to each place, in the shape the
 * Huddle engine reads (`place.travelMinutes[memberId]`). Start points should already
 * be snapped to area centres (`snapToArea`) unless the member shared a precise point.
 */
export async function travelMinutesByPlace<M extends string, P extends string>(
  provider: TravelTimeProvider,
  starts: Record<M, LatLng>,
  places: Record<P, LatLng>,
  at: Date,
): Promise<Record<P, Record<M, number>>> {
  const memberIds = Object.keys(starts) as M[];
  const placeIds = Object.keys(places) as P[];
  const grid = await provider.matrix(
    memberIds.map((m) => starts[m]),
    placeIds.map((p) => places[p]),
    at,
  );
  const out = {} as Record<P, Record<M, number>>;
  placeIds.forEach((p, j) => {
    out[p] = {} as Record<M, number>;
    memberIds.forEach((m, i) => {
      out[p][m] = grid[i]![j]!.minutes;
    });
  });
  return out;
}
