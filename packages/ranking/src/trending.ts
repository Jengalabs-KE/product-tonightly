/**
 * "Trending now" (founder ask, 2 Dec): which events and which places (restaurants, bars, venues) are
 * gaining real attention right now, by city.
 *
 * The score is built from real counts only: saves, Takes, RSVPs, pitches and picks in Plans, link-outs,
 * buzz mentions (B46) and, for events, new sources found by discovery (B26). Each signal fades with age
 * (half-life decay) and anything older than the window is ignored. An item needs a minimum of real
 * activity before it can trend at all, so a city with no activity gets an empty list, never made-up items.
 *
 * With baseline data (the 28 days before the window), the score is the lift: how far the item is above
 * its own normal level (or its category's, when it has no history), so a big venue at its usual level
 * does not beat a small place that doubled. `splitTrendRows` then puts each item in one of three rows:
 * Trending, New and rising, Reliable (plan/17 T22).
 *
 * This file only scores and compares. It reads nothing and publishes nothing: the hourly job feeds it
 * counts, and new or rising items go to the admin queue with their reasons (human queue first).
 */

export type TrendingKind = "place" | "event";

/** Where a count came from. Every one is a real count of a real action or a real outside mention. */
export type TrendingSignal = "save" | "take" | "rsvp" | "link_out" | "buzz_mention" | "new_source" | "pitch" | "pick";

export const TRENDING_SIGNALS: readonly TrendingSignal[] = ["save", "take", "rsvp", "link_out", "buzz_mention", "new_source", "pitch", "pick"];

/**
 * Signals that come from a Plan: a pitch, the Plan's pick and the RSVPs on it. One Plan can give all
 * three at once, so together they count as ONE kind of signal for `minSignals` and for the one-signal
 * share cap. One Plan alone can never pass the "two different signals" rule.
 */
export const PLAN_SIGNALS: ReadonlySet<TrendingSignal> = new Set<TrendingSignal>(["pitch", "pick", "rsvp"]);

/** A pitch or pick count below this is never shown in `reasons`: a small count could point at one Plan. */
export const MIN_PLAN_REASON_COUNT = 3;

/**
 * The most one Plan may add to a level in the lift, in weighted counts: a pick, a pitch and two RSVPs with
 * the default weights. One big Plan cannot carry an item; more Plans always count for more.
 */
export const MAX_LEVEL_PER_PLAN = 13;

/** How many Plans stand behind an item's Plan signals, inside the window and in the baseline days. */
export interface PlanCounts {
  recent?: number;
  baseline?: number;
}

/** Smoothing for the lift, in weighted counts: lift = (recent + c) / (normal + c). */
export const DEFAULT_LIFT_C = 5;

/** The days before the window that the normal level is read from. */
export const DEFAULT_BASELINE_DAYS = 28;

/** An item with history and a lift at or above this is in the Trending row; below it, Reliable. */
export const TRENDING_ROW_LIFT = 1.2;

/** The kind a signal counts as for the "different signals" rule and the share cap. */
export function signalKind(signal: TrendingSignal): string {
  return PLAN_SIGNALS.has(signal) ? "plan" : signal;
}

/** One count of one signal for one item, at one time (an hourly bucket is fine). */
export interface TrendingObservation {
  kind: TrendingKind;
  id: string;
  cityId: string;
  signal: TrendingSignal;
  /** Whole number of actions or mentions; 0 or less is ignored. */
  count: number;
  at: string | Date;
}

/** Facts about an event that the score needs: past events never trend. */
export interface TrendingEventFacts {
  startsAt: string | Date;
  endsAt?: string | Date | null;
  /** When discovery first found the event: recent ones can be marked "new". */
  firstSeenAt?: string | Date | null;
}

