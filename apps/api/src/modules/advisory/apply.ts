/**
 * Area advisories on every suggestion path (docs/product/25-area-advisory.md, "Where it applies").
 * Each path hands its results here with the outing's time; this file reads the advisories fresh,
 * looks up each result's area, and drops ("hide") or notes ("warn") it.
 *
 * Failure rule: if the advisories or the areas cannot be read, suggestions still answer, unchanged,
 * and the failure is logged (`advisory.read_failed`, with the path). A broken read never empties a feed.
 */
import type { Deps } from "../../deps";
import { activeAt, addDays, applyAdvisories, decide, decideMoments, hiddenAreaMessage, labelled, momentsOf, nairobiDay, noteFor, otherAreas, overlapsDays, toNote, toPublic, whenStart, type Advisory, type Applied, type Decision, type When } from "./rules";
import { areasFor, cityAreas, readAdvisories } from "./store";

export type Kind = "place" | "event";

export interface Advice {
  /** Every advisory read (on now or coming), for the response lists. */
  advisories: Advisory[];
  /** The area of each `kind:id` asked about. */
  areas: Map<string, string | null>;
  /** False when the read failed: nothing is applied. */
  ok: boolean;
}

const EMPTY: Advice = { advisories: [], areas: new Map(), ok: true };

function earliest(times: Date[], now: Date): Date {
  return times.reduce((m, t) => (t.getTime() < m.getTime() ? t : m), now);
}

/**
 * Reads the advisories from the earliest outing day on, then (only when there are any) the areas
 * of the given places and events. One or two small queries per request; nothing cached.
 */
export async function advise(
  deps: Deps,
  where: string,
  targets: { kind: Kind; id: string; at: Date }[],
  opts: { now?: Date; cityId?: string } = {},
): Promise<Advice> {
  const now = opts.now ?? new Date();
  try {
    // A day before the earliest outing, so a moment just after midnight UTC still finds its Nairobi day.
    const fromDay = addDays(nairobiDay(earliest(targets.map((t) => t.at), now)), -1);
    const advisories = await readAdvisories(deps, { fromDay, cityId: opts.cityId });
    if (!advisories.length || !targets.length) return { ...EMPTY, advisories };
    const places = [...new Set(targets.filter((t) => t.kind === "place").map((t) => t.id))];
    const events = [...new Set(targets.filter((t) => t.kind === "event").map((t) => t.id))];
    return { advisories, areas: await areasFor(deps, places, events), ok: true };
  } catch (e) {
    deps.log.error("advisory.read_failed", { where, error: e instanceof Error ? e.message : String(e) });
    return { ...EMPTY, ok: false };
  }
}

/** Advice applied to one list. `ref` names each item's place or event; items with none are kept as they are. */
export function applyTo<T>(advice: Advice, items: readonly T[], ref: (item: T) => { kind: Kind; id: string; at: Date } | null): Applied<T> {
  return applyAdvisories(
    items,
    advice.advisories,
    (item) => {
      const r = ref(item);
      return r ? advice.areas.get(`${r.kind}:${r.id}`) : null;
    },
    (item) => ref(item)?.at ?? new Date(),
  );
}

/** One decision for one record. */
export function decisionFor(advice: Advice, kind: Kind, id: string, at: Date): Decision {
  return decide(advice.advisories, advice.areas.get(`${kind}:${id}`), at);
}

/** The advisories on at a moment, in a city (slug) when one is named, as the public shape. */
export function publicActive(advice: Advice, at: Date, citySlug?: string) {
  return activeAt(advice.advisories, at)
    .filter((a) => !citySlug || a.citySlug === citySlug)
    .map(toPublic);
}

/** The advisories on for any day of a range, as the public shape. */
export function publicOverlapping(advice: Advice, from: Date, to: Date) {
  const a = nairobiDay(from);
  const b = nairobiDay(to);
  return advice.advisories.filter((x) => overlapsDays(x, a, b)).map(toPublic);
}

