/**
 * The one suggestion engine (plan/19 3b.2; T6, T22, T23, T25, T30; F2).
 *
 * `suggest(ask, items, options)`: hard filters first, then a score from six signals (distance,
 * open at the asked time, tastes, trending, friends, budget) plus how well the item fits the words
 * of the ask, then one order. Every pick carries its score, the signals used and a one-line reason
 * built only from facts the item holds.
 *
 * Hard limits are never traded for score: a row that breaks one is left out and counted under
 * `leftOut`, never scored down. What the row cannot confirm (unknown hours, a diet not confirmed)
 * is kept with a flag and loses a little score.
 *
 * Where and what: an asked area keeps its own places first and widens to its neighbours when it has
 * fewer than three (the whole city only when it and its neighbours have none, or when the caller
 * already chose its items: `keepOtherAreas`). Asked words (tags)
 * pull the order; when anything matches one, only matches are picked.
 *
 * Bars and clubs are left out unless the ask is for them (`nightlife`, or a drinks or nightlife
 * category): food, activities, outdoors and family places come first (engine/nightlife.ts).
 *
 * Surfaces share the order. The only surface rules (documented, tested):
 * - `tilly_suggest` and `tilly_pick` never pick a paid placement (G6);
 * - `tilly_suggest` keeps at most 2 picks from one area, so the group sees a real choice;
 * - how many picks: today 20, explore 20, pitch 10, tilly_suggest 3, tilly_pick 1 (or `ask.limit`);
 * - every surface drops an event at its start time (T25, ps25).
 *
 * Pure and deterministic: no clock, no database, no network. The same ask and items in any order
 * give the same picks.
 */
import { NIGHTLIFE_CATEGORIES, isNightlife } from "./nightlife.js";
import { cityClock, km, openAtInstant, openForWindow, trendingOf, TRENDING_DEFAULTS } from "./signals.js";
import type {
  Advisory,
  EngineAsk,
  EngineItem,
  EngineOptions,
  EnginePick,
  EngineResult,
  EngineSignals,
  Surface,
} from "./types.js";

/**
 * Going-out categories: the 10 in core's CATEGORIES (the API's going-out contract test keeps the two in step). `other` comes only
 * when the ask names it. Offices filed under one of the 10 are dropped by subcategory in SQL.
 */
export const GOING_OUT = Object.freeze(["food", "drinks", "nightlife", "events", "hospitality", "business", "family", "culture", "wellness", "getaways"]);

export const SURFACE_LIMITS: Readonly<Record<Surface, number>> = Object.freeze({
  today: 20,
  explore: 20,
  pitch: 10,
  tilly_suggest: 3,
  tilly_pick: 1,
});

/** Signal weights. Set by hand from the signal list in plan/19; not tuned on the 50-ask set. */
export const ENGINE_WEIGHTS = Object.freeze({
  fit: 0.36,
  distance: 0.16,
  open: 0.08,
  taste: 0.1,
  trending: 0.1,
  friends: 0.1,
  budget: 0.05,
  quality: 0.05,
});

/** Score lost for each thing the row cannot confirm. */
const UNCONFIRMED_PENALTY = 0.04;
const NOW_MINUTES = 120;
const DEFAULT_TZ = "Africa/Nairobi";

/** Words for tags in reasons. A slug we have no words for is shown with spaces. */
const TAG_WORDS: Record<string, string> = {
  nyama_choma: "nyama choma",
  live_music: "live music",
  happy_hour: "happy hour",
  cheap_eats: "cheap eats",
  fine_dining: "fine dining",
  date_idea: "good for a date",
  kid_friendly: "good with kids",
  open_mic: "open mic",
};

function tagWord(slug: string): string {
  return TAG_WORDS[slug] ?? slug.replace(/_/g, " ");
}

function lc(s: string | null | undefined): string {
  return (s ?? "").trim().toLowerCase();
}

function toMs(v: string | Date | null | undefined): number {
  if (v instanceof Date) return v.getTime();
  if (typeof v === "string" && v.length > 10) return Date.parse(v);
  return NaN;
}

