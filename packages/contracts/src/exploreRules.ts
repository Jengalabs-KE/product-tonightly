// Explore data rules (pb3b), shared by web and phone. Pure functions, no clock of their own.
// Rules: counts round down; a place not checked for over 7 days is stale ("Usually open", amber date);
// distances show only after location is allowed; offline rows never claim an open status.

import { STALE_LIMITS, dayMonth, isPlaceStale } from "./data-dates";

/** The place stale limit, from the one shared rule (data-rules, pu1). */
export const STALE_AFTER_DAYS = STALE_LIMITS.placeMs / 86_400_000;

/** Counts are rounded down to a ten once they reach 30 ("30+"); small counts stay exact. Never rounds up. */
export function countLabel(n: number): string {
  const c = Math.max(0, Math.floor(n));
  return c >= 30 ? `${Math.floor(c / 10) * 10}+` : String(c);
}

export function isStale(checkedAt: string | null | undefined, now: Date): boolean {
  if (!checkedAt || Number.isNaN(Date.parse(checkedAt))) return true;
  return isPlaceStale(checkedAt, now);
}

/** "8 Dec", in Nairobi time, from the shared rule. */
const shortDate = dayMonth;
export function checkedLabel(checkedAt: string | null | undefined): string {
  return checkedAt && !Number.isNaN(Date.parse(checkedAt)) ? `Checked ${shortDate(checkedAt)}` : "Not checked yet";
}

export type OpenTone = "open" | "stale" | "unknown";
export type OpenLine = { text: string; tone: OpenTone };
/** The open status line. A stale place says "Usually open till …", never "Open". */
export function openLine(p: { openUntil: string | null; checkedAt: string | null }, now: Date): OpenLine {
  if (!p.openUntil) return { text: "Hours not known", tone: "unknown" };
  if (isStale(p.checkedAt, now)) return { text: `Usually open till ${p.openUntil}`, tone: "stale" };
  return { text: `Open till ${p.openUntil}`, tone: "open" };
}

/** The area until location is allowed; then the distance. */
export function distanceLabel(p: { area: string; distanceM: number | null }, locationAllowed: boolean): string {
  if (!locationAllowed || p.distanceM == null) return p.area;
  return Math.round(p.distanceM / 10) * 10 < 1000 ? `${Math.round(p.distanceM / 10) * 10} m` : `${Math.max(1, Math.floor(p.distanceM / 100) / 10).toFixed(1)} km`;
}

export type ExplorePlace = {
  id: string; name: string; kind: string; area: string; price: string | null; match: number; reason: string | null;
  openUntil: string | null; checkedAt: string | null; distanceM: number | null;
};
export type RowLines = { meta: string; status: OpenLine; checked: string; checkedStale: boolean };
export function rowLines(p: ExplorePlace, now: Date, locationAllowed: boolean): RowLines {
  return {
    meta: [p.kind, distanceLabel(p, locationAllowed), p.price].filter(Boolean).join(" · "),
    status: openLine(p, now),
    checked: checkedLabel(p.checkedAt),
    checkedStale: isStale(p.checkedAt, now),
  };
}

export type SavedPlace = { id: string; name: string; kind: string; area: string; checkedAt: string | null };
/** A saved row for offline: where and when it was saved, and no open status. */
export function offlineRow(p: SavedPlace, savedAt: string): { id: string; name: string; meta: string; status: string } {
  return { id: p.id, name: p.name, meta: `${p.kind} · ${p.area}`, status: `Saved at ${savedAt} · ${checkedLabel(p.checkedAt).replace("Checked", "checked")}` };
}

export type AreaCount = { area: string; matches: number };
/** On an empty result: the other area with the most matches, from data. Null when none has any. */
export function areaPointer(areas: readonly AreaCount[], current: string, what: string | null = "live music"): { area: string; matches: number; text: string } | null {
  const best = areas.filter((a) => a.area !== current && a.matches > 0).sort((a, b) => b.matches - a.matches)[0];
  if (!best) return null;
  return { ...best, text: `${best.area} has ${best.matches} ${best.matches === 1 ? "place" : "places"}${what ? ` with ${what}` : ""} open now.` };
}