// Ranked rows (search and feeds) ----------------------------------------------------------------

interface RankedLike {
  kind: string;
  id: string;
  flags: string[];
  display: Record<string, unknown>;
}

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const time = (v: unknown, fallback: Date) => {
  const t = typeof v === "string" ? new Date(v) : null;
  return t && !Number.isNaN(t.getTime()) ? t : fallback;
};

/**
 * The place or event a ranked row stands for: the row itself for places and events; the place a
 * take, visit or deal is about (its `display.place_id`). A list (collection) has none and is kept.
 * An event's outing is its own start.
 */
export function rankedRef(row: RankedLike, at: Date): { kind: Kind; id: string; at: Date } | null {
  if (row.kind === "place") return { kind: "place", id: row.id, at };
  if (row.kind === "event") return { kind: "event", id: row.id, at: time(row.display.starts_at, at) };
  const event = str(row.display.event_id);
  if (event) return { kind: "event", id: event, at: time(row.display.starts_at, at) };
  const place = str(row.display.place_id);
  return place ? { kind: "place", id: place, at } : null;
}

/** The flag a warned card carries; the message is in `display.advisory`. */
export const WARN_FLAG = "advisory:warn";

/**
 * Search and feed rows: hidden areas' rows go, warned rows get `advisory:warn` and `display.advisory`.
 * A page can come back shorter than asked; `hasMore` and the offsets are left as ranking gave them,
 * so the next page starts where it would have, and nothing is skipped or shown twice.
 */
export async function adviseRanked<R extends RankedLike>(deps: Deps, where: string, rows: R[], at: Date, citySlug?: string) {
  const ref = (r: R) => rankedRef(r, at);
  const advice = await advise(deps, where, rows.map(ref).filter((x): x is NonNullable<typeof x> => !!x));
  const applied = applyTo(advice, rows, ref);
  const out = applied.kept.map(({ item, note }) =>
    note ? { ...item, flags: [...item.flags, WARN_FLAG], display: { ...item.display, advisory: toNote(note) } } : item,
  );
  return { rows: out, hidden: applied.hidden, advisories: publicActive(advice, at, citySlug) };
}

// Event lists -----------------------------------------------------------------------------------

/**
 * The event list: each event on its own day; warned events carry `advisory`. With `cityId`, the
 * returned `advisories` are that city's only; which events go or are noted is the same either way.
 */
export async function adviseEvents<E extends { id: string; startsAt: string }>(deps: Deps, where: string, events: E[], range: { from: Date; to: Date }, cityId?: string) {
  const ref = (e: E) => ({ kind: "event" as const, id: e.id, at: new Date(e.startsAt) });
  const advice = await advise(deps, where, events.map(ref), { now: range.from });
  const applied = applyTo(advice, events, ref);
  return {
    events: applied.kept.map(({ item, note }) => (note ? { ...item, advisory: toNote(note) } : item)),
    hidden: applied.hidden,
    advisories: publicOverlapping({ ...advice, advisories: advice.advisories.filter((a) => !cityId || a.cityId === cityId) }, range.from, range.to),
  };
}

// Things to do -----------------------------------------------------------------------------------

/**
 * Rows that carry their own area (things to do): hidden areas' rows go, warned ones get `advisory`.
 * The area id is used here and not sent on.
 */
export async function adviseByArea<T extends { areaId: string | null }>(deps: Deps, where: string, items: T[], at: Date = new Date()) {
  let advisories: Advisory[];
  try {
    advisories = await readAdvisories(deps, { fromDay: addDays(nairobiDay(at), -1) });
  } catch (e) {
    deps.log.error("advisory.read_failed", { where, error: e instanceof Error ? e.message : String(e) });
    advisories = [];
  }
  return items.flatMap((item) => {
    const d = decide(advisories, item.areaId, at);
    if (d.action === "hide") return [];
    return [{ item, note: d.action === "warn" ? toNote(d.advisory) : undefined }];
  });
}