export interface TrendingOptions {
  now: Date;
  /** Signals older than this are ignored. Default 7 days. */
  windowHours?: number;
  /** A signal loses half its weight after this long. Default 24 hours for events, 48 for places. */
  halfLifeHours?: Partial<Record<TrendingKind, number>>;
  /** Weight per signal. Default: RSVP 4, Take 3, pick 3, save 2, pitch 2, new source 2, link-out 1, buzz mention 1. */
  weights?: Partial<Record<TrendingSignal, number>>;
  /** Least raw count (all signals, inside the window) before an item may trend. Default 5. */
  minCount?: number;
  /** Least different signals before an item may trend, so one channel alone cannot push it. Default 2. */
  minSignals?: number;
  /**
   * How many different people or sources stand behind each item (`kind:id`), counted by the database:
   * each account once, plus outside voices and listing sources. When given, an item with fewer than
   * `minPeople` does not trend, so one account alone cannot push an item however often it acts.
   */
  people?: ReadonlyMap<string, number>;
  /** Least different people or sources, used only when `people` is given. Default 3. */
  minPeople?: number;
  /**
   * The most one signal may give of an item's score (default 0.6). The largest weighted, decayed signal is
   * cut back to `rest * share / (1 - share)`, where `rest` is the sum of the others, so the excess is dropped.
   * A share of 1 or more means no cap; a share of 0 or less, or one that is not a number, gives the default.
   * Only `heat` (the floor, the tie-break, and the score when there is no baseline) is capped this way; raw
   * counts and reasons stay raw, and the lift has its own bound (`MAX_LEVEL_PER_PLAN`). Below 0.5 only the
   * largest signal is cut.
   */
  maxSignalShare?: number;
  /** Items per list. Default 20. */
  limit?: number;
  /** An event first seen this recently is "new". Default 72 hours. */
  newForHours?: number;
  /**
   * Each item's raw counts per signal (`kind:id`) in the `baselineDays` before the window, with the same
   * one-per-person-a-day rules. When given, an item's score is its lift: how far its recent level is above
   * its normal one. An item missing from the map has no history (new). Without it, the score is the
   * decayed, capped sum, as before.
   */
  baseline?: ReadonlyMap<string, Partial<Record<TrendingSignal, number>>>;
  /** City and category of the items the inputs hold (`kind:id`), for the category's normal level. */
  categories?: ReadonlyMap<string, { cityId: string | null; category: string | null }>;
  /** How many days the baseline covers. Default 28. */
  baselineDays?: number;
  /**
   * Distinct Plans behind each item's Plan signals (`kind:id`), counted by the database. Without a count,
   * the picks stand for it (one per Plan). Any Plan signal counts as at least one Plan.
   */
  plans?: ReadonlyMap<string, PlanCounts>;
  /** Smoothing for the lift. Default 5. */
  liftC?: number;
}

export interface TrendingReason {
  signal: TrendingSignal;
  /** Raw count inside the window. */
  count: number;
}

export interface TrendingItem {
  kind: TrendingKind;
  id: string;
  cityId: string;
  score: number;
  rank: number;
  /** Raw counts per signal, largest first. */
  reasons: TrendingReason[];
  /** Raw count over the window, all signals. */
  total: number;
  /** Raw count in the last 24 hours. */
  last24h: number;
  isNew: boolean;
  /** Only when baseline data was given: the lift (also the score), and whether there was any history. */
  lift?: number;
  hasHistory?: boolean;
  /** Only when baseline data was given: the decayed, capped sum, the tie-break between equal lifts. */
  heat?: number;
}

export interface TrendingList {
  cityId: string;
  kind: TrendingKind;
  items: TrendingItem[];
}

export const DEFAULT_WEIGHTS: Readonly<Record<TrendingSignal, number>> = {
  rsvp: 4,
  take: 3,
  save: 2,
  new_source: 2,
  link_out: 1,
  buzz_mention: 1,
  pitch: 2,
  pick: 3,
};

const HOUR = 3_600_000;

function ms(at: string | Date): number {
  return at instanceof Date ? at.getTime() : new Date(at).getTime();
}

/** How much of a signal is left after `ageHours`: 1 now, 0.5 after one half-life. */
export function decay(ageHours: number, halfLifeHours: number): number {
  if (!Number.isFinite(ageHours) || ageHours < 0) return 1;
  if (!(halfLifeHours > 0)) return 0;
  return 0.5 ** (ageHours / halfLifeHours);
}

const key = (kind: string, id: string) => `${kind}:${id}`;

/** Default for `maxSignalShare`. */
export const DEFAULT_MAX_SIGNAL_SHARE = 0.6;

/**
 * The score from each signal's weighted, decayed part, with no one part above `share` of the result.
 * The largest part is cut to `rest * share / (1 - share)`. One signal alone has no rest, so it scores 0.
 */
