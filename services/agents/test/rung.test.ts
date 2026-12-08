/**
 * Which rung of the cost ladder answered each Ask (pbp73): rules, parse cache, answer cache,
 * model, live web. The rung is read from facts of the run, never from the person's words.
 */
import { describe, expect, it } from 'vitest';
import { RUNG_BUCKETS, rungOf, rungOfOutcome, runOutcome, type RungBucket } from '../src/finder/answer.js';
import { FIXTURE_MIX, runFixtureAsks } from './fixtures/rung-asks.js';

describe('rungOf', () => {
  const cases: [string, Parameters<typeof rungOf>[0], RungBucket][] = [
    ['the rules read it, our data answered', { parsedBy: 'rules', cached: false, level: 1 }, 'rules'],
    ['a saved parse read it, our data answered', { parsedBy: 'cache', cached: false, level: 1 }, 'parse_cache'],
    ['a saved answer was sent', { parsedBy: 'rules', cached: true, level: 1 }, 'answer_cache'],
    ['a saved answer after a saved parse', { parsedBy: 'cache', cached: true, level: 1 }, 'answer_cache'],
    ['a model read it, our data answered', { parsedBy: 'model', cached: false, level: 1 }, 'model'],
    ['a model read it, then a saved answer was sent', { parsedBy: 'model', cached: true, level: 1 }, 'model'],
    ['the web was searched (level 2)', { parsedBy: 'model', cached: false, level: 2 }, 'live_web'],
    ['the web was searched (level 3)', { parsedBy: 'rules', cached: false, level: 3 }, 'live_web'],
    ['a saved answer built at level 2 ran no search this time', { parsedBy: 'cache', cached: true, level: 2 }, 'answer_cache'],
    ['stopped before any reading', { parsedBy: 'none', cached: false, level: null }, 'none'],
  ];
  it.each(cases)('%s', (_name, run, want) => {
    expect(rungOf(run)).toBe(want);
  });
});

describe('rungOfOutcome', () => {
  it('reads the rung back from the words the run row keeps', () => {
    expect(rungOfOutcome('options:rules', 1)).toBe('rules');
    expect(rungOfOutcome('options:cache', 1)).toBe('parse_cache');
    expect(rungOfOutcome('options:cached:cache', 1)).toBe('answer_cache');
    expect(rungOfOutcome('no_results:model', 1)).toBe('model');
    expect(rungOfOutcome('options:model', 2)).toBe('live_web');
    expect(rungOfOutcome('clarify:none', null)).toBe('none');
  });
  it('says nothing for an outcome that is not a finder outcome', () => {
    for (const o of [null, '', 'drafted', 'drafted:rules:model', 'options:cached', 'options:x:y:rules', 'options:bogus', 'options:old:rules']) {
      expect(rungOfOutcome(o, 1), String(o)).toBeNull();
    }
  });
});

describe('100 fixture Asks, a rung each', () => {
  it('give a count per rung, as built, and the rung read from the stored outcome is the rung of the answer', async () => {
    const asks = await runFixtureAsks();
    expect(asks).toHaveLength(100);
    const answered = Object.fromEntries(RUNG_BUCKETS.map((r) => [r, 0])) as Record<RungBucket, number>;
    const stored = { ...answered };
    for (const a of asks) {
      const level = a.answer.levelReached >= 1 ? a.answer.levelReached : null;
      const live = rungOf({ parsedBy: a.answer.meta?.parsedBy ?? 'none', cached: a.answer.cached, level });
      const fromRow = rungOfOutcome(runOutcome(a.answer), level);
      expect(fromRow, a.text).toBe(live);
      expect(live, a.text).toBe(a.want);
      answered[live]++;
      stored[fromRow!]++;
    }
    expect(answered).toEqual(FIXTURE_MIX);
    expect(stored).toEqual(FIXTURE_MIX);
  });

  it('the words kept on the run say the rung and the kind of answer, and none of the request', async () => {
    const asks = await runFixtureAsks();
    for (const a of asks) {
      const kept = runOutcome(a.answer);
      expect(kept, a.text).toMatch(/^[a-z_]+(:cached)?:(model|rules|cache|none)$/);
      for (const word of a.text.toLowerCase().split(/\s+/).filter((w) => w.length > 4)) expect(kept, `${a.text}: ${word}`).not.toContain(word);
    }
  });
});