// Tilly (Ask, Tilly's picks, Let Tilly pick) -----------------------------------------------------

/** How far ahead a record the person named (a venue, a re-read card) is warned about: today and the next 7 days. */
export const NAMED_DAYS = 7;

/**
 * Tilly's records. With `at` (a suggestion for an outing): hidden areas' records go, warned ones
 * stay with the message as a notice. Without `at` (a record the person named, or a card read again):
 * nothing goes, and any advisory on its area from today for the next 7 days is added as a notice.
 * `notices` is the finder's own field: every notice becomes a caution on the option.
 */
export async function adviseTilly<T extends { id: string; notices?: string[] }>(deps: Deps, where: string, kind: Kind, items: T[], at: When | undefined, now: Date): Promise<T[]> {
  if (!items.length) return items;
  const advice = await advise(deps, where, items.map((i) => ({ kind, id: i.id, at: at ? whenStart(at) : now })), { now });
  if (!advice.advisories.length) return items;
  const withNote = (item: T, a: Advisory | undefined) => (a ? { ...item, notices: [...(item.notices ?? []), a.message] } : item);
  if (at) {
    const moments = momentsOf(at);
    const out: T[] = [];
    for (const i of items) {
      const d = decideMoments(advice.advisories, advice.areas.get(`${kind}:${i.id}`), moments);
      if (d.action !== "hide") out.push(withNote(i, d.action === "warn" ? d.advisory : undefined));
    }
    return out;
  }
  const from = nairobiDay(now);
  return items.map((i) => withNote(i, noteFor(advice.advisories, advice.areas.get(`${kind}:${i.id}`), from, addDays(from, NAMED_DAYS))));
}

/**
 * Events for a suggestion, each on its own start: hidden areas' events go; a warned area's events stay
 * with the staff message as a notice, whether or not the event has a venue (finding 4).
 */
export async function adviseTillyEvents<T extends { id: string; start: string; notices?: string[] }>(deps: Deps, where: string, items: T[]): Promise<T[]> {
  if (!items.length) return items;
  const ref = (e: T) => ({ kind: "event" as const, id: e.id, at: new Date(e.start) });
  const advice = await advise(deps, where, items.map(ref));
  return applyTo(advice, items, ref).kept.map(({ item, note }) => (note ? { ...item, notices: [...(item.notices ?? []), note.message] } : item));
}

/**
 * The version of the advisory set, for the finder's answer-cache key: the Nairobi day and every
 * advisory not lifted and not over. It changes when staff raise or lift one, and when a new day
 * begins. A failed read is logged and thrown: the finder then does not use or fill its cache.
 */