export function capSignalShare(parts: Iterable<number>, share: number = DEFAULT_MAX_SIGNAL_SHARE): number {
  const xs = [...parts].filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => b - a);
  if (xs.length === 0) return 0;
  const top = xs[0]!;
  const rest = xs.slice(1).reduce((sum, x) => sum + x, 0);
  if (!(share > 0)) share = DEFAULT_MAX_SIGNAL_SHARE;
  if (share >= 1) return top + rest;
  return rest + Math.min(top, (rest * share) / (1 - share));
}

/**
 * The lift: how far an item's recent level is above its normal one. `c` keeps small counts calm and
 * makes the result finite for a zero normal. 1 means "as usual".
 */
export function liftOf(recent: number, normal: number, c: number = DEFAULT_LIFT_C): number {
  const r = Number.isFinite(recent) && recent > 0 ? recent : 0;
  const n = Number.isFinite(normal) && normal > 0 ? normal : 0;
  const k = Number.isFinite(c) && c > 0 ? c : DEFAULT_LIFT_C;
  return (r + k) / (n + k);
}

/**
 * The weighted sum of counts, with no decay and no share cap. It is uncapped on purpose, so a rise in an
 * item's biggest signal shows in the lift. Unknown signals, bad counts, and `new_source` on a place are
 * ignored.
 */
export function weightedLevel(
  counts: Partial<Record<TrendingSignal, number>> | ReadonlyMap<TrendingSignal, number>,
  kind: TrendingKind,
  weights: Readonly<Record<TrendingSignal, number>> = DEFAULT_WEIGHTS,
): number {
  const entries: [string, unknown][] = counts instanceof Map ? [...counts.entries()] : Object.entries(counts ?? {});
  let sum = 0;
  for (const [s, raw] of entries) {
    const signal = s as TrendingSignal;
    if (!TRENDING_SIGNALS.includes(signal)) continue;
    if (signal === "new_source" && kind !== "event") continue;
    const n = Math.floor(Number(raw));
    if (!Number.isFinite(n) || n <= 0) continue;
    sum += weights[signal] * n;
  }
  return sum;
}

/**
 * An item's "level" over a stretch of time, for the lift: its weighted count, with the Plan part (rsvp,
 * pitch, pick) bounded to `MAX_LEVEL_PER_PLAN` for each Plan behind it. The recent window and the history
 * are both read by this rule, so a rise in the number of Plans shows and one Plan cannot carry an item.
 */
function liftLevel(
  counts: Partial<Record<TrendingSignal, number>> | ReadonlyMap<TrendingSignal, number>,
  kind: TrendingKind,
  weights: Readonly<Record<TrendingSignal, number>>,
  plans: number | undefined,
): number {
  const entries = (counts instanceof Map ? [...counts.entries()] : Object.entries(counts ?? {})) as [TrendingSignal, number][];
  const planPart = weightedLevel(Object.fromEntries(entries.filter(([s]) => PLAN_SIGNALS.has(s))), kind, weights);
  const rest = weightedLevel(Object.fromEntries(entries.filter(([s]) => !PLAN_SIGNALS.has(s))), kind, weights);
  const known = Math.floor(Number(plans ?? entries.find(([s]) => s === "pick")?.[1]));
  const n = Number.isFinite(known) && known > 1 ? known : 1;
  return rest + Math.min(planPart, n * MAX_LEVEL_PER_PLAN);
}

/** One item's place in the three T22 rows. */
export type TrendRow = "trending" | "new_rising" | "reliable";

export interface TrendRows {
  trending: TrendingItem[];
  new_rising: TrendingItem[];
  reliable: TrendingItem[];
}

/**
 * Splits scored items into the three rows of T22. Each item is in exactly one:
 * - `new_rising`: no history before the window;
 * - `trending`: history, and a lift of `TRENDING_ROW_LIFT` (1.2) or more;
 * - `reliable`: history, and a lift below that.
 * An item scored without baseline data (no `lift`) stays in `trending`, the one list we had before.
 * Order inside a row is the order given.
 */