function kes(n: number): string {
  return `KSh ${Math.round(n).toLocaleString("en-US")}`;
}

function clock(ms: number, timeZone: string): string {
  const { minute } = cityClock(new Date(ms), timeZone);
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** A check of a place counts for 7 days: the shared rule (STALE_LIMITS.placeMs in packages/contracts), kept equal by a test in apps/api. */
export const HOURS_CHECK_MS = 7 * 86_400_000;

/** The city night ends at 05:00: a time before it belongs to the date the night started. */
const NIGHT_END_MS = 5 * 3_600_000;

/** The date an instant is used on, in city time; 00:00 to 05:00 belongs to the day before. */
function dateOfUse(t: number, timeZone: string): string {
  return cityClock(new Date(t - NIGHT_END_MS), timeZone).date;
}

/** Every date the window is used on (its end is not included, so a window to 05:00 stays on one date). */
function datesOf(start: Date, end: Date, timeZone: string): Set<string> {
  const out = new Set<string>([dateOfUse(start.getTime(), timeZone)]);
  for (let t = start.getTime(); t < end.getTime(); t += 3_600_000) out.add(dateOfUse(t, timeZone));
  return out;
}

/** The dates an item is used on: an event on the date it starts, a place on the window's dates. */
function itemDates(item: EngineItem, c: { dates: Set<string>; tz: string }): Set<string> {
  if (item.kind === "event") {
    const s = toMs(item.startsAt);
    if (!Number.isNaN(s)) return new Set([dateOfUse(s, c.tz)]);
  }
  return c.dates;
}

/**
 * The advisories that touch an item on the dates it is used. An item with no area set cannot be said
 * to be outside any area, so every area's notice touches it.
 */
function advisoryFor(item: EngineItem, advisories: Advisory[], c: { dates: Set<string>; tz: string }): Advisory[] {
  const area = lc(item.area);
  const dates = itemDates(item, c);
  return advisories.filter((a) => dates.has(a.date) && a.areas.some((x) => x === "*" || area === "" || lc(x) === area));
}

interface Ctx {
  ask: EngineAsk;
  tz: string;
  start: Date;
  end: Date;
  /** Events may start up to here (the window's end unless the ask gives `eventsUntil`). */
  eventEnd: Date;
  isNow: boolean;
  origin: { lat: number; lng: number; kind: string } | null;
  asked: Set<string>;
  near: Set<string>;
  tags: string[];
  cats: Set<string>;
  floor: number;
  advisories: Advisory[];
  dates: Set<string>;
}

/** The first hard rule a row breaks, or undefined. Order matters only for the count. */
function hardRule(item: EngineItem, c: Ctx): string | undefined {
  const a = c.ask;
  const status = lc(item.status);
  if (status === "cancelled" || status === "canceled" || status === "ended" || status.startsWith("closed")) return "closed";
  // Not open yet: the listing says so until someone confirms the opening, whatever date it gave.
  if (status === "opening_soon") return "not_open_yet";
  if (a.exclude?.includes(item.id)) return "already_pitched";
  if (a.kinds && a.kinds.length > 0 && !a.kinds.includes(item.kind)) return "kind";
  const cat = lc(item.category);
  if (c.cats.size > 0) {
    // Events sit in their own category; an ask for nightlife or food still gets a fitting event.
    const eventFits = item.kind === "event" && (c.cats.has("events") || (item.tags ?? []).some((t) => c.tags.includes(t)));
    if (!c.cats.has(cat) && !eventFits) return "category";
  } else if (!GOING_OUT.includes(cat)) return "not_going_out";
  if (a.nightlife !== true && !NIGHTLIFE_CATEGORIES.some((x) => c.cats.has(x)) && isNightlife(item)) return "nightlife";
  if ((a.surface === "tilly_suggest" || a.surface === "tilly_pick") && item.promoted) return "promoted";
  // Events: dropped once started (T25), and must start inside the window.
  if (item.kind === "event") {
    const s = toMs(item.startsAt);
    if (Number.isNaN(s)) return "hours";
    if (s <= a.at.getTime()) return "started";
    if (s < c.start.getTime() || s >= c.eventEnd.getTime()) return "hours";
  }
  // Hard limits the database already found.
  const hit = (item.limitsHit ?? []).filter((k) => typeof k === "string" && k !== "");
  if (hit.length > 0) return [...hit].sort()[0];
  const price = typeof item.pricePerHead === "number" && Number.isFinite(item.pricePerHead) ? item.pricePerHead : undefined;
  const isFree = item.free === true || price === 0;
  if (a.free && !isFree) return "budget";
  if (typeof a.budgetMax === "number" && !isFree && price !== undefined && price > a.budgetMax) return "budget";
  if (typeof a.minAge === "number" && typeof item.ageLimit === "number" && item.ageLimit > a.minAge) return "age";
  if (a.kids && (item.kidsOk === false || (typeof item.ageLimit === "number" && item.ageLimit >= 18))) return "age";
  for (const d of a.diets ?? []) {
    // A diet must be confirmed. A place with no menu facts at all is let through with a flag below
    // only when the database did not already check it (limitsHit covers the checked case).
    if (item.dietsYes && !item.dietsYes.includes(d)) return "diet";
  }
  for (const al of a.allergies ?? []) if ((item.allergenUnsafe ?? []).includes(al)) return "allergy";
  if (a.noAlcohol && item.alcoholOnly === true) return "alcohol";
  if (typeof a.groupSize === "number" && typeof item.capacity === "number" && item.capacity < a.groupSize) return "capacity";
  if (a.setting && item.setting && item.setting !== "both" && item.setting !== a.setting) return "setting";
  if (item.kind === "place" && openForWindow(item, c.start, c.end, c.tz) === false) return "hours";
  // A hide leaves out what is known to be in the area. With no area set, the item stays and carries the note.
  if (advisoryFor(item, c.advisories, c).some((x) => x.action === "hide" && (lc(item.area) !== "" || x.areas.includes("*")))) return "advisory";
  return undefined;
}

function distanceOf(item: EngineItem, c: Ctx): number | null {
  if (typeof item.distanceKm === "number" && Number.isFinite(item.distanceKm)) return item.distanceKm;
  if (c.origin && typeof item.lat === "number" && typeof item.lng === "number") return km(c.origin, { lat: item.lat, lng: item.lng });
  return null;
}

/** How well the item matches the words: asked tags, then category, then the asked area. 0 to 1. */
function fitOf(item: EngineItem, c: Ctx): number {
  const tags = new Set(item.tags ?? []);
  const tagScore = c.tags.length > 0 ? c.tags.filter((t) => tags.has(t)).length / c.tags.length : 0.5;
  const catScore = c.cats.size > 0 ? (c.cats.has(lc(item.category)) ? 1 : 0.6) : 0.5;
  const area = lc(item.area);
  const areaScore = c.asked.size > 0 ? (c.asked.has(area) ? 1 : c.near.has(area) ? 0.5 : 0) : 0.5;
  return 0.55 * tagScore + 0.15 * catScore + 0.3 * areaScore;
}

function tasteOf(item: EngineItem, tastes: Record<string, number> | undefined): number | null {
  if (typeof item.taste === "number" && Number.isFinite(item.taste)) return Math.max(0, Math.min(1, item.taste));
  if (!tastes || Object.keys(tastes).length === 0) return null;
  const keys = [lc(item.category), ...(item.tags ?? [])];
  const vals = keys.map((k) => tastes[k]).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (vals.length === 0) return 0.3;
  return Math.max(0, Math.min(1, Math.max(...vals)));
}

function budgetOf(item: EngineItem, a: EngineAsk): number | null {
  const price = typeof item.pricePerHead === "number" && Number.isFinite(item.pricePerHead) ? item.pricePerHead : null;
  if (item.free === true || price === 0) return 1;
  if (price === null) return null;
  if (typeof a.budgetMax === "number" && a.budgetMax > 0) return Math.max(0, 1 - 0.6 * (price / a.budgetMax));
  return null;
}

function qualityOf(item: EngineItem): number | null {
  if (typeof item.rating !== "number" || !Number.isFinite(item.rating)) return null;
  const n = typeof item.ratingCount === "number" ? item.ratingCount : 5;
  // Pulled to 3.5 until there are about 10 Takes.
  const r = (item.rating * n + 3.5 * 10) / (n + 10);
  return Math.max(0, Math.min(1, (r - 2.5) / 2.5));
}

function signalsOf(item: EngineItem, c: Ctx): EngineSignals {
  const d = distanceOf(item, c);
  const open = item.kind === "event" ? true : openForWindow(item, c.start, c.end, c.tz);
  const fs = typeof item.friendsSaved === "number" && item.friendsSaved > 0 ? item.friendsSaved : item.friendsSaved === 0 ? 0 : null;
  const t = item.activity ? trendingOf(item.activity, c.floor) : null;
  return {
    fit: round3(fitOf(item, c)),
    distance: d === null ? null : round3(Math.exp(-d / 6)),
    distanceKm: d === null ? null : Math.round(d * 10) / 10,
    open,
    taste: tasteOf(item, c.ask.tastes),
    trending: t ? t.score : null,
    friends: fs === null ? null : round3(1 - Math.exp(-fs / 2)),
    budget: budgetOf(item, c.ask),
    quality: qualityOf(item),
  };
}

function scoreOf(s: EngineSignals, unconfirmed: number): number {
  const w = ENGINE_WEIGHTS;
  // A signal we do not know counts as middling, so it neither lifts nor sinks the row.
  const v = (x: number | null, neutral = 0.5) => (x === null ? neutral : x);
  const total = w.fit * s.fit
    + w.distance * v(s.distance)
    + w.open * (s.open === true ? 1 : 0.5)
    + w.taste * v(s.taste)
    + w.trending * v(s.trending, 0)
    + w.friends * v(s.friends, 0)
    + w.budget * v(s.budget)
    + w.quality * v(s.quality);
  return Math.max(0, round3(total - unconfirmed * UNCONFIRMED_PENALTY));
}

/** Flags for what the row cannot confirm against the ask. */
function flagsOf(item: EngineItem, s: EngineSignals, c: Ctx): string[] {
  const out = new Set(item.flags ?? []);
  if (item.kind === "place" && s.open === null) out.add("hours_unknown");
  // A budget cannot be checked against a price we do not hold.
  if (typeof c.ask.budgetMax === "number" && item.free !== true && !Number.isFinite(item.pricePerHead)) out.add("price_unknown");
  for (const d of c.ask.diets ?? []) if (!item.dietsYes) out.add(`unconfirmed:diet:${d}`);
  for (const al of c.ask.allergies ?? []) if (!(item.allergenSafe ?? []).includes(al)) out.add(`unconfirmed:allergy:${al}`);
  if (typeof c.ask.groupSize === "number" && c.ask.groupSize > 1 && typeof item.capacity !== "number") out.add("capacity_unknown");
  return [...out].sort();
}

/**
 * The one line (T23). Only facts the item holds, strongest first, at most four bits:
 * friends, trending, where, when, price, what matched. Unknown hours and no friends say nothing.
 */
function reasonOf(item: EngineItem, s: EngineSignals, c: Ctx): string {
  const bits: string[] = [];
  if (typeof item.friendsSaved === "number" && item.friendsSaved > 0) {
    bits.push(item.friendsSaved === 1 ? "1 friend saved it" : `${item.friendsSaved} friends saved it`);
  }
  if (s.trending !== null && s.trending > 0) bits.push("trending this week");
  const area = item.area ?? "";
  if (area && c.asked.has(lc(area))) bits.push(`in ${area}`);
  else if (s.distanceKm !== null && c.origin?.kind === "device" && s.distanceKm <= 2) bits.push("near you");
  else if (s.distanceKm !== null && c.origin) bits.push(`${s.distanceKm} km away`);
  else if (area) bits.push(area);
  if (item.kind === "event") {
    const st = toMs(item.startsAt);
    if (!Number.isNaN(st)) bits.push(`starts ${clock(st, c.tz)}`);
  } else if (s.open === true) {
    // The first time it is open in the window: "open at 20:00" from the window's start, "open from
    // 10:00" when it opens later. Never a time it is closed.
    const first = firstOpen(item, c);
    const checked = toMs(item.verifiedAt);
    const open = !Number.isNaN(checked) && c.ask.at.getTime() - checked <= HOURS_CHECK_MS ? "open" : "usually open";
    if (first === c.start.getTime()) bits.push(c.isNow ? `${open} now` : `${open} at ${clock(first, c.tz)}`);
    else if (first !== null) bits.push(`${open} from ${clock(first, c.tz)}`);
  }
  const matched = (item.tags ?? []).filter((t) => c.tags.includes(t)).slice(0, 2).map(tagWord);
  if (matched.length > 0) bits.push(matched.join(", "));
  if (item.free === true || item.pricePerHead === 0) bits.push("free");
  else if (typeof item.pricePerHead === "number" && Number.isFinite(item.pricePerHead)) {
    bits.push(item.kind === "event" ? `from ${kes(item.pricePerHead)}` : `about ${kes(item.pricePerHead)} a head`);
  }
  if (bits.length === 0) bits.push(item.category);
  return bits.slice(0, 4).join(" · ").slice(0, 140);
}

/** The first instant (15-minute steps) the item is open in the window, by weekly hours; the window's start when only `openAtAsk` is known. */
function firstOpen(item: EngineItem, c: Ctx): number | null {
  const hours = item.hours;
  if (!hours || Object.keys(hours).length === 0) return item.openAtAsk === true ? c.start.getTime() : null;
  for (let t = c.start.getTime(); t < c.end.getTime(); t += 15 * 60_000) if (openAtInstant(hours, new Date(t), c.tz)) return t;
  return null;
}

function byScore(a: EnginePick, b: EnginePick): number {
  return b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Run the engine. See the file header for the rules. */
export function suggest(ask: EngineAsk, items: readonly EngineItem[], options: EngineOptions = {}): EngineResult {
  const tz = options.timeZone ?? DEFAULT_TZ;
  const at = ask.at;
  if (Number.isNaN(at.getTime())) throw new RangeError("engine: the ask's instant is not a valid date");
  const start = ask.window?.start ?? at;
  const end = ask.window?.end ?? new Date(at.getTime() + NOW_MINUTES * 60_000);
  const asked = new Set((ask.areas ?? []).map(lc).filter((x) => x !== ""));
  const near = new Set<string>();
  for (const a of ask.areas ?? []) for (const n of options.neighbours?.[a] ?? []) near.add(lc(n));
  for (const a of asked) near.delete(a);
  let origin: Ctx["origin"] = ask.origin ?? null;
  if (!origin && ask.areas?.[0] && options.centres?.[ask.areas[0]]) origin = { ...options.centres[ask.areas[0]]!, kind: "area" };
  const dates = datesOf(start, end, tz);
  const advisories = options.advisories ?? [];
  const c: Ctx = {
    ask, tz, start, end,
    eventEnd: ask.eventsUntil && ask.eventsUntil > end ? ask.eventsUntil : end,
    isNow: start.getTime() <= at.getTime() + 15 * 60_000,
    origin, asked, near,
    tags: [...new Set(ask.tags ?? [])],
    cats: new Set((ask.categories ?? []).map(lc)),
    floor: options.trendingFloor ?? TRENDING_DEFAULTS.floor,
    advisories, dates,
  };

  // One row per id (the first copy wins after a stable sort by id), so input order never matters.
  const seen = new Set<string>();
  const unique = [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).filter((x) => {
    const k = `${x.kind}:${x.id}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const leftOut = new Map<string, number>();
  const kept: EnginePick[] = [];
  const byIdTags = new Map<string, string[]>();
  for (const item of unique) {
    const why = hardRule(item, c);
    if (why) {
      leftOut.set(why, (leftOut.get(why) ?? 0) + 1);
      continue;
    }
    const s = signalsOf(item, c);
    const flags = flagsOf(item, s, c);
    const unconfirmed = flags.filter((f) => f.startsWith("unconfirmed:") || f === "hours_unknown" || f === "capacity_unknown" || (f === "price_unknown" && typeof ask.budgetMax === "number")).length;
    // What still touches a kept item is a warning: a warn, or a hide on an item with no area.
    const warn = advisoryFor(item, advisories, c);
    if (warn.length > 0) flags.push(...warn.map((x) => `advisory:${lc(x.areas[0] ?? "*")}`));
    const pick: EnginePick = {
      id: item.id,
      kind: item.kind,
      name: item.name,
      score: scoreOf(s, unconfirmed),
      reason: reasonOf(item, s, c),
      signals: s,
      flags: [...new Set(flags)].sort(),
      warnings: warn.map((x) => x.note),
      category: item.category,
    };
    if (item.area) pick.area = item.area;
    if (typeof item.pricePerHead === "number") pick.pricePerHead = item.pricePerHead;
    kept.push(pick);
    byIdTags.set(pick.id, item.tags ?? []);
  }
  kept.sort(byScore);

  // Asked areas first; with too few there, their neighbours. The rest of the city only when the
  // asked areas and their neighbours have nothing at all.
  let widened = false;
  let ordered = kept;
  if (asked.size > 0) {
    const tier = (p: EnginePick) => (asked.has(lc(p.area)) ? 0 : near.has(lc(p.area)) ? 1 : 2);
    const want = options.widenBelow ?? 3;
    const inArea = kept.filter((p) => tier(p) === 0);
    const nearby = kept.filter((p) => tier(p) === 1);
    ordered = inArea;
    if (ordered.length < want && nearby.length > 0) {
      widened = true;
      ordered = [...ordered, ...nearby];
    }
    if ((options.keepOtherAreas || ordered.length === 0) && kept.length > ordered.length) {
      widened = true;
      ordered = [...ordered, ...kept.filter((p) => !ordered.includes(p))];
    }
    const dropped = kept.length - ordered.length;
    if (dropped > 0) leftOut.set("area", (leftOut.get("area") ?? 0) + dropped);
  }

  // The asked words: when anything left matches one of them, only matches are picked. With no
  // match at all, the rest stand as the closest things.
  if (c.tags.length > 0) {
    const matches = (p: EnginePick) => (byIdTags.get(p.id) ?? []).some((t) => c.tags.includes(t));
    const matching = ordered.filter(matches);
    if (matching.length > 0 && matching.length < ordered.length) {
      leftOut.set("no_match", (leftOut.get("no_match") ?? 0) + ordered.length - matching.length);
      ordered = matching;
    }
  }

  // Surface rules: how many, and Tilly's area spread.
  const limit = typeof ask.limit === "number" && ask.limit >= 1 ? Math.floor(ask.limit) : SURFACE_LIMITS[ask.surface];
  const picks: EnginePick[] = [];
  const perArea = new Map<string, number>();
  for (const p of ordered) {
    if (picks.length >= limit) break;
    if (ask.surface === "tilly_suggest") {
      const k = lc(p.area);
      if (k && (perArea.get(k) ?? 0) >= 2) continue;
      perArea.set(k, (perArea.get(k) ?? 0) + 1);
    }
    picks.push(p);
  }

  // Advisory notes for the asked areas (or the whole city) at the asked time, hide or warn.
  const notes = new Set<string>();
  for (const a of advisories) {
    if (!dates.has(a.date)) continue;
    if (a.areas.includes("*") || asked.size === 0 || a.areas.some((x) => asked.has(lc(x)) || near.has(lc(x)))) notes.add(a.note);
  }
  for (const p of picks) for (const w of p.warnings) notes.add(w);

  const left: Record<string, number> = {};
  for (const k of [...leftOut.keys()].sort()) left[k] = leftOut.get(k)!;
  return { picks, leftOut: left, advisories: [...notes], widened };
}
