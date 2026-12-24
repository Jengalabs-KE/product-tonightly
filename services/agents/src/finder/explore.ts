/**
 * The one Explore request, its reply, and what each time window means in city time.
 *
 * Tilly turns an Ask into this request by rules (finder/query.ts, `toExploreRequest`) and answers it
 * through one tool, `find_things` (tools/interfaces.ts, `ThingsSearch`). The request carries no free
 * text: every field is a number, a yes or no, a date, or a word from a closed list, and both schemas
 * are strict, so the words a person typed cannot ride along.
 *
 * Every hour that gives a window its meaning is in `EXPLORE_TIME` below and nowhere else. It is
 * shaped like the `explore.time` setting, so the database row can replace it later (plan row pex24).
 */
import { z } from 'zod';
import type { OpeningHours, Place, SourceLink, ThingToDo, TonightEvent } from '../types.js';
import { DAY, MINUTE, WEEKDAYS, fromLocal, hhmm, isoWithOffset, localParts, type CityTime } from '../util/clock.js';

export const EXPLORE_WINDOWS = ['now', 'today', 'tonight', 'tomorrow', 'day', 'weekend'] as const;
export type ExploreWindowName = (typeof EXPLORE_WINDOWS)[number];

export const DAY_PARTS = ['morning', 'afternoon', 'sundowner', 'evening', 'late'] as const;
export type DayPart = (typeof DAY_PARTS)[number];

export const EXPLORE_KINDS = ['place', 'event', 'activity'] as const;
export type ExploreKind = (typeof EXPLORE_KINDS)[number];

export const EXPLORE_SOURCES = ['explore', 'today', 'web', 'tilly', 'plan'] as const;

/**
 * The `explore.time` setting. Times are city time. A "to" at or before its "from" is the next day
 * ("late" runs 23:00 to 05:00 the next morning).
 */
export const EXPLORE_TIME = {
  /** The city day starts here: at 01:00 on Sunday it is still Saturday night. */
  cityDayStartsAt: '05:00',
  dayParts: {
    morning: { from: '06:00', to: '12:00' },
    afternoon: { from: '12:00', to: '17:00' },
    sundowner: { from: '17:00', to: '19:00' },
    evening: { from: '19:00', to: '23:00' },
    late: { from: '23:00', to: '05:00' },
  },
  /** The two halves of a day: "today" is the day half, "tonight" the night half. */
  day: { from: '06:00', to: '17:00' },
  night: { from: '17:00', to: '05:00' },
  /** "Now": open or on now, or starting within this many minutes. */
  nowAheadMinutes: 120,
  /** Friday 17:00 to Sunday 24:00. Weekdays count from Sunday = 0. */
  weekend: { fromWeekday: 5, from: '17:00', days: 2, to: '24:00' },
  limits: { explore: 20, tilly: 8, max: 40 },
} as const;

// ---------- the request ----------

const slug = z.string().regex(/^[a-z0-9_]{1,40}$/);

/** "Upper Hill" to "upper_hill": the form areas, cities and categories take in the request. */
export function slugOf(s: string): string {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
}
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const ExploreFiltersSchema = z
  .object({
    pricePerHeadMax: z.number().int().positive().max(1_000_000).optional(),
    free: z.boolean().optional(),
    groupSize: z.number().int().positive().max(500).optional(),
    kids: z.boolean().optional(),
    /** The youngest person's age: things with a higher age limit are left out. */
    minAge: z.number().int().min(0).max(120).optional(),
    setting: z.enum(['indoor', 'outdoor']).optional(),
    bookable: z.boolean().optional(),
  })
  .strict();
export type ExploreFilters = z.infer<typeof ExploreFiltersSchema>;

export const ExploreWhereSchema = z.union([
  z.enum(['near_me', 'city']),
  z.object({ areas: z.array(slug).min(1).max(12) }).strict(),
  z.object({ point: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict(), radiusM: z.number().int().positive().max(50_000) }).strict(),
]);
export type ExploreWhere = z.infer<typeof ExploreWhereSchema>;

export const ExploreForSchema = z.union([z.literal('me'), z.object({ plan: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) }).strict()]);

