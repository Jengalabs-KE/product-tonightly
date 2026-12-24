/**
 * The one suggestion engine at the API (plan/19 3b.2, T6, T23): one mapping from a ranked row to
 * the engine's item, and the pure ordering step of each caller, so Today, Explore, Pitch a spot,
 * Tilly suggest and Tilly pick give the same order for the same ask and rows:
 *
 * - `rankFeed`: the Today and Explore feeds. The ranking SQL still finds the cards and applies the
 *   viewer's (or the Plan's) hard limits; the engine orders the place and event cards, drops what it
 *   must (closed at the time, not a going-out place, an event already started, an advisory hide) and
 *   adds `match` to each. Other cards (lists, Takes, visits, deals) keep their slots.
 * - `pitchIdeasFrom`: "Pitch a spot" ideas for a Plan, best first, without what is already pitched.
 * - `tillyCandidates`: Tilly suggest and Tilly pick. The Huddle engine still checks every place
 *   against the whole group (eligible or not, group-level flags); this engine sets the order and the
 *   reason. A place the group check fails is never picked.
 *
 * Pure: no database. The route handlers fetch, then call these.
 */
import {
  resolveExploreWindow,
  suggest,
  type EngineAsk,
  type EngineItem,
  type EngineOptions,
  type EnginePick,
  type EngineResult,
} from "../../../../../packages/ranking/src/index";
import { ageLabel } from "@tonightly/contracts";
import { fitsBudgetsGiven } from "@tonightly/huddle-engine";

/** A ranked row as the search and feed SQL return it (B25). */
export interface RankedRowLike {
  kind: string;
  id: string;
  score?: number;
  parts?: Record<string, unknown>;
  flags?: string[];
  display: Record<string, unknown>;
}

export interface EngineMatch {
  score: number;
  reason: string;
  signals: EnginePick["signals"];
}

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);
const str = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);

/**
 * A ranked row as the engine's item, from what the row holds. Prices come in minor units (cents).
 * `open_now` is the SQL's answer for the ranking instant only, so it is used only when the ask is
 * for now (`openIsForAsk`), and "open" is taken only from a place whose status is open. Friends and trending are not on search rows: they stay unknown, so the
 * engine neither scores them nor states them.
 */
export function itemFromRanked(row: RankedRowLike, opts: { openIsForAsk?: boolean } = {}): EngineItem | null {
  if (row.kind !== "place" && row.kind !== "event") return null;
  const d = row.display ?? {};
  const minor = row.kind === "place" ? num(d.price_per_head_minor) : num(d.price_from_minor);
  const item: EngineItem = {
    id: row.id,
    kind: row.kind,
    name: str(d.name) ?? str(d.title) ?? "",
    category: str(d.category) ?? "other",
  };
  const tags = Array.isArray(d.tags) ? d.tags.filter((t): t is string => typeof t === "string") : Array.isArray(d.subcategories) ? d.subcategories.filter((t): t is string => typeof t === "string") : [];
  const sub = str(d.subcategory);
  if (sub) tags.push(sub);
  if (tags.length) item.tags = [...new Set(tags)];
  const area = str(d.area);
  if (area) item.area = area;
  const lat = num(d.lat);
  const lng = num(d.lng);
  if (lat !== undefined && lng !== undefined) {
    item.lat = lat;
    item.lng = lng;
  }
  const dist = num(d.distance_km);
  if (dist !== undefined) item.distanceKm = dist;
  if (minor !== undefined) item.pricePerHead = Math.round(minor / 100);
  if (minor === 0) item.free = true;
  const status = str(d.status);
  if (status) item.status = status;
  // A "closed" answer still counts for any status; an unverified place is never called open.
  if (row.kind === "place" && opts.openIsForAsk && typeof d.open_now === "boolean" && (!d.open_now || status === "open")) item.openAtAsk = d.open_now;
  const verified = row.kind === "place" ? str(d.verified_at) : undefined;
  if (verified) item.verifiedAt = verified;
  const starts = str(d.starts_at) ?? (d.starts_at instanceof Date ? d.starts_at.toISOString() : undefined);
  if (starts) item.startsAt = starts;
  const ends = str(d.ends_at) ?? (d.ends_at instanceof Date ? d.ends_at.toISOString() : undefined);
  if (ends) item.endsAt = ends;
  const age = num(d.age_limit);
  if (age !== undefined) item.ageLimit = age;
  const rating = num(d.rating);
  if (rating !== undefined) {
    item.rating = rating;
    const takes = num(d.take_count);
    if (takes !== undefined) item.ratingCount = takes;
  }
  const taste = num(row.parts?.taste);
  if (taste !== undefined) item.taste = taste;
  const friends = num(d.friends_saved);
  if (friends !== undefined) item.friendsSaved = friends;
  if (row.flags?.length) item.flags = [...row.flags];
  return item;
}

