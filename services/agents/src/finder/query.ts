/**
 * The structured query Tilly makes from a request, and date-window resolution.
 * The model fills the schema; code resolves dates against the clock so
 * "this Friday" never depends on the model's sense of time.
 */
import { z } from 'zod';
import { CATEGORIES } from '../types.js';
import { DAY, HOUR, WEEKDAYS, addMinutes, fromLocal, localParts, startOfLocalDay, type CityTime } from '../util/clock.js';

export const INTENTS = ['venue', 'food', 'event', 'deal', 'getaway', 'business_event'] as const;
export type Intent = (typeof INTENTS)[number];

export const WhenSchema = z.object({
  kind: z.enum(['now', 'tonight', 'today', 'tomorrow', 'weekday', 'this_weekend', 'next_week', 'this_month', 'date', 'any']),
  weekday: z.enum(WEEKDAYS).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  partOfDay: z.enum(['morning', 'brunch', 'lunch', 'afternoon', 'evening', 'night']).optional(),
});
export type When = z.infer<typeof WhenSchema>;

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
}

const PART_OF_DAY: Record<NonNullable<When['partOfDay']>, [number, number]> = {
  morning: [6, 11],
  brunch: [9, 14],
  lunch: [12, 15],
  afternoon: [12, 17],
  evening: [17, 22],
  night: [20, 28], // to 4am
};

function dayLabel(d: Date, tz: CityTime): string {
  const p = localParts(d, tz);
  const wd = WEEKDAYS[p.weekday]!;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${wd[0]!.toUpperCase()}${wd.slice(1, 3)} ${p.day} ${months[p.month]}`;
}

/** Resolves the query's "when" to a concrete window in the city's local time. */
export function resolveWindow(when: When | undefined, now: Date, tz: CityTime): Window {
  const today = startOfLocalDay(now, tz);
  const p = localParts(now, tz);
  const at = (day: Date, hour: number) => new Date(day.getTime() + hour * HOUR);
  const clampFromNow = (w: Window): Window => (w.from < now ? { ...w, from: now } : w);

  const k = when?.kind ?? 'any';
  let w: Window;
  switch (k) {
    case 'now':
      w = { from: now, to: addMinutes(now, 120), checkHours: true, label: 'now' };
      break;
    case 'tonight':
      w = clampFromNow({ from: at(today, 18), to: at(today, 27), checkHours: true, label: 'tonight' });
      break;
    case 'today':
      w = clampFromNow({ from: today, to: at(today, 24), checkHours: true, label: 'today' });
      break;
    case 'tomorrow': {
      const d = new Date(today.getTime() + DAY);
      w = { from: d, to: at(d, 24), checkHours: true, label: 'tomorrow' };
      break;
    }
    case 'weekday': {
      const target = WEEKDAYS.indexOf(when?.weekday ?? 'saturday');
      const ahead = (target - p.weekday + 7) % 7;
      const d = new Date(today.getTime() + ahead * DAY);
      w = clampFromNow({ from: d, to: at(d, 24 + (when?.partOfDay === 'night' ? 4 : 0)), checkHours: true, label: `on ${dayLabel(d, tz)}` });
      break;
    }
    case 'this_weekend': {
      const toFri = (5 - p.weekday + 7) % 7;
      const fri = p.weekday === 6 || p.weekday === 0 ? new Date(today.getTime() - ((p.weekday + 2) % 7) * DAY) : new Date(today.getTime() + toFri * DAY);
      const sunEnd = at(new Date(fri.getTime() + 2 * DAY), 24);
      w = clampFromNow({ from: at(fri, 17), to: sunEnd, checkHours: true, label: 'this weekend' });
      break;
    }
    case 'next_week': {
      const toMon = ((1 - p.weekday + 7) % 7) || 7;
      const mon = new Date(today.getTime() + toMon * DAY);
      w = { from: mon, to: new Date(mon.getTime() + 7 * DAY), checkHours: false, label: 'next week' };
      break;
    }
    case 'this_month': {
      const end = fromLocal(tz, p.year, p.month + 1, 1);
      w = { from: now, to: end, checkHours: false, label: 'this month' };
      break;
    }
    case 'date': {
      const [y, m, d] = (when?.date ?? '').split('-').map(Number);
      const day = fromLocal(tz, y ?? p.year, (m ?? p.month + 1) - 1, d ?? p.day);
      w = clampFromNow({ from: day, to: at(day, 24), checkHours: true, label: `on ${dayLabel(day, tz)}` });
      break;
    }
    default:
      w = { from: now, to: new Date(now.getTime() + 30 * DAY), checkHours: false, label: '' };
  }

  // Narrow to a part of the day when the window is one day or less.
  const pod = when?.partOfDay;
  if (pod && w.to.getTime() - w.from.getTime() <= 28 * HOUR && k !== 'now') {
    const base = startOfLocalDay(w.from, tz);
    const [a, b] = PART_OF_DAY[pod];
    const from = at(base, a);
    const to = at(base, b);
    w = { ...w, from: from < now ? now : from, to };
  }
  return w;
}
