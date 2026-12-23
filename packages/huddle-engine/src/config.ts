import type { Bookability, Occasion } from "./types.js";

/**
 * Every weight and threshold from `docs/product/04-group-decision.md`.
 * Weights are settings per city and occasion, tuned by tests, never changed in code.
 */
export interface EngineConfig {
  member: { vote: number; taste: number; reach: number; budget: number };
  group: {
    meanU: number;
    minU: number;
    fairnessTravel: number;
    quality: number;
    bookability: number;
  };
  voteValues: { love: number; yes: number; fine: number; no: number };
  /** No vote: V = T x this (v1 only; see `standInVote`). */
  silentVoteFactor: number;
  /**
   * v1 gives a member with no vote a stand-in V (T x `silentVoteFactor`).
   * v2 (04, G0) sets this to false: V is left out and the other three
   * member parts are scaled up to fill its weight. Default true (v1).
   */
  standInVote?: boolean;
  /** Travel at or above this many minutes gives R = 0. */
  reachMinutes: number;
  /** Used when no travel time is known for anyone. */
  defaultTravelMinutes: number;
  /** B at the private cap. */
  budgetAtCap: number;
  /** B when price is unknown. */
  budgetUnknown: number;
  /** Margin over the lowest cap allowed by the budget filter. */
  budgetMargin: number;
  bookabilityValues: Record<Bookability, number>;
  quality: {
    cityAverage: number;
    virtualReviews: number;
    friendWeight: number;
    /** Data checked within this many days is fully fresh. */
    freshDays: number;
    /** Freshness falls linearly to `staleFactor` at this many days. */
    staleDays: number;
    staleFactor: number;
    unknownFreshness: number;
  };
  penalties: { perExtraNo: number; unconfirmedData: number; repeatWinner: number };
  /** A place with more than this share of No votes from "in" members cannot win. */
  vetoShare: number;
  tieMargin: number;
  fairness: { step: number; max: number };
  /** Pitches. */
  pitch: { poolCap: number; conciergeMax: number; organiserMax: number };
  time: {
    /** The app takes the best window if the organiser does nothing for this long. */
    autoConfirmAfterMs: number;
    /** Bands shorter than this are only offered when nothing longer exists. */
    minBandMinutes: number;
    slotStepMinutes: number;
  };
  lock: {
    /** Deadline: the earlier of window start minus this, or creation plus `afterCreateMs`. */
    beforeStartMs: number;
    afterCreateMs: number;
    extensionMs: number;
    /**
     * A plan made at short notice stays open at least this long (but never past
     * the window start), so the default deadline is never already over.
     */
    minOpenMs: number;
    /** Voting closes at least this long before the window starts, so the plan can still decide. */
    lastCloseMs: number;
    /** Quorum: at least this share of "in" members voted on enough places. */
    quorumShare: number;
    quorumPlaces: number;
    nudgeAt: number[];
  };
  replan: { runnerUpShare: number; minBookability: number; quickRevoteMinutes: number; maxOptions: number };
  /** Typical stay per occasion, used to build booking slots. */
  stayMinutes: Partial<Record<Occasion, number>> & { default: number };
}

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

export const DEFAULT_CONFIG: EngineConfig = {
  member: { vote: 0.5, taste: 0.2, reach: 0.15, budget: 0.15 },
  group: { meanU: 0.45, minU: 0.25, fairnessTravel: 0.1, quality: 0.1, bookability: 0.1 },
  voteValues: { love: 1.0, yes: 0.8, fine: 0.55, no: 0.0 },
  silentVoteFactor: 0.8,
  reachMinutes: 60,
  defaultTravelMinutes: 30,
  budgetAtCap: 0.5,
  budgetUnknown: 0.75,
  budgetMargin: 0.1,
  bookabilityValues: {
    instant: 1.0,
    whatsapp_fast: 0.85,
    call: 0.7,
    walkin_queue: 0.6,
    unknown: 0.4,
  },
  quality: {
    cityAverage: 3.8,
    virtualReviews: 10,
    friendWeight: 2,
    freshDays: 30,
    staleDays: 180,
    staleFactor: 0.8,
    unknownFreshness: 0.9,
  },
  penalties: { perExtraNo: 0.15, unconfirmedData: 0.1, repeatWinner: 0.05 },
  vetoShare: 1 / 3,
  tieMargin: 0.02,
  fairness: { step: 0.05, max: 0.2 },
  pitch: { poolCap: 12, conciergeMax: 3, organiserMax: 5 },
  time: { autoConfirmAfterMs: 2 * HOUR, minBandMinutes: 60, slotStepMinutes: 30 },
  lock: {
    beforeStartMs: 2 * HOUR,
    afterCreateMs: 3 * HOUR,
    extensionMs: 30 * MINUTE,
    minOpenMs: 30 * MINUTE,
    lastCloseMs: 5 * MINUTE,
    quorumShare: 0.5,
    quorumPlaces: 3,
    nudgeAt: [0.5, 0.85],
  },
  replan: { runnerUpShare: 0.85, minBookability: 0.7, quickRevoteMinutes: 10, maxOptions: 3 },
  stayMinutes: {
    default: 90,
    breakfast: 60,
    coffee: 45,
    lunch: 75,
    munchies: 45,
    night_out: 180,
    party: 180,
    event: 120,
  },
};

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function merge<T>(base: T, over: DeepPartial<T> | undefined): T {
  if (!over) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined) continue;
    const b = out[k];
    out[k] = isPlainObject(b) && isPlainObject(v) ? merge(b, v as DeepPartial<typeof b>) : v;
  }
  return out as T;
}

/** Build a config from the defaults plus overrides. */
export function makeConfig(...overrides: (DeepPartial<EngineConfig> | undefined)[]): EngineConfig {
  return overrides.reduce<EngineConfig>((acc, o) => merge(acc, o), DEFAULT_CONFIG);
}

/**
 * Pick the config for a city and occasion from a table of overrides.
 * Keys are tried from general to specific: "*", "city", "*:occasion", "city:occasion".
 */
export function configFor(
  table: Record<string, DeepPartial<EngineConfig>>,
  city: string | undefined,
  occasion: Occasion | undefined,
): EngineConfig {
  const keys = ["*"];
  if (city) keys.push(city);
  if (occasion) keys.push(`*:${occasion}`);
  if (city && occasion) keys.push(`${city}:${occasion}`);
  return makeConfig(...keys.map((k) => table[k]));
}