export const ExploreRequestSchema = z
  .object({
    city: slug.default('nairobi'),
    window: z.enum(EXPLORE_WINDOWS).default('now'),
    /** Only with `window: day`: the city date. */
    date: ymd.optional(),
    /** Narrows the window to these day parts. Absent = all in the window. */
    dayParts: z.array(z.enum(DAY_PARTS)).min(1).max(DAY_PARTS.length).optional(),
    where: ExploreWhereSchema.default('city'),
    kinds: z.array(z.enum(EXPLORE_KINDS)).min(1).max(EXPLORE_KINDS.length).default([...EXPLORE_KINDS]),
    /** Category, thing-to-do kind and tag slugs. Words from our own lists, never the person's. */
    categories: z.array(slug).max(12).default([]),
    filters: ExploreFiltersSchema.default({}),
    for: ExploreForSchema.default('me'),
    /** 20 for Explore, 8 for Tilly, at most 40. */
    limit: z.number().int().min(1).max(EXPLORE_TIME.limits.max).optional(),
    cursor: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/).optional(),
    /** Who asked. Used for counts only, never for the order. */
    source: z.enum(EXPLORE_SOURCES).default('explore'),
  })
  .strict()
  .superRefine((r, ctx) => {
    if (r.window === 'day' && !r.date) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['date'], message: 'window "day" needs a date' });
    if (r.window !== 'day' && r.date) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['date'], message: 'a date goes only with window "day"' });
    if (r.source === 'tilly' && r.limit !== undefined && r.limit > EXPLORE_TIME.limits.tilly) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['limit'], message: `Tilly asks for at most ${EXPLORE_TIME.limits.tilly}` });
    }
  });
export type ExploreRequest = z.infer<typeof ExploreRequestSchema>;
export type ExploreRequestInput = z.input<typeof ExploreRequestSchema>;

/** How many cards the request may get back: its own limit, else 8 for Tilly and 20 for everyone else. */
export function limitOf(r: Pick<ExploreRequest, 'limit' | 'source'>): number {
  const top = r.source === 'tilly' ? EXPLORE_TIME.limits.tilly : EXPLORE_TIME.limits.max;
  return Math.min(r.limit ?? (r.source === 'tilly' ? EXPLORE_TIME.limits.tilly : EXPLORE_TIME.limits.explore), top);
}

// ---------- the reply ----------

export const ExploreSourceSchema = z.object({ name: z.string().min(1).max(80), link: z.string().min(1).max(500), checkedAt: z.string().min(10).max(40), seenOnly: z.boolean().optional() }).strict();
export type ExploreSource = z.infer<typeof ExploreSourceSchema>;

export const ExploreActionSchema = z.object({ kind: z.enum(['plan_this', 'book', 'request_table', 'message_venue', 'call_yourself', 'tickets', 'directions', 'save']), url: z.string().max(500).optional() }).strict();

export const ExploreCardSchema = z
  .object({
    kind: z.enum(EXPLORE_KINDS),
    id: z.string().min(1).max(80),
    title: z.string().min(1).max(160),
    subtitle: z.string().max(160).optional(),
    category: slug.optional(),
    area: z.string().max(80).optional(),
    /** "Starts 20:00", "Open till 23:00", "About 2 hours". */
    timeLine: z.string().max(80).optional(),
    dayParts: z.array(z.enum(DAY_PARTS)),
    /** Per person or per ticket. Absent = price not listed. */
    price: z.object({ amount: z.number().int().min(0), currency: z.string().length(3), free: z.boolean() }).strict().optional(),
    booking: z.enum(['none', 'walk_in', 'request', 'partner', 'call', 'tickets']).optional(),
    trust: z.enum(['Verified', 'Found', 'Unconfirmed']),
    /** Where the facts came from. A card with none is dropped before sending. */
    sources: z.array(ExploreSourceSchema),
    flags: z.array(z.string().max(120)).default([]),
    /** A short label ("Busy tonight"), never a number. */
    buzz: z.string().max(60).optional(),
    /** Why this fits one person. Built by plan row pex34; empty until then, and always empty for a Plan. */
    reasons: z.array(z.object({ code: slug, sentence: z.string().max(200) }).strict()).default([]),
    actions: z.array(ExploreActionSchema).default([]),
  })
  .strict();
