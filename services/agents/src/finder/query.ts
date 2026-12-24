/**
 * The structured query Tilly makes from a request, and date-window resolution.
 * The model fills the schema; code resolves dates against the clock so
 * "this Friday" never depends on the model's sense of time.
 */
import { z } from 'zod';
import { CATEGORIES, THING_KINDS } from '../types.js';
import { DAY, WEEKDAYS, fromLocal, localParts, type CityTime } from '../util/clock.js';
import {
  EXPLORE_KINDS,
  EXPLORE_TIME,
  ExploreRequestSchema,
  cityDateOf,
  exploreWindow,
  isNightPart,
  nextWeekdayDate,
  slugOf,
  type DayPart,
  type ExploreKind,
  type ExploreRequest,
  type ExploreRequestInput,
  type ExploreWindow,
  type ExploreWindowName,
} from './explore.js';

export const INTENTS = ['venue', 'food', 'event', 'deal', 'getaway', 'business_event'] as const;
export type Intent = (typeof INTENTS)[number];

export const WhenSchema = z.object({
  kind: z.enum(['now', 'tonight', 'today', 'tomorrow', 'weekday', 'this_weekend', 'next_week', 'this_month', 'date', 'any']),
  weekday: z.enum(WEEKDAYS).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  /** With kind `date` and no `date`: that many days after today in the city ("kesho kutwa" is 2). */
  daysAhead: z.number().int().min(1).max(14).optional(),
  /**
   * The Explore day parts (morning, afternoon, sundowner, evening, late), plus four everyday words
   * that map onto them: day (morning and afternoon), brunch (morning and afternoon), lunch
   * (afternoon) and night (sundowner, evening and late). See `dayPartsOf`.
   */
  partOfDay: z.enum(['morning', 'brunch', 'lunch', 'afternoon', 'sundowner', 'evening', 'night', 'late', 'day']).optional(),
});
export type When = z.infer<typeof WhenSchema>;

/** What an Ask's own words say about who and where it suits. The Explore request's filters, minus price and group size. */
export const AskFiltersSchema = z
  .object({
    kids: z.boolean().optional(),
    setting: z.enum(['indoor', 'outdoor']).optional(),
    free: z.boolean().optional(),
  })
  .strict();
export type AskFilters = z.infer<typeof AskFiltersSchema>;

export const StructuredQuerySchema = z
  .object({
    topic: z.enum(['going_out', 'off_topic', 'unsafe']),
    intent: z.enum(INTENTS).optional(),
    categories: z.array(z.enum(CATEGORIES)).default([]),
    tags: z.array(z.string().regex(/^[a-z0-9_]+$/)).max(6).default([]),
    venueName: z.string().max(80).optional(),
    area: z.string().max(40).optional(),
    near: z.boolean().default(true),
    when: WhenSchema.optional(),
    budgetMaxKes: z.number().int().positive().max(1_000_000).optional(),
    partySize: z.number().int().positive().max(500).optional(),
    diet: z.array(z.enum(['vegetarian', 'vegan', 'halal', 'gluten_free', 'kosher'])).default([]),
    /** Allergies named in the Ask ("nut allergy"): hard limits, never guessed safe (G4). */
    allergies: z.array(z.string().regex(/^[a-z]+$/).max(20)).max(8).default([]),
    /** The Ask says they do not drink. */
    noAlcohol: z.boolean().default(false),
    /** An age under 18 typed into the Ask ("I'm 17"). */
    ageYears: z.number().int().min(0).max(120).optional(),
    forGroup: z.boolean().default(false),
    /** Which kinds the Ask wants (place, event, activity). Absent or empty: worked out from the intent. */
    kinds: z.array(z.enum(EXPLORE_KINDS)).max(EXPLORE_KINDS.length).optional(),
    /** Thing-to-do kinds the Ask names ("museum" is sights and culture). */
    thingKinds: z.array(z.enum(THING_KINDS)).max(4).optional(),
    /** What the Ask refuses ("no bars", "not sushi"): categories, tags and "events". Read by rules, whoever parsed; nothing of these is shown. */
    avoid: z.array(z.string().regex(/^[a-z0-9_]+$/).max(40)).max(12).optional(),
    /** "With kids", outdoors or indoors, free. */
    filters: AskFiltersSchema.optional(),
    /** "Near me": the person's own spot, not a named area. */
    nearMe: z.boolean().optional(),
    language: z.enum(['en', 'sw', 'sheng', 'mixed']).default('en'),
    clarify: z
      .object({ question: z.string().max(120), options: z.array(z.string().max(30)).min(2).max(5) })
      .optional(),
  })
  .strict();
