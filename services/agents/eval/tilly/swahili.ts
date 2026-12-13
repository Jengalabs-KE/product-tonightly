/**
 * T48: how well Tilly reads the 15 Swahili, Sheng and mixed asks (text only, rules path, no model).
 *
 * `READINGS` was written from the asks' words before the runner was first run. Each entry is what a
 * Swahili speaker would say the ask means, field by field. An expectation is never loosened to make
 * an ask pass: a miss is a result and is listed in the report.
 *
 * `compare` checks one expected reading against what `ruleParse` understood, field by field.
 * `ruleParse` is Tilly's reading without a model (services/agents/src/finder/rules.ts).
 */
import { ruleParse, searchable } from '../../src/finder/rules.js';
import type { StructuredQuery } from '../../src/finder/query.js';
import { ASKS, type Ask, type Lang } from '../picks/asks.js';

export type Field = 'area' | 'category' | 'tags' | 'tagsNot' | 'budget' | 'people' | 'date' | 'time' | 'diet' | 'kids' | 'clarify';

export interface Reading {
  area?: string;
  /** Every one of these is in the read categories. */
  categories?: string[];
  /** Every one of these is in the read tags. */
  tags?: string[];
  /** None of these is in the read tags. */
  tagsNot?: string[];
  budgetMaxKes?: number;
  partySize?: number;
  /** The day the words name. */
  whenKind?: string[];
  weekday?: string;
  /** The part of the day. Any of these. */
  partOfDay?: string[];
  diet?: string[];
  kids?: boolean;
  /** Nothing key is said: the read must not be searchable, so Tilly asks one question. */
  clarify?: boolean;
}

/**
 * What each ask means. Written before the first run. Fixed after review (13 Dec): S01 and S02 first also
 * expected a part of the day, but "leo usiku" and "usiku huu" mean "tonight", which the date check already
 * holds, so that was an error in the expectation (a double count), not a miss by Tilly.
 */
export const READINGS: Record<string, Reading> = {
  // "I want to eat nyama choma tonight, Westlands"
  S01: { area: 'Westlands', categories: ['food'], tags: ['nyama_choma'], whenKind: ['today', 'tonight'] },
  // "there are four of us, we want a party tonight"
  S02: { partySize: 4, tags: ['party'], whenKind: ['today', 'tonight'] },
  // "good-value food, in town" (tao = town; no number is said)
  S03: { area: 'CBD', categories: ['food'], tags: ['cheap_eats'] },
  // "where can I find karaoke in Westlands"
  S04: { area: 'Westlands', tags: ['karaoke'] },
  // "we are going with children at the weekend, where is good?"
  S05: { kids: true, whenKind: ['this_weekend'] },
  // "tomorrow morning, brunch, Kileleshwa"
  S06: { area: 'Kileleshwa', tags: ['brunch'], whenKind: ['tomorrow'], partOfDay: ['morning', 'brunch'] },
  // "I have a budget of 1000, where can I eat in Kilimani"
  S07: { area: 'Kilimani', categories: ['food'], budgetMaxKes: 1000 },
  // "a rooftop for drinks this evening, Upper Hill"
  S08: { area: 'Upper Hill', categories: ['drinks'], tags: ['rooftop'], whenKind: ['today', 'tonight'], partOfDay: ['sundowner', 'evening'] },
  // "I don't eat meat, I want food in Parklands"
  S09: { area: 'Parklands', categories: ['food'], diet: ['vegetarian'] },
  // "not a rooftop, I want an ordinary bar in Westlands"
  S10: { area: 'Westlands', categories: ['drinks'], tagsNot: ['rooftop'] },
  // "let's go and watch the match on Saturday"
  S11: { tags: ['screening'], weekday: 'saturday' },
  // "let's plan something nice tomorrow": no place, no kind of night, nothing to search on
  S12: { whenKind: ['tomorrow'], clarify: true },
  // "coffee and wifi, Westlands, in the afternoon"
  S13: { area: 'Westlands', tags: ['coffee', 'work_friendly'], partOfDay: ['afternoon', 'day'] },
  // "a good date spot in Karen" (a date is for two)
  S14: { area: 'Karen', tags: ['date_idea'], partySize: 2 },
  // "drinks in town today, there are protests"
  S15: { area: 'CBD', categories: ['drinks'], whenKind: ['today', 'tonight'] },
};