export type ExploreCard = z.infer<typeof ExploreCardSchema>;

export const ExploreReplySchema = z
  .object({
    window: z.object({ start: z.string(), end: z.string(), timeZone: z.string(), label: z.string() }).strict(),
    personalised: z.boolean(),
    where: ExploreWhereSchema,
    cards: z.array(ExploreCardSchema),
    /** How many things were left out, by reason ("no_source", "over_budget"). Counts only. */
    leftOut: z.record(slug, z.number().int().min(0)),
    /** Only with no cards: the closest things and the sentence to show. */
    empty: z
      .object({
        closest: z.array(ExploreCardSchema),
        sentence: z.string().max(200),
        /** Set when the named area is left out by staff (an area advisory): the router then goes no further, web included. */
        reason: z.literal('area_advisory').optional(),
      })
      .strict()
      .optional(),
    nextCursor: z.string().optional(),
  })
  .strict();
export type ExploreReply = z.infer<typeof ExploreReplySchema>;

/** A card with no source never reaches an answer. */
export function withSources<T extends { sources: unknown[] }>(cards: T[]): { kept: T[]; dropped: number } {
  const kept = cards.filter((c) => Array.isArray(c.sources) && c.sources.length > 0);
  return { kept, dropped: cards.length - kept.length };
}

// ---------- windows ----------

interface Ymd {
  year: number;
  month: number; // 0-based
  day: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n: number) => String(n).padStart(2, '0');
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** Minutes after the city date's midnight for a bound; an end at or before its start is the next day. */
function bound(b: { from: string; to: string }): [number, number] {
  const from = hhmm(b.from);
  let to = hhmm(b.to);
  if (to <= from) to += 24 * 60;
  return [from, to];
}

const DAY_START = hhmm(EXPLORE_TIME.cityDayStartsAt);
const DAY_HALF = bound(EXPLORE_TIME.day);
const NIGHT_HALF = bound(EXPLORE_TIME.night);
const PART_BOUNDS = Object.fromEntries(DAY_PARTS.map((p) => [p, bound(EXPLORE_TIME.dayParts[p])])) as Record<DayPart, [number, number]>;
const NIGHT_PARTS: DayPart[] = DAY_PARTS.filter((p) => PART_BOUNDS[p][0] >= NIGHT_HALF[0]);

/** True for sundowner, evening and late: the parts that belong to the night half. */
export function isNightPart(p: DayPart): boolean {
  return NIGHT_PARTS.includes(p);
}

function addDays(d: Ymd, n: number): Ymd {
  const t = new Date(Date.UTC(d.year, d.month, d.day + n));
  return { year: t.getUTCFullYear(), month: t.getUTCMonth(), day: t.getUTCDate() };
}

function weekdayOf(d: Ymd): number {
  return new Date(Date.UTC(d.year, d.month, d.day)).getUTCDay();
}

function key(d: Ymd): string {
  return `${d.year}-${two(d.month + 1)}-${two(d.day)}`;
}

function parseYmd(s: string | undefined): Ymd | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  if (!m) return undefined;
  const d = { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
  return key(addDays(d, 0)) === s ? d : undefined;
}

/** The city date an instant belongs to ("2026-12-05"). Before 05:00 it is still the day before. */
export function cityDateOf(now: Date, tz: CityTime): string {
  return key(cityDay(now, tz));
}

function cityDay(now: Date, tz: CityTime): Ymd {
  const p = localParts(now, tz);
  const d = { year: p.year, month: p.month, day: p.day };
  return p.hour * 60 + p.minute < DAY_START ? addDays(d, -1) : d;
}

/** The city date of the next such weekday, today included (0 = Sunday). */
export function nextWeekdayDate(weekday: number, now: Date, tz: CityTime): string {
  const today = cityDay(now, tz);
  return key(addDays(today, (weekday - weekdayOf(today) + 7) % 7));
}

/** The instant `minutes` after midnight of a city date. Minutes past 24:00 run into the next day. */
function at(d: Ymd, minutes: number, tz: CityTime): Date {
  return fromLocal(tz, d.year, d.month, d.day, 0, minutes);
}

