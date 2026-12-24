/**
 * Tilly's words to the one suggestion engine (plan/19 3b.2, T6).
 *
 * `toEngineAsk` turns a parsed Ask (Tilly's rules or model parse, `StructuredQuery`) into the
 * engine's ask: the window in city time, the area, the hard limits (budget, diets, allergies, age,
 * no alcohol, group size, kids, setting, free) and the soft words (tags). `askPicks` is the whole
 * data-only path: rules parse, then the engine. The 50-ask set runs exactly this path.
 *
 * Categories the rules guessed from a tag ("rooftop" leans to drinks) are not made hard: the tag
 * pulls the order instead. Categories from plain words ("a bar", "food") are hard.
 */
import { ruleParse, type StructuredQuery } from "./agents";
// Tilly's window rules and the ranking engine, read from source as discovery.ts and agents.ts do.
import { exploreWhen, resolveWindow } from "../../../../../services/agents/src/finder/query";
import { DEFAULT_TAGS } from "../../../../../services/agents/src/finder/rules";
import { NAIROBI, type CityTime } from "../../../../../services/agents/src/util/clock";
import {
  cityClock,
  NIGHTLIFE_CATEGORIES,
  suggest,
  type Advisory,
  type EngineAsk,
  type EngineItem,
  type EngineKind,
  type EngineOptions,
  type EngineResult,
  type Surface,
} from "../../../../../packages/ranking/src/engine/index";

/** Clock bounds of the day parts, minutes after city midnight (packages/ranking EXPLORE_TIME_DEFAULTS). */
const PART_BOUNDS: Record<string, [number, number]> = {
  morning: [6 * 60, 12 * 60],
  afternoon: [12 * 60, 17 * 60],
  sundowner: [17 * 60, 19 * 60],
  evening: [19 * 60, 23 * 60],
  late: [23 * 60, 29 * 60],
};

/** The tags whose category the rules add on their own. */
const TAG_CATEGORY = new Map(DEFAULT_TAGS.map((t) => [t.tag, t.category as string]));

/** Words that name a night out, a show or a match: a bar that has it is an answer, not a default. */
const NIGHT_WORDS = new Set<string>([...NIGHTLIFE_CATEGORIES, "views_and_sundowners", ...DEFAULT_TAGS.filter((t) => ["drinks", "nightlife", "events"].includes(t.category)).map((t) => t.tag)]);

/** Did the Ask's own words (categories, tags, thing kinds) ask for bars, clubs or something they put on? */
export function asksNightlife(words: readonly string[]): boolean {
  return words.some((w) => NIGHT_WORDS.has(w));
}

export interface AskContext {
  surface: Surface;
  at: Date;
  tz?: CityTime;
  /** The asker's own spot, only with location consent. */
  near?: { lat: number; lng: number };
  tastes?: Record<string, number>;
  /** Area centres, so an asked area gives distances. */
  centres?: Record<string, { lat: number; lng: number }>;
}

/** Narrow a window to the asked day parts, on the window's own city dates. */
function narrow(start: Date, end: Date, parts: readonly string[], tz: string): { start: Date; end: Date } {
  if (!parts.length) return { start, end };
  const day0 = cityClock(start, tz);
  // Midnight of the window's first city date, as an instant.
  const midnight = start.getTime() - day0.minute * 60_000 - (start.getTime() % 60_000);
  let lo = Infinity;
  let hi = -Infinity;
  for (let d = -1; d <= 3; d++) {
    for (const p of parts) {
      const b = PART_BOUNDS[p];
      if (!b) continue;
      const s = Math.max(start.getTime(), midnight + d * 86_400_000 + b[0] * 60_000);
      const e = Math.min(end.getTime(), midnight + d * 86_400_000 + b[1] * 60_000);
      if (e > s) {
        lo = Math.min(lo, s);
        hi = Math.max(hi, e);
      }
    }
  }
  return lo < hi ? { start: new Date(lo), end: new Date(hi) } : { start, end };
}

/**
 * The kinds the words ask for. An event word ("the match") makes the ask events only, unless the
 * words also name a kind of venue ("a sports bar to watch the match"): then both.
 */
function kindsFor(q: StructuredQuery, venueWords: boolean): EngineKind[] | undefined {
  const kinds = new Set<EngineKind>();
  for (const k of q.kinds ?? []) kinds.add(k === "event" ? "event" : "place");
  if (!kinds.size && !venueWords && (q.intent === "event" || q.intent === "business_event")) kinds.add("event");
  return kinds.size ? [...kinds] : undefined;
}