export function matchOf(p: EnginePick): EngineMatch {
  return { score: p.score, reason: p.reason, signals: p.signals };
}

// ---------------------------------------------------------------------------------------------
// Today and Explore feeds
// ---------------------------------------------------------------------------------------------

/** The Today and Explore feeds the engine orders. The rest (Friends, Trending, Deals, ...) keep their own order. */
export const ENGINE_FEEDS = new Set(["for_you", "nearby", "right_now", "events_tonight", "this_weekend"]);

/** How far ahead the For You and Nearby SQL takes events (`event_pool(c, c.at, c.at + 7 days)`). */
export const FEED_EVENT_DAYS = 7;
/** More than the furthest start the two event feeds' SQL can return (a weekend with holidays). */
const EVENT_FEED_DAYS = 14;

const NAIROBI = { timeZone: "Africa/Nairobi", holidays: [] as string[] };

/** The time a feed is for, in city time: the window the engine checks hours and events against. */
export function feedWindow(feed: string, at: Date, opts: { includeWeekend?: boolean; timeZone?: string } = {}): { start: Date; end: Date; isNow: boolean; eventsUntil?: Date } {
  const city = { ...NAIROBI, timeZone: opts.timeZone ?? NAIROBI.timeZone };
  if (feed === "right_now") return { start: at, end: new Date(at.getTime() + 2 * 3_600_000), isNow: true };
  // The two event feeds: their SQL picks which events belong (from now, ps25); the engine only
  // orders them, so it takes any start from now on.
  if (feed === "events_tonight" || feed === "this_weekend") {
    const w = resolveExploreWindow({ window: feed === "this_weekend" || opts.includeWeekend ? "weekend" : "tonight" }, at, city);
    return { start: at, end: w.end > at ? w.end : at, isNow: false, eventsUntil: new Date(at.getTime() + EVENT_FEED_DAYS * 86_400_000) };
  }
  // For You and Nearby: places are checked for the rest of the city day (to 05:00), so a bar is not
  // dropped at noon. Their SQL takes events for the next 7 days, so events may start that far out.
  const t = resolveExploreWindow({ window: "tonight" }, at, city);
  return { start: at, end: t.end, isNow: false, eventsUntil: new Date(at.getTime() + FEED_EVENT_DAYS * 86_400_000) };
}

/**
 * The person's position, for the reason's "near you" and "km away". A picked area or map pin is not
 * it, so the engine gets no origin and states no distance. The order does not change: rows carry
 * their own `distance_km` from the point the SQL ranked from.
 */
export function feedOrigin(pos: { lat?: number; lng?: number }, pointFrom?: string): EngineAsk["origin"] {
  if (typeof pos.lat !== "number" || typeof pos.lng !== "number" || pointFrom === "area" || pointFrom === "map_pick") return undefined;
  return { lat: pos.lat, lng: pos.lng, kind: "device" };
}

/**
 * Order a feed page with the engine. Place and event cards are ordered by the engine and gain
 * `match`; cards the engine drops leave; other cards keep their slots. The page keeps its size or
 * shrinks; nothing is added.
 */