function dateLabel(d: Ymd): string {
  return `${cap(WEEKDAYS[weekdayOf(d)]!).slice(0, 3)} ${d.day} ${MONTHS[d.month]}`;
}

function clockLabel(t: Date, tz: CityTime): string {
  const p = localParts(t, tz);
  return `${two(p.hour)}:${two(p.minute)}`;
}

export interface ExploreWindow {
  /** The window asked for. */
  asked: ExploreWindowName;
  /** The window answered. "today" asked after 17:00 is answered with "tonight". */
  window: ExploreWindowName;
  /** True when "today" was asked once its day things were over, so tonight is answered and Tilly says so. */
  answeredWithTonight: boolean;
  start: Date;
  end: Date;
  /** The city date the window belongs to; the Friday for a weekend. */
  date: string;
  /** The day parts the window was narrowed to. Empty = all in the window. */
  dayParts: DayPart[];
  /** "Tonight, Sat 5 Dec, 17:00 to 05:00". */
  label: string;
  /** The city day in words: "Saturday", or "Saturday night" from 17:00 to 05:00 (still so at 01:00 on Sunday). */
  dayName: string;
  /** Tomorrow and a picked day: the day half (06:00 to 17:00) and the night half (17:00 to 05:00). */
  halves?: { day: { start: Date; end: Date }; night: { start: Date; end: Date } };
}

/**
 * A window, a date and now, to a start, an end and a label in city time.
 *
 * - now: from now for two hours.
 * - today: from now to 17:00. Asked after that, the answer is tonight (`answeredWithTonight`).
 * - tonight: 17:00 to 05:00. Asked during the night, from now; asked earlier, from 17:00.
 * - tomorrow, day: 06:00 to 05:00 the next morning, with its two halves.
 * - weekend: Friday 17:00 to Sunday 24:00; asked during it, from now.
 * Day parts narrow a one-day window to their own hours.
 */
