/**
 * The Explore Asks (plan row pex44): 80 Asks in English, Swahili, Sheng and mixed, each turned into
 * the one Explore request by rules alone. At least 72 of the 80 must come out right, and no model
 * may be called on the way.
 */
import { describe, expect, it } from 'vitest';
import { NAIROBI_AREAS } from '../src/fixtures/areas.js';
import { DAY_PARTS, EXPLORE_KINDS, EXPLORE_SOURCES, EXPLORE_WINDOWS, ExploreRequestSchema, slugOf } from '../src/finder/explore.js';
import { toExploreRequest } from '../src/finder/query.js';
import { DEFAULT_TAGS, SOFT_TAGS, THING_WORDS, ruleParse } from '../src/finder/rules.js';
import { CATEGORIES, THING_KINDS } from '../src/types.js';
import { NAIROBI } from '../src/util/clock.js';
import { EXPLORE_PASS_MARK, requestFor, runExploreAsks, throughFinder } from './suites/explore-run.js';
import { EXPLORE_ASKS, EXPLORE_ASKS_NOW } from './suites/explore-set.js';

describe('the Explore Asks set', () => {
  it('is exactly 80 Asks with unique ids', () => {
    expect(EXPLORE_ASKS).toHaveLength(80);
    expect(new Set(EXPLORE_ASKS.map((c) => c.id)).size).toBe(80);
  });

  it('has at least 27 Asks that are not plain English', () => {
    expect(EXPLORE_ASKS.filter((c) => c.lang !== 'en').length).toBeGreaterThanOrEqual(27);
    for (const lang of ['sw', 'sheng', 'mixed']) expect(EXPLORE_ASKS.some((c) => c.lang === lang)).toBe(true);
  });

  it('gives every Ask a window, kinds, and a date only with a picked day', () => {
    for (const c of EXPLORE_ASKS) {
      expect(c.expect.kinds.length, c.id).toBeGreaterThan(0);
      expect(Boolean(c.expect.date), c.id).toBe(c.expect.window === 'day');
    }
  });
});

describe('the rules turn an Ask into the one Explore request', () => {
  const run = runExploreAsks();

  it(`gets at least ${EXPLORE_PASS_MARK} of 80 right: window, date, day parts, kinds and filters`, () => {
    const misses = run.results.filter((r) => !r.ok);
    const lines = [
      `Explore Asks by rules alone: ${run.right}/${run.total} right`,
      ...Object.entries(run.byLang).map(([lang, [ok, n]]) => `  ${lang}: ${ok}/${n} right, ${n - ok} missed`),
      ...misses.map((m) => `  miss ${m.id} (${m.lang}) "${m.text}": ${m.why.join('; ')}`),
    ];
    console.log(lines.join('\n'));
    expect(run.total).toBe(80);
    expect(run.right).toBeGreaterThanOrEqual(EXPLORE_PASS_MARK);
  });

  it('never calls a model: every Ask reaches find_things once, with the request the rules made', async () => {
    const right = new Set(run.results.filter((r) => r.ok).map((r) => r.id));
    let reached = 0;
    for (const c of EXPLORE_ASKS) {
      const { answer, modelCalls, sent } = await throughFinder(c);
      expect(modelCalls, c.id).toBe(0);
      expect(answer.cost.totalUsd, c.id).toBe(0);
      if (answer.kind !== 'options' && answer.kind !== 'no_results') {
        // Only an Ask the rules misread may get a question back instead of an answer.
        expect(answer.kind, c.id).toBe('clarify');
        expect(right.has(c.id), c.id).toBe(false);
        continue;
      }
      expect(answer.meta?.parsedBy, c.id).toBe('rules');
      reached++;
      // One call. (An empty answer does not ask again: the closest things come in the same reply.)
      expect(sent, c.id).toHaveLength(1);
      const want = requestFor(c);
      const got = sent[0]!;
      expect({ window: got.window, date: got.date, dayParts: got.dayParts, kinds: got.kinds, filters: got.filters, for: got.for, source: got.source }, c.id).toEqual({
        window: want.window, date: want.date, dayParts: want.dayParts, kinds: want.kinds, filters: want.filters, for: want.for, source: 'tilly',
      });
      expect(got.limit, c.id).toBeLessThanOrEqual(8);
    }
    expect(reached).toBeGreaterThanOrEqual(EXPLORE_PASS_MARK);
  });
});

describe('the request carries no free text', () => {
  // Every word the request may hold: our own lists, and nothing a person typed.
  const allowed = new Set<string>([
    ...EXPLORE_WINDOWS, ...DAY_PARTS, ...EXPLORE_KINDS, ...EXPLORE_SOURCES, 'near_me', 'city', 'me', 'nairobi', 'indoor', 'outdoor',
    ...CATEGORIES, ...THING_KINDS, ...SOFT_TAGS,
    ...DEFAULT_TAGS.map((t) => t.tag), ...THING_WORDS.map((t) => t.tag),
    ...NAIROBI_AREAS.map((a) => slugOf(a.name)),
    ...EXPLORE_ASKS.flatMap((c) => (c.planId ? [c.planId] : [])),
  ]);
  const strings = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);

  it('holds only dates and words from our own lists, for each of the 80 Asks', () => {
    for (const c of EXPLORE_ASKS) {
      const r = requestFor(c);
      for (const s of strings(r)) expect(allowed.has(s) || /^\d{4}-\d{2}-\d{2}$/.test(s), `${c.id}: "${s}"`).toBe(true);
      // No field can hold a sentence: the schema is strict and has no free-text field.
      expect(ExploreRequestSchema.safeParse({ ...r, q: c.text }).success, c.id).toBe(false);
    }
  });

  it('keeps words it does not know out of every field', () => {
    for (const c of EXPLORE_ASKS) {
      const text = `${c.text} zxqvword at Mama Zawadi's secret garden, call 0700 000 000`;
      const json = JSON.stringify(toExploreRequest(ruleParse(text), new Date(c.now ?? EXPLORE_ASKS_NOW), NAIROBI)).toLowerCase();
      for (const w of ['zxqvword', 'zawadi', 'secret', '0700']) expect(json.includes(w), `${c.id}: ${w}`).toBe(false);
    }
  });
});