export function rankFeed<T extends RankedRowLike>(
  feed: string,
  items: readonly T[],
  ask: Omit<EngineAsk, "surface" | "window">,
  options: EngineOptions = {},
  extra: { includeWeekend?: boolean } = {},
): { items: (T & { match?: EngineMatch })[]; advisories: string[] } {
  if (!ENGINE_FEEDS.has(feed)) return { items: [...items], advisories: [] };
  const w = feedWindow(feed, ask.at, { includeWeekend: extra.includeWeekend, timeZone: options.timeZone });
  const engineAsk: EngineAsk = { ...ask, surface: feed === "for_you" || feed === "right_now" ? "today" : "explore", window: { start: w.start, end: w.end }, ...(w.eventsUntil ? { eventsUntil: w.eventsUntil } : {}), limit: items.length || 1 };
  const byId = new Map<string, T>();
  const engineItems: EngineItem[] = [];
  for (const it of items) {
    const item = itemFromRanked(it, { openIsForAsk: w.isNow });
    if (!item) continue;
    byId.set(`${it.kind}:${it.id}`, it);
    engineItems.push(item);
  }
  // An event leaves the feed at its start time, as in the feed's SQL (ps25, T25).
  const r = suggest(engineAsk, engineItems, options);
  const ordered = r.picks.map((p) => ({ ...byId.get(`${p.kind}:${p.id}`)!, match: matchOf(p) }));
  const out: (T & { match?: EngineMatch })[] = [];
  let next = 0;
  for (const it of items) {
    if (it.kind === "place" || it.kind === "event") {
      // The slot takes the engine's next card; a dropped card's slot closes up.
      if (next < ordered.length) out.push(ordered[next++]!);
    } else out.push({ ...it });
  }
  return { items: out, advisories: r.advisories };
}

// ---------------------------------------------------------------------------------------------
// Pitch a spot
// ---------------------------------------------------------------------------------------------

export interface PitchIdea {
  kind: "place" | "event";
  id: string;
  name: string;
  area: string | null;
  category: string;
  pricePerHeadKes: number | null;
  flags: string[];
  match: EngineMatch;
}

/** Ideas to pitch into a Plan: the engine's order, without what is already pitched. */
export function pitchIdeasFrom(
  rows: readonly RankedRowLike[],
  ask: Omit<EngineAsk, "surface">,
  pitched: Iterable<string>,
  options: EngineOptions = {},
  /** The Huddle check of the rows for the Plan's window: its hours answer is the engine's `openAtAsk`. */
  checks: readonly GroupCheck[] = [],
): { ideas: PitchIdea[]; advisories: string[] } {
  const hoursOf = new Map(checks.map((s) => [s.placeId, s.failures.some((f) => f.kind === "hours") ? false : s.unknowns.some((u) => u.kind === "hours") ? null : true] as const));
  const items = rows
    .map((r) => {
      const item = itemFromRanked(r);
      if (item && hoursOf.has(r.id)) item.openAtAsk = hoursOf.get(r.id)!;
      return item;
    })
    .filter((x): x is EngineItem => x !== null);
  const r = suggest({ ...ask, surface: "pitch", exclude: [...pitched] }, items, options);
  return {
    ideas: r.picks.map((p) => ({
      kind: p.kind,
      id: p.id,
      name: p.name,
      area: p.area ?? null,
      category: p.category,
      pricePerHeadKes: typeof p.pricePerHead === "number" ? Math.round(p.pricePerHead) : null,
      // Group-level only: "unconfirmed:diet:..." would say what someone needs, so it becomes one line.
      flags: [...new Set(p.flags.map((f) => (ageLabel(ageOfFlag(f)) ?? (f.startsWith("unconfirmed:") ? "needs not confirmed for everyone" : f === "hours_unknown" ? "hours not confirmed" : f))))],
      match: matchOf(p),
    })),
    advisories: r.advisories,
  };
}