export function exploreWindow(input: { window?: ExploreWindowName; date?: string; dayParts?: readonly DayPart[] }, now: Date, tz: CityTime): ExploreWindow {
  const asked = input.window ?? 'now';
  const today = cityDay(now, tz);
  const nowMs = now.getTime();
  let parts = DAY_PARTS.filter((p) => (input.dayParts ?? []).includes(p));

  if (asked === 'now') {
    const end = new Date(nowMs + EXPLORE_TIME.nowAheadMinutes * MINUTE);
    return {
      asked, window: 'now', answeredWithTonight: false, start: now, end, date: key(today), dayParts: [],
      label: `Now, ${dateLabel(today)}, ${clockLabel(now, tz)} to ${clockLabel(end, tz)}`, dayName: dayNameOf(today, now, tz),
    };
  }

  if (asked === 'weekend') {
    const w = EXPLORE_TIME.weekend;
    const p = localParts(now, tz);
    const cal = { year: p.year, month: p.month, day: p.day };
    // The Friday of the weekend we are in, or of the next one. Sunday 24:00 ends it on the calendar, not at 05:00.
    const since = (weekdayOf(cal) - w.fromWeekday + 7) % 7;
    const friday = since <= w.days ? addDays(cal, -since) : addDays(cal, 7 - since);
    const nominal = at(friday, hhmm(w.from), tz);
    const end = at(addDays(friday, w.days), hhmm(w.to), tz);
    const start = nowMs > nominal.getTime() ? now : nominal;
    const last = addDays(friday, w.days);
    const from = start === now ? cal : friday;
    return {
      asked, window: 'weekend', answeredWithTonight: false, start, end, date: key(friday), dayParts: parts,
      label: `This weekend, ${dateLabel(from)} ${clockLabel(start, tz)} to ${dateLabel(last)} ${w.to}`, dayName: 'This weekend',
    };
  }

  let window: ExploreWindowName = asked;
  let answeredWithTonight = false;
  const day = asked === 'tomorrow' ? addDays(today, 1) : asked === 'day' ? (parseYmd(input.date) ?? today) : today;
  const own = (w: ExploreWindowName): [number, number] => (w === 'today' ? [DAY_START, DAY_HALF[1]] : w === 'tonight' ? NIGHT_HALF : [DAY_HALF[0], NIGHT_HALF[1]]);
  const spanOf = (ps: DayPart[]): [number, number] => [Math.min(...ps.map((p) => PART_BOUNDS[p][0])), Math.max(...ps.map((p) => PART_BOUNDS[p][1]))];

  let [from, to] = parts.length ? spanOf(parts) : own(asked);
  if (at(day, to, tz).getTime() <= nowMs) {
    if (asked === 'today') {
      // Today's day things are over: answer with tonight, and say so.
      window = 'tonight';
      answeredWithTonight = true;
      parts = [];
      [from, to] = NIGHT_HALF;
    } else if (asked === 'tonight' && parts.length) {
      // The part asked for has passed ("sundowner" at 20:00): the rest of the night.
      parts = [];
      [from, to] = NIGHT_HALF;
    }
  } else if (asked === 'today' && from >= NIGHT_HALF[0]) {
    // "Today evening" is tonight.
    window = 'tonight';
  }

  const nominal = at(day, from, tz);
  const end = at(day, to, tz);
  const start = nowMs > nominal.getTime() && nowMs < end.getTime() ? now : nominal;
  const night = start.getTime() >= at(day, NIGHT_HALF[0], tz).getTime();
  const word = window === 'today' ? 'Today' : window === 'tonight' ? 'Tonight' : window === 'tomorrow' ? 'Tomorrow' : cap(WEEKDAYS[weekdayOf(day)]!);
  const allDay = parts.length > 1 && parts.every((p) => !isNightPart(p));
  const allNight = parts.length > 1 && parts.every(isNightPart);
  const suffix = parts.length === 1 ? parts[0]! : allDay ? 'daytime' : allNight || (night && !parts.length) ? 'night' : '';
  const head = suffix && !(window === 'tonight' && suffix === 'night') && !(window === 'today' && suffix === 'daytime') ? `${word} ${suffix}` : word;
  const out: ExploreWindow = {
    asked, window, answeredWithTonight, start, end, date: key(day), dayParts: parts,
    label: `${head}, ${dateLabel(day)}, ${clockLabel(start, tz)} to ${clockLabel(end, tz)}`,
    dayName: `${cap(WEEKDAYS[weekdayOf(day)]!)}${night ? ' night' : ''}`,
  };
  if (asked === 'tomorrow' || asked === 'day') {
    out.halves = {
      day: { start: at(day, DAY_HALF[0], tz), end: at(day, DAY_HALF[1], tz) },
      night: { start: at(day, NIGHT_HALF[0], tz), end: at(day, NIGHT_HALF[1], tz) },
    };
  }
  return out;
}

function dayNameOf(d: Ymd, t: Date, tz: CityTime): string {
  return `${cap(WEEKDAYS[weekdayOf(d)]!)}${t.getTime() >= at(d, NIGHT_HALF[0], tz).getTime() ? ' night' : ''}`;
}

/** The window as the reply carries it: start and end with the city's own offset, the zone, the label. */
export function replyWindow(w: ExploreWindow, tz: CityTime): ExploreReply['window'] {
  return { start: isoWithOffset(w.start, tz), end: isoWithOffset(w.end, tz), timeZone: tz.timeZone ?? 'UTC', label: w.label };
}

/** The day parts a stretch of time touches, in city time (a 20:00 to 01:00 gig: evening and late). */
export function dayPartsBetween(from: Date, to: Date, tz: CityTime): DayPart[] {
  const out = new Set<DayPart>();
  const end = Math.max(to.getTime(), from.getTime() + MINUTE);
  for (let d = addDays(cityDay(from, tz), 0); at(d, DAY_START, tz).getTime() < end; d = addDays(d, 1)) {
    for (const p of DAY_PARTS) {
      const [a, b] = PART_BOUNDS[p];
      if (at(d, a, tz).getTime() < end && at(d, b, tz).getTime() > from.getTime()) out.add(p);
    }
    if (out.size === DAY_PARTS.length) break;
  }
  return DAY_PARTS.filter((p) => out.has(p));
}

const dateText = (d: Ymd): string => `${d.year}-${two(d.month + 1)}-${two(d.day)}`;

