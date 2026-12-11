import type { Queryable } from "./db.js";
import {
  holdJumps,
  queueEntries,
  scoreTrending,
  type PreviousRank,
  type TrendingEventFacts,
  type TrendingKind,
  type TrendingObservation,
  type TrendingReason,
  type TrendingSignal,
  type PlanCounts,
} from "./trending.js";

/**
 * The hourly Trending now job. It reads the real counts (ranking.trending_inputs), scores them
 * (trending.ts), and stores the lists and the new and rising items for the admin queue
 * (ranking.store_trending). Running the same hour twice is safe: the database pins the run to the
 * hour, takes one run at a time, and never lets an older hour overwrite a newer one.
 *
 * Call it once an hour with the service key, inside one transaction if the driver allows.
 */

interface Inputs {
  asOf: string;
  windowHours: number;
  observations: { kind: TrendingKind; id: string; cityId: string | null; signal: TrendingSignal; count: number; at: string }[];
  events: Record<string, { startsAt: string; endsAt: string | null; firstSeenAt: string | null }>;
  previous: Record<string, PreviousRank>;
  queued: string[];
  /** Different people or sources behind each item (`kind:id`), and the least an item needs to trend. */
  people?: Record<string, number>;
  minPeople?: number;
  /** The most one signal may give of a score (default 0.6 in scoreTrending). */
  maxSignalShare?: number;
  /** Each item's score 24 hours before (`kind:id`). Without it, nothing is held. */
  scoresDayBefore?: Record<string, number>;
  /** A score this many times its score 24 hours before is held for a person (default 10). */
  jumpFactor?: number;
  /**
   * Each item's raw counts per signal in the days before the window (`kind:id`), and how many days that
   * covers. With them the score is the lift (ps22); without them (older database) it is as before.
   */
  baseline?: Record<string, Partial<Record<TrendingSignal, number>>>;
  baselineDays?: number;
  /** Distinct Plans behind each item's Plan signals (`kind:id`), in the window and in the baseline. */
  plans?: Record<string, PlanCounts>;
  /** City and category of each item the inputs hold (`kind:id`). */
  categories?: Record<string, { cityId: string | null; category: string | null }>;
  /** The confidence rule in app_config (null: off). The database applies it when it stores the queue. */
  autoPublishScore: number | null;
}

export interface TrendingRunResult {
  hour: string;
  items?: number;
  queued?: number;
  published?: number;
  ended?: number;
  runs?: number;
  skipped?: string;
}

function parseJson<T>(v: unknown): T {
  return (typeof v === "string" ? JSON.parse(v) : v) as T;
}

/** Start of the hour, in UTC. */
export function hourOf(at: Date): Date {
  const d = new Date(at.getTime());
  d.setUTCMinutes(0, 0, 0);
  return d;
}

export async function runTrendingHourly(db: Queryable, at: Date = new Date()): Promise<TrendingRunResult> {
  const hour = hourOf(at);
  const { rows } = await db.query<{ inputs: unknown }>("select ranking.trending_inputs($1::timestamptz) as inputs", [hour.toISOString()]);
  const inputs = parseJson<Inputs>(rows[0]?.inputs);
  const observations: TrendingObservation[] = inputs.observations
    .filter((o) => typeof o.cityId === "string")
    .map((o) => ({ kind: o.kind, id: o.id, cityId: o.cityId as string, signal: o.signal, count: o.count, at: o.at }));
  const events = new Map<string, TrendingEventFacts>(Object.entries(inputs.events));
  const people = inputs.people ? new Map<string, number>(Object.entries(inputs.people)) : undefined;
  const baseline = inputs.baseline ? new Map(Object.entries(inputs.baseline)) : undefined;
  const categories = inputs.categories ? new Map(Object.entries(inputs.categories)) : undefined;
  const plans = inputs.plans ? new Map(Object.entries(inputs.plans)) : undefined;
  const lists = scoreTrending(
    observations,
    {
      now: hour,
      windowHours: inputs.windowHours,
      people,
      minPeople: inputs.minPeople,
      maxSignalShare: inputs.maxSignalShare,
      baseline,
      categories,
      baselineDays: inputs.baselineDays,
      plans,
    },
    events,
  );
  const queue = queueEntries(lists, new Map(Object.entries(inputs.previous)), { alreadyQueued: new Set(inputs.queued) });
  // A ten-times jump waits for a person. Without 24-hour-old scores nothing is held.
  const held = holdJumps(lists, inputs.scoresDayBefore ? new Map(Object.entries(inputs.scoresDayBefore)) : undefined, inputs.jumpFactor);
  const isHeld = (kind: string, id: string) => held.has(`${kind}:${id}`);

  // `jumpHeld` is stored only once the database has its column (row pbp33); until then the extra key is ignored.
  const listRows = lists.flatMap((l) =>
    l.items.map((it) => ({
      kind: it.kind, id: it.id, cityId: it.cityId, rank: it.rank, score: it.score, reasons: it.reasons, total: it.total, last24h: it.last24h, isNew: it.isNew,
      ...(isHeld(it.kind, it.id) ? { jumpHeld: true } : {}),
    })),
  );
  const queueRows = queue.map((q) => ({
    kind: q.kind, id: q.id, why: q.why, reasonText: q.reasonText,
    ...(isHeld(q.kind, q.id) ? { jumpHeld: true } : {}),
  }));
  const stored = await db.query<{ result: unknown }>("select ranking.store_trending($1::timestamptz, $2::jsonb, $3::jsonb) as result", [
    hour.toISOString(),
    JSON.stringify(listRows),
    JSON.stringify(queueRows),
  ]);
  const result = parseJson<TrendingRunResult>(stored.rows[0]?.result);
  return { ...result, hour: hour.toISOString() };
}

/** One item in the app's Trending feed. */
export interface TrendingFeedRow {
  kind: TrendingKind;
  id: string;
  rank: number;
  reasons: TrendingReason[];
  isNew: boolean;
  publishedAt: string;
}

/** Published items still on the city's list, best rank first. A cold start gives an empty list. */
export async function readTrendingFeed(db: Queryable, cityId: string, kind: TrendingKind, limit = 20): Promise<TrendingFeedRow[]> {
  // One-word column names, so drivers that rename snake_case columns (the API's) read them the same.
  const { rows } = await db.query<{ kind: TrendingKind; id: string; rank: number; reasons: unknown; fresh: boolean; published: string | Date }>(
    "select kind, id, rank, reasons, is_new as fresh, published_at as published from ranking.trending_feed($1::uuid, $2::text, $3::int)",
    [cityId, kind, limit],
  );
  return rows.map((r) => ({
    kind: r.kind,
    id: r.id,
    rank: r.rank,
    reasons: parseJson<TrendingReason[]>(r.reasons),
    isNew: r.fresh === true,
    publishedAt: r.published instanceof Date ? r.published.toISOString() : new Date(r.published).toISOString(),
  }));
}
