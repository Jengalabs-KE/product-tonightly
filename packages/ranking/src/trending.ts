/**
 * "Trending now" (founder ask, 2 Dec): which events and which places (restaurants, bars, venues) are
 * gaining real attention right now, by city.
 *
 * The score is built from real counts only: saves, Takes, RSVPs, link-outs, buzz mentions (B46) and,
 * for events, new sources found by discovery (B26). Each signal fades with age (half-life decay) and
 * anything older than the window is ignored. An item needs a minimum of real activity before it can
 * trend at all, so a city with no activity gets an empty list, never made-up items.
 *
 * This file only scores and compares. It reads nothing and publishes nothing: the hourly job feeds it
 * counts, and new or rising items go to the admin queue with their reasons (human queue first).
 */

export type TrendingKind = "place" | "event";

/** Where a count came from. Every one is a real count of a real action or a real outside mention. */
export type TrendingSignal = "save" | "take" | "rsvp" | "link_out" | "buzz_mention" | "new_source";

export const TRENDING_SIGNALS: readonly TrendingSignal[] = ["save", "take", "rsvp", "link_out", "buzz_mention", "new_source"];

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
  /** Weight per signal. Default: RSVP 4, Take 3, save 2, new source 2, link-out 1, buzz mention 1. */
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
  /** Items per list. Default 20. */
  limit?: number;
  /** An event first seen this recently is "new". Default 72 hours. */
  newForHours?: number;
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

interface Acc {
  kind: TrendingKind;
  id: string;
  cityId: string;
  score: number;
  total: number;
  last24h: number;
  bySignal: Map<TrendingSignal, number>;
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
      a = { kind: o.kind, id: o.id, cityId: o.cityId, score: 0, total: 0, last24h: 0, bySignal: new Map() };
      acc.set(k, a);
    }
    a.score += weights[o.signal] * count * decay(Math.max(0, age) / HOUR, half[o.kind]);
    a.total += count;
    if (age <= 24 * HOUR) a.last24h += count;
    a.bySignal.set(o.signal, (a.bySignal.get(o.signal) ?? 0) + count);
  }

  const lists = new Map<string, TrendingList>();
  for (const a of acc.values()) {
    if (a.total < minCount || a.bySignal.size < minSignals || a.score <= 0) continue;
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
      .map(([signal, count]) => ({ signal, count }))
      .sort((x, y) => y.count - x.count || x.signal.localeCompare(y.signal));
    list.items.push({
      kind: a.kind,
      id: a.id,
      cityId: a.cityId,
      score: Math.round(a.score * 1000) / 1000,
      rank: 0,
      reasons,
      total: a.total,
      last24h: a.last24h,
      isNew,
    });
  }

  const out = [...lists.values()];
  for (const l of out) {
    l.items.sort((x, y) => y.score - x.score || y.last24h - x.last24h || x.id.localeCompare(y.id));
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
export function autoPublishAllowed(score: number, threshold: number | null | undefined): boolean {
  return typeof threshold === "number" && Number.isFinite(threshold) && threshold > 0 && score >= threshold;
}