/** A parsed Ask as the engine's ask. */
export function toEngineAsk(q: StructuredQuery, ctx: AskContext): EngineAsk {
  const tz = ctx.tz ?? NAIROBI;
  const ask: EngineAsk = { surface: ctx.surface, at: ctx.at };
  if (q.when && q.when.kind !== "any") {
    const w = resolveWindow(q.when, ctx.at, tz);
    if (w.checkHours) {
      const spec = exploreWhen(q.when, ctx.at, tz);
      ask.window = narrow(w.from, w.to, spec?.dayParts ?? [], tz.timeZone ?? "Africa/Nairobi");
    }
  }
  if (q.area) ask.areas = [q.area];
  if (ctx.near && (q.nearMe || !q.area)) ask.origin = { ...ctx.near, kind: "device" };
  else if (q.area && ctx.centres?.[q.area]) ask.origin = { ...ctx.centres[q.area]!, kind: "area" };
  if (q.budgetMaxKes !== undefined) ask.budgetMax = q.budgetMaxKes;
  if (q.partySize !== undefined) ask.groupSize = q.partySize;
  if (asksNightlife([...q.categories, ...q.tags, ...(q.thingKinds ?? [])])) ask.nightlife = true;
  const fromTags = new Set(q.tags.map((t) => TAG_CATEGORY.get(t)).filter((c): c is string => !!c));
  const hard = q.categories.filter((c) => !fromTags.has(c));
  if (hard.length) ask.categories = hard;
  const kinds = kindsFor(q, hard.length > 0);
  if (kinds) ask.kinds = kinds;
  if (q.tags.length) ask.tags = [...q.tags];
  if (q.diet.length) ask.diets = [...q.diet];
  if (q.allergies?.length) ask.allergies = [...q.allergies];
  if (q.noAlcohol) ask.noAlcohol = true;
  if (q.ageYears !== undefined) ask.minAge = q.ageYears;
  if (q.filters?.kids) ask.kids = true;
  if (q.filters?.setting) ask.setting = q.filters.setting;
  if (q.filters?.free) ask.free = true;
  if (ctx.tastes) ask.tastes = ctx.tastes;
  return ask;
}

/** Tilly's data-only path: the words, read by the rules, then the engine. */
export function askPicks(
  text: string,
  ctx: AskContext,
  items: readonly EngineItem[],
  options: EngineOptions & { advisories?: Advisory[] } = {},
): EngineResult & { ask: EngineAsk; parsed: StructuredQuery } {
  const parsed = ruleParse(text);
  const ask = toEngineAsk(parsed, ctx);
  return { ...orderThings(ask, items, options), ask, parsed };
}

/**
 * Tilly's chat finder (`find_things`) orders its cards here, the same engine as the feeds and the
 * 50-ask set: started events are dropped (T25), an advisory hides or warns, and the rest are ordered
 * by score. The finder has already applied the hard limits in its own search; `limitsHit` is not
 * needed. `openAtAsk` is true for a place whose weekly hours it checked, unknown otherwise.
 * `askPicks` (the 50-ask set) runs through this function too.
 */
export function orderThings(
  ask: EngineAsk,
  items: readonly EngineItem[],
  options: EngineOptions = {},
  opts: { eventsFirst?: boolean } = {},
): EngineResult {
  const r = suggest({ ...ask, surface: ask.surface, limit: Math.max(1, items.length) }, items, options);
  if (!opts.eventsFirst) return r;
  // "Tonight": events first, and none is left out for a place (each group keeps the engine's order).
  const events = r.picks.filter((p) => p.kind === "event");
  const places = r.picks.filter((p) => p.kind !== "event");
  return { ...r, picks: [...events, ...places] };
}

/** A finder place as the engine's item. `hoursChecked`: the finder checked its weekly hours for the window. */
export function thingPlaceItem(p: { id: string; name: string; category: string; tags: string[]; area: string; avgSpendKes?: number; rating?: number; hours: unknown[]; verifiedAt?: string | null; location?: { lat: number; lng: number }; alcoholFocus?: boolean; ageMin?: number; status?: string }, hoursChecked: boolean): EngineItem {
  const item: EngineItem = { id: p.id, kind: "place", name: p.name, category: p.category, tags: p.tags, area: p.area, openAtAsk: hoursChecked && p.hours.length > 0 ? true : null };
  // The engine never picks a place that has closed or has not opened yet.
  if (p.status) item.status = p.status;
  if (p.verifiedAt) item.verifiedAt = p.verifiedAt;
  if (typeof p.avgSpendKes === "number") item.pricePerHead = p.avgSpendKes;
  if (typeof p.rating === "number") item.rating = p.rating;
  if (p.location) {
    item.lat = p.location.lat;
    item.lng = p.location.lng;
  }
  if (typeof p.ageMin === "number") item.ageLimit = p.ageMin;
  return item;
}

/** A finder event as the engine's item. */
export function thingEventItem(e: { id: string; title: string; category: string; tags: string[]; area: string; start: string; end?: string; priceMinKes?: number; status: string; ageMin?: number }): EngineItem {
  const item: EngineItem = { id: e.id, kind: "event", name: e.title, category: e.category, tags: e.tags, area: e.area, startsAt: e.start, status: e.status === "cancelled" ? "cancelled" : "open" };
  if (e.end) item.endsAt = e.end;
  if (typeof e.priceMinKes === "number") item.pricePerHead = e.priceMinKes;
  if (typeof e.ageMin === "number") item.ageLimit = e.ageMin;
  return item;
}