export function trendRowOf(item: Pick<TrendingItem, "lift" | "hasHistory">, edge: number = TRENDING_ROW_LIFT): TrendRow {
  if (typeof item.lift !== "number" || !Number.isFinite(item.lift)) return "trending";
  if (item.hasHistory !== true) return "new_rising";
  return item.lift >= edge ? "trending" : "reliable";
}

export function splitTrendRows(items: readonly TrendingItem[], edge: number = TRENDING_ROW_LIFT): TrendRows {
  const rows: TrendRows = { trending: [], new_rising: [], reliable: [] };
  for (const it of items) rows[trendRowOf(it, edge)].push(it);
  return rows;
}

interface Acc {
  kind: TrendingKind;
  id: string;
  cityId: string;
  /** Weighted, decayed score per signal kind (Plan signals together), before the share cap. */
  parts: Map<string, number>;
  total: number;
  last24h: number;
  bySignal: Map<TrendingSignal, number>;
}

interface Rise {
  recent: number;
  ownNormal: number;
  categoryNormal: number;
  normal: number;
  lift: number;
  hasHistory: boolean;
}

/**
 * The normal level of every item the inputs hold, and the lift of each item that has recent counts.
 * - recent: the level inside the window (no decay; see `liftLevel` for the bound on the Plan part).
 * - own normal: the level in the baseline days, by the same rule, scaled to one window (28 days / 7 = 4).
 * - category normal: the mean own normal of the items with history of the same city, kind and category.
 * - normal: the item's own normal when it has history; otherwise its category's (0 for an empty one).
 * - lift: (recent + c) / (normal + c).
 */
function riseLevels(
  acc: ReadonlyMap<string, Acc>,
  opts: TrendingOptions,
  weights: Readonly<Record<TrendingSignal, number>>,
): Map<string, Rise> {
  const baseline = opts.baseline ?? new Map<string, Partial<Record<TrendingSignal, number>>>();
  const windowH = opts.windowHours ?? 168;
  const baseH = (opts.baselineDays ?? DEFAULT_BASELINE_DAYS) * 24;
  const scale = windowH > 0 && baseH > 0 ? windowH / baseH : 0;
  const c = opts.liftC ?? DEFAULT_LIFT_C;

  const kindOf = (k: string): TrendingKind | null => (k.startsWith("place:") ? "place" : k.startsWith("event:") ? "event" : null);
  const groupOf = (k: string, kind: TrendingKind, fallbackCity?: string): string | null => {
    const facts = opts.categories?.get(k);
    const city = facts?.cityId ?? fallbackCity ?? null;
    const category = facts?.category ?? null;
    return city && category ? `${city}|${kind}|${category}` : null;
  };

  // Own normal of every item with history (in the window's units).
  const own = new Map<string, number>();
  const sums = new Map<string, { sum: number; n: number }>();
  for (const [k, counts] of baseline) {
    const kind = kindOf(k);
    if (!kind) continue;
    const hasAny = Object.entries(counts ?? {}).some(
      ([s, n]) => TRENDING_SIGNALS.includes(s as TrendingSignal) && !(s === "new_source" && kind !== "event") && Math.floor(Number(n)) > 0,
    );
    if (!hasAny) continue;
    const normal = liftLevel(counts, kind, weights, opts.plans?.get(k)?.baseline) * scale;
    own.set(k, normal);
    const g = groupOf(k, kind, acc.get(k)?.cityId);
    if (g) {
      const s = sums.get(g) ?? { sum: 0, n: 0 };
      s.sum += normal;
      s.n += 1;
      sums.set(g, s);
    }
  }

  const out = new Map<string, Rise>();
  for (const [k, a] of acc) {
    const recent = liftLevel(a.bySignal, a.kind, weights, opts.plans?.get(k)?.recent);
    const hasHistory = own.has(k);
    const ownNormal = own.get(k) ?? 0;
    const g = groupOf(k, a.kind, a.cityId);
    const s = g ? sums.get(g) : undefined;
    const categoryNormal = s && s.n > 0 ? s.sum / s.n : 0;
    const normal = hasHistory ? ownNormal : categoryNormal;
    out.set(k, { recent, ownNormal, categoryNormal, normal, lift: liftOf(recent, normal, c), hasHistory });
  }
  return out;
}

/**
 * The Trending lists: one per city and kind, highest score first. Items without enough real activity,
 * and events that are over, are left out. No activity gives no lists.
 */