export type StructuredQuery = z.infer<typeof StructuredQuerySchema>;

export interface Window {
  from: Date;
  to: Date;
  /** Windows longer than a week skip the opening-hours check. */
  checkHours: boolean;
  label: string;
  /** The Explore window this came from (now, today, tonight, tomorrow, a day, the weekend). */
  explore?: ExploreWindow;
}

/** The Explore day parts each part-of-day word stands for. */
const DAY_PARTS_OF: Record<NonNullable<When['partOfDay']>, DayPart[]> = {
  morning: ['morning'],
  brunch: ['morning', 'afternoon'],
  lunch: ['afternoon'],
  afternoon: ['afternoon'],
  day: ['morning', 'afternoon'],
  sundowner: ['sundowner'],
  evening: ['evening'],
  late: ['late'],
  night: ['sundowner', 'evening', 'late'],
};

export function dayPartsOf(part: When['partOfDay']): DayPart[] {
  return part ? DAY_PARTS_OF[part] : [];
}

function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const wd = WEEKDAYS[new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay()]!;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${wd[0]!.toUpperCase()}${wd.slice(1, 3)} ${d} ${months[m! - 1]}`;
}

function daysAfter(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
}

/**
 * An Ask's "when" as an Explore window, a date and day parts. Undefined when the Ask names no time,
 * or one Explore has no window for (next week, this month).
 *
 * Day parts that cover their whole window are left out ("tonight" plus "night" is just tonight), and
 * "today" with a night part is tonight ("leo jioni").
 */
export function exploreWhen(when: When | undefined, now: Date, tz: CityTime): { window: ExploreWindowName; date?: string; dayParts?: DayPart[] } | undefined {
  const parts = dayPartsOf(when?.partOfDay);
  const day = parts.filter((p) => !isNightPart(p));
  const night = parts.filter(isNightPart);
  const some = (ps: DayPart[], all: number) => (ps.length && ps.length < all ? ps : undefined);
  switch (when?.kind) {
    case 'now':
      return { window: 'now' };
    case 'tonight':
      return { window: 'tonight', dayParts: some(night, 3) };
    case 'today':
      return night.length && !day.length ? { window: 'tonight', dayParts: some(night, 3) } : { window: 'today', dayParts: some(day, 2) };
    case 'tomorrow':
      return { window: 'tomorrow', dayParts: some(parts, 5) };
    case 'weekday': {
      const spec = { window: 'day' as const, date: nextWeekdayDate(WEEKDAYS.indexOf(when.weekday ?? 'saturday'), now, tz), dayParts: some(parts, 5) };
      // "Thursday morning" asked on Thursday afternoon is next Thursday's.
      if (spec.dayParts && exploreWindow(spec, now, tz).end.getTime() <= now.getTime()) {
        const [y, m, d] = spec.date.split('-').map(Number);
        spec.date = new Date(Date.UTC(y!, m! - 1, d! + 7)).toISOString().slice(0, 10);
      }
      return spec;
    }
    case 'date':
      return { window: 'day', date: when.date ?? daysAfter(cityDateOf(now, tz), when.daysAhead ?? 0), dayParts: some(parts, 5) };
    case 'this_weekend':
      return { window: 'weekend', dayParts: some(parts, 5) };
    default:
      return undefined;
  }
}

/**
 * Resolves the query's "when" to a concrete window in the city's local time.
 *
 * Now, today, tonight, tomorrow, a weekday or date and this weekend get their start and end from the
 * Explore windows (finder/explore.ts), so Ask's "tonight" is Explore's: 17:00 to 05:00.
 */
export function resolveWindow(when: When | undefined, now: Date, tz: CityTime): Window {
  const spec = exploreWhen(when, now, tz);
  if (spec) {
    const ew = exploreWindow(spec, now, tz);
    const label = ew.window === 'day' ? `on ${dayLabel(ew.date)}` : ew.window === 'weekend' ? 'this weekend' : ew.window;
    return { from: ew.start, to: ew.end, checkHours: true, label, explore: ew };
  }
  const p = localParts(now, tz);
  switch (when?.kind) {
    case 'next_week': {
      const toMon = ((1 - p.weekday + 7) % 7) || 7;
      const mon = fromLocal(tz, p.year, p.month, p.day + toMon);
      return { from: mon, to: fromLocal(tz, p.year, p.month, p.day + toMon + 7), checkHours: false, label: 'next week' };
    }
    case 'this_month':
      return { from: now, to: fromLocal(tz, p.year, p.month + 1, 1), checkHours: false, label: 'this month' };
    default:
      return { from: now, to: new Date(now.getTime() + 30 * DAY), checkHours: false, label: '' };
  }
}

// ---------- the Explore request ----------

/** What the caller adds to the parse: the city, the Plan, and the areas "near X" stands for. */
export interface ExploreAsk {
  city?: string;
  /** Picks for a Plan: no one person's taste and no personal reason. */
  planId?: string;
  /** The named area with its neighbours, when the Ask said "near". Defaults to the named area alone. */
  areas?: string[];
  limit?: number;
}

/** Tags and categories that a filter already says ("with kids" is `filters.kids`, not a category). */
const SAID_BY_KIDS = new Set(['kids', 'family']);

/** The kinds an Ask wants: its own, else from the intent, else all three. */
export function kindsOf(q: Pick<StructuredQuery, 'kinds' | 'intent'>): ExploreKind[] {
  if (q.kinds?.length) return EXPLORE_KINDS.filter((k) => q.kinds!.includes(k));
  if (q.intent === 'event' || q.intent === 'business_event') return ['event'];
  if (q.intent) return ['place'];
  return [...EXPLORE_KINDS];
}

/**
 * A parsed Ask as the one Explore request (`source: tilly`, at most 8 cards, for me or for the Plan).
 *
 * Nothing the person typed goes in: only windows, dates, numbers, yes or no, and words from our own
 * lists (areas, categories, tags). An Ask that names no time gets the request's default, `now`.
 * "Today" asked after 17:00 is sent as `tonight`.
 */
export function toExploreRequest(q: StructuredQuery, now: Date, tz: CityTime, o: ExploreAsk = {}): ExploreRequest {
  const ew = exploreWindow(exploreWhen(q.when, now, tz) ?? { window: 'now' }, now, tz);
  const kids = q.filters?.kids === true;
  const areas = [...new Set((o.areas ?? (q.area ? [q.area] : [])).map(slugOf).filter(Boolean))].slice(0, 12);
  const categories = [...q.categories, ...(q.thingKinds ?? []), ...q.tags]
    .filter((c) => !(kids && SAID_BY_KIDS.has(c)))
    .filter((c) => /^[a-z0-9_]{1,40}$/.test(c));
  const filters: NonNullable<ExploreRequestInput['filters']> = {};
  if (q.budgetMaxKes !== undefined) filters.pricePerHeadMax = q.budgetMaxKes;
  if (q.partySize !== undefined) filters.groupSize = q.partySize;
  if (q.ageYears !== undefined) filters.minAge = q.ageYears;
  if (kids) filters.kids = true;
  if (q.filters?.setting) filters.setting = q.filters.setting;
  if (q.filters?.free) filters.free = true;
  const input: ExploreRequestInput = {
    city: slugOf(o.city ?? 'nairobi') || 'nairobi',
    window: ew.window,
    date: ew.window === 'day' ? ew.date : undefined,
    dayParts: ew.dayParts.length ? ew.dayParts : undefined,
    where: q.nearMe && !areas.length ? 'near_me' : areas.length ? { areas } : 'city',
    kinds: kindsOf(q),
    categories: [...new Set(categories)].slice(0, 12),
    filters,
    for: o.planId ? { plan: o.planId } : 'me',
    limit: Math.min(o.limit ?? EXPLORE_TIME.limits.tilly, EXPLORE_TIME.limits.tilly),
    source: 'tilly',
  };
  return ExploreRequestSchema.parse(input);
}