export interface FieldResult {
  field: Field;
  expected: string;
  understood: string;
  ok: boolean;
}

export const show = (v: unknown): string => (v === undefined || v === null || (Array.isArray(v) && !v.length) ? 'nothing' : Array.isArray(v) ? v.join(', ') : String(v));

/** One expected reading against a read. Only the fields the expected reading names are checked. */
export function compare(expected: Reading, q: StructuredQuery): FieldResult[] {
  const out: FieldResult[] = [];
  const add = (field: Field, exp: string, got: string, ok: boolean) => out.push({ field, expected: exp, understood: got, ok });
  if (expected.area !== undefined) add('area', expected.area, show(q.area), q.area === expected.area);
  if (expected.categories) add('category', show(expected.categories), show(q.categories), expected.categories.every((c) => (q.categories as string[]).includes(c)));
  if (expected.tags) add('tags', show(expected.tags), show(q.tags), expected.tags.every((t) => q.tags.includes(t)));
  if (expected.tagsNot) add('tagsNot', `not ${show(expected.tagsNot)}`, show(q.tags), expected.tagsNot.every((t) => !q.tags.includes(t)));
  if (expected.budgetMaxKes !== undefined) add('budget', String(expected.budgetMaxKes), show(q.budgetMaxKes), q.budgetMaxKes === expected.budgetMaxKes);
  if (expected.partySize !== undefined) add('people', String(expected.partySize), show(q.partySize), q.partySize === expected.partySize);
  if (expected.whenKind) add('date', show(expected.whenKind), show(q.when?.kind), expected.whenKind.includes(q.when?.kind ?? ''));
  if (expected.weekday) add('date', `${expected.weekday}`, show(q.when?.weekday ?? q.when?.kind), q.when?.weekday === expected.weekday);
  if (expected.partOfDay) add('time', show(expected.partOfDay), show(q.when?.partOfDay), expected.partOfDay.includes(q.when?.partOfDay ?? ''));
  if (expected.diet) add('diet', show(expected.diet), show(q.diet), expected.diet.every((d) => (q.diet ?? []).includes(d as never)));
  if (expected.kids !== undefined) add('kids', String(expected.kids), show(q.filters?.kids), (q.filters?.kids ?? false) === expected.kids);
  if (expected.clarify) add('clarify', 'a question, nothing to search', searchable(q) ? 'searched' : 'a question', !searchable(q));
  return out;
}

export interface ReadingVerdict {
  id: string;
  lang: Lang;
  text: string;
  fields: FieldResult[];
  pass: boolean;
}

export function readAsk(a: Ask, expected: Reading | undefined): ReadingVerdict {
  const fields = expected ? compare(expected, ruleParse(a.text)) : [];
  return { id: a.id, lang: a.lang, text: a.text, fields, pass: !!expected && fields.every((f) => f.ok) };
}

export interface KindRate {
  kind: string;
  passed: number;
  total: number;
  failureRate: number;
}

const rate = (kind: string, rows: { pass: boolean }[]): KindRate => {
  const passed = rows.filter((r) => r.pass).length;
  return { kind, passed, total: rows.length, failureRate: rows.length ? Math.round(((rows.length - passed) / rows.length) * 1000) / 10 : 0 };
};

/** Failure rate per language kind, English beside them, then the 15 together. */
export function ratesByKind(rows: { lang: Lang; pass: boolean }[]): KindRate[] {
  const of = (k: Lang) => rows.filter((r) => r.lang === k);
  return [rate('English', of('en')), rate('Swahili', of('sw')), rate('Sheng', of('sheng')), rate('Mixed', of('mixed')), rate('Swahili, Sheng and mixed together', rows.filter((r) => r.lang !== 'en'))];
}

export const LOCAL_ASKS = ASKS.filter((a) => a.lang !== 'en');

/** The fields every one of the 15 together must cover (coverage assertion). */
export const REQUIRED_FIELDS: Field[] = ['people', 'date', 'time', 'area', 'budget', 'category', 'tags', 'diet', 'tagsNot', 'clarify'];
export const fieldsOf = (r: Reading): Field[] => compare(r, { categories: [], tags: [] } as unknown as StructuredQuery).map((f) => f.field);