export async function advisoryVersion(deps: Deps, where: string, now: Date): Promise<string> {
  try {
    const today = nairobiDay(now);
    const list = await readAdvisories(deps, { fromDay: addDays(today, -1) });
    return `${today}|${list.map((a) => a.id).sort().join(",")}`;
  } catch (e) {
    deps.log.error("advisory.read_failed", { where, error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}

/** What the finder asks about one option (ps30 fix 1): a record by id, or a live find by its area. */
export interface OptionTarget {
  refId: string;
  origin: "database" | "live";
  kind: "place" | "event";
  /** The area's name (a live find has no id). */
  area?: string;
  startsAt?: string;
}

/**
 * Is the option left out for the outing's days, and which notice does it carry? Records are judged
 * by their own area (places over the window's days, an event on its own start); a live find by the
 * area name its page gave, through `areaIdOf`. A failed read lets it through and is logged.
 */
export async function optionAdvice(
  deps: Deps,
  where: string,
  t: OptionTarget,
  when: { from: Date; to: Date },
  areaIdOf: (name: string) => Promise<string | undefined>,
): Promise<{ allowed: boolean; notices: string[] }> {
  const pass = { allowed: true, notices: [] as string[] };
  const own = t.origin === "database" && !t.refId.startsWith("live:");
  const at = t.kind === "event" && t.startsAt && !Number.isNaN(new Date(t.startsAt).getTime()) ? new Date(t.startsAt) : undefined;
  const moments = at ? [at] : momentsOf(when);
  try {
    let advice: Advice;
    let areaId: string | null | undefined;
    if (own) {
      advice = await advise(deps, where, [{ kind: t.kind, id: t.refId, at: moments[0]! }]);
      areaId = advice.areas.get(`${t.kind}:${t.refId}`);
    } else {
      areaId = t.area ? await areaIdOf(t.area) : undefined;
      if (!areaId) return pass;
      advice = { advisories: await readAdvisories(deps, { fromDay: addDays(nairobiDay(moments[0]!), -1) }), areas: new Map(), ok: true };
    }
    if (!advice.ok || !advice.advisories.length) return pass;
    const d = decideMoments(advice.advisories, areaId, moments);
    if (d.action === "hide") return { allowed: false, notices: [] };
    return { allowed: true, notices: d.action === "warn" ? [d.advisory.message] : [] };
  } catch (e) {
    deps.log.error("advisory.read_failed", { where, error: e instanceof Error ? e.message : String(e) });
    return pass;
  }
}

export interface HiddenArea {
  advisory: Advisory;
  /** What Tilly says: why, and other areas. */
  sentence: string;
  /** The short line each "closest" card carries ("CBD: <message>"). */
  reason: string;
  others: string[];
}

/**
 * When a person names areas and every one of them is hidden at the outing's time: the reason and
 * up to three other areas of the same city that are not hidden. Undefined otherwise, or when the
 * read fails (then the search runs as usual and simply finds nothing in a hidden area).
 */
export async function hiddenAreas(deps: Deps, where: string, areaIds: string[], when: When): Promise<HiddenArea | undefined> {
  if (!areaIds.length) return undefined;
  const moments = momentsOf(when);
  const at = moments[0]!;
  try {
    const list = await readAdvisories(deps, { fromDay: addDays(nairobiDay(at), -1), toDay: addDays(nairobiDay(moments[moments.length - 1]!), 1) });
    // Hidden on every day the window covers; hidden on only some days, the search runs and notes the message.
    const hits = areaIds.map((id) => decideMoments(list, id, moments));
    if (!hits.every((d) => d.action === "hide")) return undefined;
    const advisory = (hits[0] as Extract<Decision, { action: "hide" }>).advisory;
    const areas = (await cityAreas(deps, advisory.areaId)).filter((a) => !areaIds.includes(a.id));
    const others = otherAreas(areas, list, advisory.areaId, at);
    const full = hiddenAreaMessage(advisory, others);
    // The finder's sentence holds 200 characters: the staff message alone (never cut) when both do not fit.
    return { advisory, sentence: full.length <= 200 ? full : advisory.message, reason: labelled(advisory), others };
  } catch (e) {
    deps.log.error("advisory.read_failed", { where, error: e instanceof Error ? e.message : String(e) });
    return undefined;
  }
}

/**
 * Plan candidates (Tilly's picks, Let Tilly pick), all at the plan's outing time: hidden areas'
 * places go; a warned place's message is returned by id, for the pick's flags and words.
 */
export async function advisePlanPlaces<T extends { id: string }>(deps: Deps, where: string, rows: T[], at: Date): Promise<{ rows: T[]; warn: Map<string, string> }> {
  const ref = (r: T) => ({ kind: "place" as const, id: r.id, at });
  const applied = applyTo(await advise(deps, where, rows.map(ref)), rows, ref);
  return { rows: applied.kept.map((k) => k.item), warn: new Map(applied.kept.filter((k) => k.note).map((k) => [k.item.id, k.note!.message])) };
}

/** Is this place's area hidden at the outing's time? A failed read answers no (and is logged). */
export async function placeHiddenAt(deps: Deps, where: string, placeId: string, at: Date): Promise<boolean> {
  const advice = await advise(deps, where, [{ kind: "place", id: placeId, at }]);
  return decisionFor(advice, "place", placeId, at).action === "hide";
}