export function scoreTrending(
  observations: readonly TrendingObservation[],
  opts: TrendingOptions,
  events: ReadonlyMap<string, TrendingEventFacts> = new Map(),
): TrendingList[] {
  const now = opts.now.getTime();
  const windowMs = (opts.windowHours ?? 168) * HOUR;
  const half: Record<TrendingKind, number> = { event: 24, place: 48, ...opts.halfLifeHours };
  const weights: Record<TrendingSignal, number> = { ...DEFAULT_WEIGHTS, ...opts.weights };
  const minCount = opts.minCount ?? 5;
  const minSignals = opts.minSignals ?? 2;
  const minPeople = Math.max(1, opts.minPeople ?? 3);
  const maxShare = opts.maxSignalShare ?? DEFAULT_MAX_SIGNAL_SHARE;
  const limit = Math.max(1, opts.limit ?? 20);
  const newForMs = (opts.newForHours ?? 72) * HOUR;

  const acc = new Map<string, Acc>();
  for (const o of observations) {
    if (o.kind !== "place" && o.kind !== "event") continue;
    if (!TRENDING_SIGNALS.includes(o.signal)) continue;
    if (o.signal === "new_source" && o.kind !== "event") continue;
    const count = Math.floor(Number(o.count));
    if (!Number.isFinite(count) || count <= 0) continue;
    const at = ms(o.at);
    if (!Number.isFinite(at)) continue;
    const age = now - at;
    // Future stamps (clock skew) count as now; anything past the window is dropped.
    if (age > windowMs) continue;
    const k = key(o.kind, o.id);
    let a = acc.get(k);
    if (!a) {
      a = { kind: o.kind, id: o.id, cityId: o.cityId, parts: new Map(), total: 0, last24h: 0, bySignal: new Map() };
      acc.set(k, a);
    }
    const part = weights[o.signal] * count * decay(Math.max(0, age) / HOUR, half[o.kind]);
    const sk = signalKind(o.signal);
    a.parts.set(sk, (a.parts.get(sk) ?? 0) + part);
    a.total += count;
    if (age <= 24 * HOUR) a.last24h += count;
    a.bySignal.set(o.signal, (a.bySignal.get(o.signal) ?? 0) + count);
  }

  const rise = opts.baseline ? riseLevels(acc, opts, weights) : null;

  const lists = new Map<string, TrendingList>();
  for (const a of acc.values()) {
    const heat = capSignalShare(a.parts.values(), maxShare);
    // The floors come first: lift never lets an item past them.
    if (a.total < minCount || a.parts.size < minSignals || heat <= 0) continue;
    if (opts.people && (opts.people.get(key(a.kind, a.id)) ?? 0) < minPeople) continue;
    let isNew = false;
    if (a.kind === "event") {
      const facts = events.get(a.id);
      // Without the event's dates we cannot tell it is still on, so it does not trend.
      if (!facts) continue;
      const end = ms(facts.endsAt ?? facts.startsAt);
      if (!Number.isFinite(end) || end < now) continue;
      const first = facts.firstSeenAt ? ms(facts.firstSeenAt) : NaN;
      isNew = Number.isFinite(first) && now - first <= newForMs;
    }
    const lk = `${a.cityId}|${a.kind}`;
    let list = lists.get(lk);
    if (!list) {
      list = { cityId: a.cityId, kind: a.kind, items: [] };
      lists.set(lk, list);
    }
    const reasons = [...a.bySignal.entries()]
      // A small pitch or pick count could point at one Plan, so it is not shown (it still counts).
      .filter(([signal, count]) => !((signal === "pitch" || signal === "pick") && count < MIN_PLAN_REASON_COUNT))
      .map(([signal, count]) => ({ signal, count }))
      .sort((x, y) => y.count - x.count || x.signal.localeCompare(y.signal));
    const round = (x: number) => Math.round(x * 1000) / 1000;
    const item: TrendingItem = {
      kind: a.kind,
      id: a.id,
      cityId: a.cityId,
      score: round(heat),
      rank: 0,
      reasons,
      total: a.total,
      last24h: a.last24h,
      isNew,
    };
    if (rise) {
      const r = rise.get(key(a.kind, a.id))!;
      item.lift = round(r.lift);
      item.score = item.lift;
      item.hasHistory = r.hasHistory;
      item.heat = round(heat);
    }
    list.items.push(item);
  }

  const out = [...lists.values()];
  for (const l of out) {
    l.items.sort((x, y) => y.score - x.score || (y.heat ?? 0) - (x.heat ?? 0) || y.last24h - x.last24h || x.id.localeCompare(y.id));
    l.items = l.items.slice(0, limit);
    l.items.forEach((it, i) => (it.rank = i + 1));
  }
  return out.sort((x, y) => x.cityId.localeCompare(y.cityId) || x.kind.localeCompare(y.kind));
}