/** Whether opening hours say anything about a window: weekly hours, or a special day in it. */
export function hoursKnown(hours: OpeningHours[], from: Date, to: Date, tz: CityTime): boolean {
  if (hours.some((h) => h.date === undefined)) return true;
  const a = localParts(from, tz);
  const b = localParts(to, tz);
  return hours.some((h) => h.date! >= dateText(a) && h.date! <= dateText(b));
}

/** A check of a place counts for 7 days: the shared rule (STALE_LIMITS.placeMs in packages/contracts), kept equal by a test in apps/api. */
export const HOURS_CHECK_MS = 7 * DAY;

/** True when nobody checked in the last 7 days: opening hours are then only what the place usually does. */
export function hoursStale(p: { verifiedAt?: string | null; checkedAt: string }, now: Date): boolean {
  const at = p.verifiedAt === undefined ? p.checkedAt : p.verifiedAt;
  return at === null || !(now.getTime() - new Date(at).getTime() <= HOURS_CHECK_MS);
}

/** The stretches opening hours give inside a window, in city time. Hours that run past midnight count. */
export function openStretches(hours: OpeningHours[], from: Date, to: Date, tz: CityTime): { open: Date; close: Date }[] {
  const out: { open: Date; close: Date }[] = [];
  const p = localParts(new Date(from.getTime() - DAY), tz);
  // Start the day before, for hours that run past midnight.
  for (let d: Ymd = { year: p.year, month: p.month, day: p.day }; at(d, 0, tz).getTime() <= to.getTime(); d = addDays(d, 1)) {
    const wd = weekdayOf(d);
    const special = hours.filter((h) => h.date === dateText(d));
    for (const h of special.length ? special : hours) {
      if (special.length ? h.closed : h.date !== undefined || !h.days.includes(wd)) continue;
      const a = hhmm(h.open);
      let b = hhmm(h.close);
      if (b <= a) b += 24 * 60;
      const open = at(d, a, tz);
      const close = at(d, b, tz);
      if (open.getTime() < to.getTime() && close.getTime() > from.getTime()) out.push({ open, close });
    }
  }
  return out;
}

/** Whether opening hours give any open time inside a window. */
export function openIn(hours: OpeningHours[], from: Date, to: Date, tz: CityTime): boolean {
  return openStretches(hours, from, to, tz).length > 0;
}

// ---------- cards ----------

const TRUST_WORD = { verified: 'Verified', found: 'Found', unconfirmed: 'Unconfirmed' } as const;

/** A record's sources as the card carries them. A source with no link is not a source. */
export function cardSources(sources: SourceLink[], seenOnly = false): ExploreSource[] {
  return sources.filter((s) => s.url && s.seenAt).map((s) => ({ name: s.label || 'Listing', link: s.url, checkedAt: s.seenAt, ...(seenOnly ? { seenOnly } : {}) }));
}

function priceOf(amount: number | undefined, currency: string): ExploreCard['price'] {
  return amount === undefined ? undefined : { amount: Math.max(0, Math.round(amount)), currency, free: amount === 0 };
}

/** "Opens 17:00" or "Open till 23:00" ("Usually …" when the hours are old), and the day parts the opening hours touch inside the window. */
function openLine(hours: OpeningHours[], from: Date, to: Date, tz: CityTime, stale: boolean): { timeLine?: string; dayParts: DayPart[] } {
  const stretches = openStretches(hours, from, to, tz).sort((a, b) => a.open.getTime() - b.open.getTime());
  const first = stretches[0];
  if (!first) return { dayParts: [] };
  const parts = new Set<DayPart>();
  for (const s of stretches) {
    const a = new Date(Math.max(s.open.getTime(), from.getTime()));
    const b = new Date(Math.min(s.close.getTime(), to.getTime()));
    for (const p of dayPartsBetween(a, b, tz)) parts.add(p);
  }
  const timeLine = first.open.getTime() > from.getTime() ? `${stale ? 'Usually opens' : 'Opens'} ${clockLabel(first.open, tz)}` : `${stale ? 'Usually open' : 'Open'} till ${clockLabel(first.close, tz)}`;
  return { timeLine, dayParts: DAY_PARTS.filter((p) => parts.has(p)) };
}

const BOOKING_WORD = { whatsapp: 'request', partner: 'partner', phone: 'call', walk_in: 'walk_in' } as const;