// ---------------------------------------------------------------------------------------------
// Tilly suggest and Tilly pick
// ---------------------------------------------------------------------------------------------

/** The age limit a ranking flag states ("adults_only" is 18, "age_limit:21" is 21), or null. */
export function ageOfFlag(flag: string): number | null {
  if (flag === "adults_only") return 18;
  const m = /^age_limit:(\d+)$/.exec(flag);
  return m ? Number(m[1]) : null;
}

/** What the Huddle engine said about a place for the whole group (packages/huddle-engine PlaceScore). */
export interface GroupCheck {
  placeId: string;
  name: string;
  eligible: boolean;
  failures: { kind: string; publicText: string }[];
  unknowns: { kind: string; publicText: string }[];
  members: { B: number; budgetGiven?: true }[];
  /** A guest's own spend cap is below the price (huddle-engine PlaceScore). */
  guestOverBudget?: boolean;
  travel: { longest: number };
}

/** Tilly's candidate (services/agents suggest agent `RankedCandidate`), with the engine's score and reason. */
export interface TillyCandidate {
  id: string;
  kind: "place";
  name: string;
  area?: string;
  priceFromKes?: number;
  category?: string;
  eligible: boolean;
  score: number;
  reason?: string;
  publicFlags: string[];
  fitsEveryBudget?: boolean;
  longestTravelMin?: number;
}

/**
 * Tilly's candidates: the group check decides eligible and the group-level flags; the engine decides
 * the order (`score`) and the reason. A place the group check found closed for the window is closed
 * to the engine too; one with unknown hours stays unknown.
 */
export function tillyCandidates(
  rows: readonly RankedRowLike[],
  checks: readonly GroupCheck[],
  ask: Omit<EngineAsk, "surface">,
  flagsOf: (f: GroupCheck["failures"], u: GroupCheck["unknowns"]) => string[],
  options: EngineOptions = {},
): TillyCandidate[] {
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const items: EngineItem[] = [];
  for (const s of checks) {
    const row = rowById.get(s.placeId) ?? { kind: "place", id: s.placeId, display: { name: s.name } };
    const item = itemFromRanked(row);
    if (!item) continue;
    if (!item.name) item.name = s.name;
    if (s.failures.some((f) => f.kind === "hours")) item.openAtAsk = false;
    else if (!s.unknowns.some((u) => u.kind === "hours")) item.openAtAsk = true;
    else item.openAtAsk = null;
    items.push(item);
  }
  // Everything the group check let through, in one order; Tilly's own rules (area spread, caps,
  // never a paid placement) are applied by the suggest agent's `choosePicks`. The caller chose and
  // widened the rows itself, so the engine leaves none out for its area: it only orders them.
  const r: EngineResult = suggest({ ...ask, surface: "explore", limit: Math.max(1, items.length) }, items, { ...options, keepOtherAreas: true });
  const pick = new Map(r.picks.map((p) => [p.id, p]));
  return checks.map((s) => {
    const p = pick.get(s.placeId);
    const d = (rowById.get(s.placeId)?.display ?? {}) as { area?: string; price_per_head_minor?: number; category?: string };
    const c: TillyCandidate = {
      id: s.placeId,
      kind: "place",
      name: s.name,
      area: d.area,
      priceFromKes: typeof d.price_per_head_minor === "number" ? Math.round(d.price_per_head_minor / 100) : undefined,
      category: d.category,
      // The engine left it out (closed then, not a going-out place, advisory): not eligible.
      eligible: s.eligible && p !== undefined,
      score: p?.score ?? 0,
      publicFlags: flagsOf(s.failures, s.unknowns),
      fitsEveryBudget: fitsBudgetsGiven(s),
      longestTravelMin: Number.isFinite(s.travel.longest) ? s.travel.longest : undefined,
    };
    if (p) c.reason = p.reason;
    return c;
  });
}