/** Why an item goes to the admin queue. */
export type QueueWhy = "new_event" | "entered" | "rising";

export interface QueueEntry {
  kind: TrendingKind;
  id: string;
  cityId: string;
  rank: number;
  score: number;
  why: QueueWhy;
  /** Plain words for the admin, e.g. "Up from #9 to #2 · 12 RSVPs, 5 saves". */
  reasonText: string;
  reasons: TrendingReason[];
}

/** What the last hourly run recorded for an item that was on a list. */
export interface PreviousRank {
  rank: number;
  score: number;
}

export interface QueueOptions {
  /** An item that climbs at least this many places is "rising". Default 3. */
  riseRanks?: number;
  /** Or whose score grows by at least this share. Default 0.5 (half again). */
  riseShare?: number;
  /** Items already waiting in or decided by the queue (`kind:id`): never queued twice. */
  alreadyQueued?: ReadonlySet<string>;
}

const SIGNAL_WORDS: Record<TrendingSignal, [string, string]> = {
  save: ["save", "saves"],
  take: ["Take", "Takes"],
  rsvp: ["RSVP", "RSVPs"],
  link_out: ["ticket or menu tap", "ticket or menu taps"],
  buzz_mention: ["outside mention", "outside mentions"],
  new_source: ["new listing source", "new listing sources"],
  pitch: ["plan pitch", "plan pitches"],
  pick: ["plan pick", "plan picks"],
};

/** "12 RSVPs, 5 saves, 1 Take" (top three). */
export function reasonWords(reasons: readonly TrendingReason[]): string {
  return reasons
    .slice(0, 3)
    .map((r) => `${r.count} ${SIGNAL_WORDS[r.signal][r.count === 1 ? 0 : 1]}`)
    .join(", ");
}

/**
 * New and rising items for the admin queue. `previous` holds last run's ranks (`kind:id`).
 * An item enters when it is new to the list, when it is a newly found event, or when it climbs.
 */
export function queueEntries(
  lists: readonly TrendingList[],
  previous: ReadonlyMap<string, PreviousRank>,
  opts: QueueOptions = {},
): QueueEntry[] {
  const riseRanks = opts.riseRanks ?? 3;
  const riseShare = opts.riseShare ?? 0.5;
  const out: QueueEntry[] = [];
  for (const list of lists) {
    for (const it of list.items) {
      const k = key(it.kind, it.id);
      if (opts.alreadyQueued?.has(k)) continue;
      const before = previous.get(k);
      const counts = reasonWords(it.reasons);
      let why: QueueWhy | null = null;
      let head = "";
      if (it.isNew && !before) {
        why = "new_event";
        head = "Newly found event, gaining attention";
      } else if (!before) {
        why = "entered";
        head = `New on the list at #${it.rank}`;
      } else if (before.rank - it.rank >= riseRanks) {
        why = "rising";
        head = `Up from #${before.rank} to #${it.rank}`;
      } else if (before.score > 0 && (it.score - before.score) / before.score >= riseShare) {
        why = "rising";
        head = `Score up ${Math.round(((it.score - before.score) / before.score) * 100)}% at #${it.rank}`;
      }
      if (!why) continue;
      out.push({
        kind: it.kind,
        id: it.id,
        cityId: it.cityId,
        rank: it.rank,
        score: it.score,
        why,
        reasonText: `${head} · ${counts}`,
        reasons: it.reasons,
      });
    }
  }
  return out;
}

/** A queue entry as the admin and the feed see it. */
export interface TrendingEntry {
  kind: TrendingKind;
  id: string;
  cityId: string;
  rank: number;
  status: "waiting" | "published" | "rejected";
  /** Set only when status is published, by a person or the confidence rule. */
  publishedAt: string | null;
}