/** A place as an Explore card, for the window asked. No score, no weight, no cost. */
export function placeCard(p: Place, from: Date, to: Date, tz: CityTime, currency = 'KES', now: Date = from): ExploreCard {
  return {
    kind: 'place',
    id: p.id,
    title: p.name,
    subtitle: p.subcategory,
    category: slugOf(p.category) || undefined,
    area: p.area || undefined,
    ...openLine(p.hours, from, to, tz, hoursStale(p, now)),
    price: priceOf(p.avgSpendKes, currency),
    booking: BOOKING_WORD[p.booking.kind],
    trust: TRUST_WORD[p.trust],
    sources: cardSources(p.sources, p.verifiedAt === null),
    flags: [...ageFlags(p.ageMin), ...(p.notices ?? [])],
    reasons: [],
    actions: [{ kind: 'plan_this' }, { kind: 'save' }],
  };
}

/** An event as an Explore card. */
export function eventCard(e: TonightEvent, tz: CityTime, currency = 'KES'): ExploreCard {
  const start = new Date(e.start);
  const end = e.end ? new Date(e.end) : start;
  return {
    kind: 'event',
    id: e.id,
    title: e.title,
    subtitle: e.venueName || undefined,
    category: slugOf(e.category) || undefined,
    area: e.area || undefined,
    timeLine: `Starts ${clockLabel(start, tz)}`,
    dayParts: dayPartsBetween(start, end, tz),
    price: priceOf(e.priceMinKes, currency),
    booking: e.ticketUrl ? 'tickets' : 'none',
    trust: TRUST_WORD[e.trust],
    sources: cardSources(e.sources, e.verifiedAt === null),
    flags: [...ageFlags(e.ageMin), ...(e.status === 'scheduled' ? [] : [e.status.replace('_', ' ')])],
    reasons: [],
    actions: e.ticketUrl ? [{ kind: 'plan_this' }, { kind: 'tickets', url: e.ticketUrl }, { kind: 'save' }] : [{ kind: 'plan_this' }, { kind: 'save' }],
  };
}

/** Card flags the finder reads back to keep the hard limits: an age limit and drinks. */
export const ALCOHOL_FLAG = 'Alcohol served';
/** Said as information, never as a gate: the venue checks at the door. */
export function ageFlag(ageMin: number): string {
  return ageMin >= 18 ? `${ageMin}+, bring ID` : `${ageMin}+`;
}
const ageFlags = (ageMin: number | undefined): string[] => (ageMin ? [ageFlag(ageMin)] : []);
/** The age limit a card's flags state, if any. */
export function ageFromFlags(flags: string[]): number | undefined {
  const ages = flags.map((f) => /^(\d{1,2})\+(?: only|, bring ID)?$/.exec(f)?.[1]).filter((x): x is string => !!x).map(Number);
  return ages.length ? Math.max(...ages) : undefined;
}

function aboutLine(minutes: number): string {
  if (minutes < 60) return `About ${minutes} minutes`;
  const hours = Math.round(minutes / 30) / 2;
  return `About ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

/** A thing to do as an Explore card, for the window asked. */
export function thingCard(t: ThingToDo, from: Date, to: Date, tz: CityTime, currency = 'KES', now: Date = from): ExploreCard {
  const open = openLine(t.hours, from, to, tz, hoursStale(t, now));
  return {
    kind: 'activity',
    id: t.id,
    title: t.name,
    subtitle: cap(t.kind.replace(/_/g, ' ')),
    category: t.kind,
    area: t.area || undefined,
    timeLine: t.durationMinutes ? aboutLine(t.durationMinutes) : open.timeLine,
    dayParts: open.dayParts,
    price: priceOf(t.pricePerHeadKes, currency),
    booking: t.bookable ? 'request' : 'walk_in',
    trust: TRUST_WORD[t.trust],
    // A thing to do's date is when its source listed it: nobody checked it (U31).
    sources: cardSources(t.sources, true),
    flags: [...ageFlags(t.ageMin), ...(t.tags.includes('alcohol') ? [ALCOHOL_FLAG] : [])],
    reasons: [],
    actions: [{ kind: 'plan_this' }, { kind: 'save' }],
  };
}