/** The vibe chips find a place by its kind or its reason line; the rest only change how the list reads. */
const VIBE_WORDS: Record<string, string[]> = {
  "Live music": ["live music", "band", "jazz"], Rooftop: ["rooftop"], Chill: ["chill", "quiet", "garden"], Dates: ["date"], "Big groups": ["group"], Choma: ["choma"],
};
export function matchesChips(p: Pick<ExplorePlace, "kind" | "reason" | "openUntil">, chips: readonly string[]): boolean {
  const hay = `${p.kind} ${p.reason ?? ""}`.toLowerCase();
  return chips.every((c) => (c === "Open now" || c === "Tonight" ? p.openUntil !== null : VIBE_WORDS[c] ? VIBE_WORDS[c]!.some((w) => hay.includes(w)) : true));
}
/** The words the pointer uses for the chips that are on: "live music", "rooftop", or none. */
export function chipWords(chips: readonly string[]): string | null {
  const v = chips.filter((c) => VIBE_WORDS[c]).map((c) => c.toLowerCase());
  return v.length ? v.join(" and ") : null;
}

// Search (reskin only): what a made-up search returns, so both apps draw the same screens. The real search
// stays as it is; this reads the fixture.
import { EXPLORE_PLACES, EXPLORE_ALSO, EXPLORE_EVERYDAY, EXPLORE_EVENTS, type ExploreEvent } from "./exploreFixture";

/** "Today 9:00 pm" or "Sun 20 Dec, 11:00 am", in Nairobi time. */
export function eventWhen(e: ExploreEvent, now: Date): string {
  const tz = "Africa/Nairobi";
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
  const at = new Date(e.startsAt);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", minute: "2-digit", hourCycle: "h12" }).format(at).replace(/\s?(am|pm)/i, (m) => ` ${m.trim().toLowerCase()}`);
  if (day(at) === day(now)) return `Today ${time}`;
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(at).replace(",", "");
  return `${date}, ${time}`;
}

/** T25: an event leaves Explore at its start time (until Nilay answers Question 5 otherwise). */
export function liveEvents(now: Date, shelf?: ExploreEvent["shelf"]): ExploreEvent[] {
  return EXPLORE_EVENTS.filter((e) => new Date(e.startsAt).getTime() > now.getTime() && (!shelf || e.shelf === shelf));
}
export type ExploreSearchResult = {
  /** Words the search understood, drawn as removable "Looking for" chips. */
  looking: string[];
  /** Words it did not match. */
  unmatched: string[];
  places: ExplorePlace[];
  also: Array<{ kind: "Dish" | "Collection" | "Event"; title: string }>;
  total: number;
};
const LOOKING: Record<string, string> = { "live music": "Live music", jazz: "Live music", rooftop: "Rooftop", choma: "Choma", chill: "Chill", "open now": "Open now" };
export function searchExplore(q: string, opts: { everyday?: boolean } = {}): ExploreSearchResult {
  const pool = opts.everyday ? [...EXPLORE_PLACES, ...EXPLORE_EVERYDAY] : EXPLORE_PLACES;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const looking = [...new Set(words.flatMap((w, i) => [LOOKING[w], LOOKING[`${w} ${words[i + 1] ?? ""}`]].filter((x): x is string => !!x)))];
  const unmatched = words.filter((w) => !Object.keys(LOOKING).some((k) => k.split(" ").includes(w)) && !pool.some((p) => `${p.name} ${p.kind} ${p.area}`.toLowerCase().includes(w)) && !EXPLORE_ALSO.some((a) => a.title.toLowerCase().includes(w)));
  const places = pool.filter((p) => matchesChips(p, looking) && words.every((w) => `${p.name} ${p.kind} ${p.area} ${p.reason ?? ""}`.toLowerCase().includes(w) || Object.keys(LOOKING).some((k) => k.split(" ").includes(w))));
  const also = EXPLORE_ALSO.filter((a) => words.some((w) => a.title.toLowerCase().includes(w)));
  return { looking, unmatched, places, also, total: places.length + also.length };
}

/** The search text without the words behind one "Looking for" chip. */
export function withoutLooking(q: string, chip: string): string {
  const words = q.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (searchExplore(w).looking.includes(chip)) continue;
    if (words[i + 1] && searchExplore(`${w} ${words[i + 1]}`).looking.includes(chip)) { i++; continue; }
    out.push(w);
  }
  return out.join(" ");
}