/**
 * The Trending feed for a city and kind: published entries only, best rank first. A city with nothing
 * published gets an empty feed.
 */
export function trendingFeed(entries: readonly TrendingEntry[], cityId: string, kind: TrendingKind, limit = 20): TrendingEntry[] {
  return entries
    .filter((e) => e.status === "published" && e.publishedAt !== null && e.cityId === cityId && e.kind === kind)
    .sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id))
    .slice(0, Math.max(0, limit));
}

/**
 * Whether an entry may skip the human queue. Only when the confidence threshold in app_config is set
 * (default off: null) and the score reaches it.
 */
export function autoPublishAllowed(score: number, threshold: number | null | undefined, held = false): boolean {
  if (held) return false;
  return typeof threshold === "number" && Number.isFinite(threshold) && threshold > 0 && score >= threshold;
}

/** Default for `graceHours`: how long an entry that fell below the guards stays published. */
export const DEFAULT_GRACE_HOURS = 3;

/** Default for `jumpFactor`: a score this many times its score 24 hours before waits for a person. */
export const DEFAULT_JUMP_FACTOR = 10;

/** Where an item stands. Only `on` can be kept by grace. */
export type TrendingItemState = "on" | "sold_out" | "cancelled" | "ended";

export interface GraceInput {
  /** When the entry first fell below the guards, in this run or an earlier one. Unknown means not kept. */
  belowSince: string | Date | null | undefined;
  now: Date;
  /** Sold out, cancelled and ended items are never kept. */
  state?: TrendingItemState;
}

/**
 * Whether an entry that fell below the guards keeps its published place for now. It is kept while it
 * has been below for less than `graceHours` (default 3), so a list does not flicker. Sold out, cancelled
 * and ended items are never kept. A stamp in the future (clock skew) counts as just fell. No stamp, or
 * one that is not a date, is not kept: we cannot show it fell recently.
 */
export function keepInGrace(input: GraceInput, graceHours: number = DEFAULT_GRACE_HOURS): boolean {
  if ((input.state ?? "on") !== "on") return false;
  if (input.belowSince === null || input.belowSince === undefined) return false;
  const since = ms(input.belowSince);
  if (!Number.isFinite(since)) return false;
  const grace = Number.isFinite(graceHours) ? Math.max(0, graceHours) : DEFAULT_GRACE_HOURS;
  const below = Math.max(0, input.now.getTime() - since);
  return below < grace * HOUR;
}

/**
 * Whether a score jumped so far in a day that a person must look first: the score is `jumpFactor`
 * (default 10) times its score 24 hours before, or more. An earlier score of 0, or none, counts as a
 * jump from nothing: a burst on an item that was quiet or off the list yesterday is held. Whether
 * 24-hour data exists at all is the caller's question (see `holdJumps`).
 */
export function jumpHeld(score: number, scoreDayBefore: number | null | undefined, jumpFactor: number = DEFAULT_JUMP_FACTOR): boolean {
  if (!Number.isFinite(score) || score <= 0) return false;
  if (typeof scoreDayBefore !== "number" || !Number.isFinite(scoreDayBefore) || scoreDayBefore <= 0) return true;
  const factor = Number.isFinite(jumpFactor) && jumpFactor > 0 ? jumpFactor : DEFAULT_JUMP_FACTOR;
  return score >= factor * scoreDayBefore;
}

/**
 * The items on these lists that are held for a person (`kind:id`). `earlier` holds each item's score
 * 24 hours before. An item missing from it, or with 0, is held as a jump from nothing. Only when
 * `earlier` is absent altogether (no 24-hour data yet) is nothing held.
 */
export function holdJumps(
  lists: readonly TrendingList[],
  earlier: ReadonlyMap<string, number> | undefined,
  jumpFactor: number = DEFAULT_JUMP_FACTOR,
): Set<string> {
  const held = new Set<string>();
  if (!earlier) return held;
  for (const list of lists) {
    for (const it of list.items) {
      const k = key(it.kind, it.id);
      if (jumpHeld(it.score, earlier.get(k), jumpFactor)) held.add(k);
    }
  }
  return held;
}
