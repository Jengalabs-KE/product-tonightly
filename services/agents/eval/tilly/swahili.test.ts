/**
 * T48: checks the Swahili, Sheng and mixed asks and the runner that rates them, and prints the
 * failure rate per language kind beside English. A product miss is a result, listed in the output
 * and the report; it does not fail these tests. With SWAHILI_REPORT=<path> it writes the figures
 * as JSON for the published report.
 */
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ASKS } from '../picks/asks.js';
import { ruleParse } from '../../src/finder/rules.js';
import { compare, fieldsOf, LOCAL_ASKS, READINGS, REQUIRED_FIELDS, ratesByKind, readAsk } from './swahili.js';
import { printSwahili, rates, runSwahili, type SwahiliResult } from './swahili-run.js';

let result: SwahiliResult;
beforeAll(async () => {
  vi.stubGlobal('fetch', () => {
    throw new Error('The Swahili run must not use the network');
  });
  result = await runSwahili();
});
afterAll(() => vi.unstubAllGlobals());

describe('the set', () => {
  it('has exactly 50 asks, 15 or more Swahili, Sheng or mixed, each with a language kind and a rubric', () => {
    expect(ASKS).toHaveLength(50);
    expect(new Set(ASKS.map((a) => a.id)).size).toBe(50);
    expect(LOCAL_ASKS.length).toBeGreaterThanOrEqual(15);
    for (const a of ASKS) {
      expect(['en', 'sw', 'sheng', 'mixed']).toContain(a.lang);
      expect(a.rubric.says.length).toBeGreaterThan(2);
    }
    for (const k of ['sw', 'sheng', 'mixed']) expect(LOCAL_ASKS.some((a) => a.lang === k)).toBe(true);
  });

  it('writes an expected reading for every one of the 15, before any run', () => {
    for (const a of LOCAL_ASKS) expect(READINGS[a.id], a.id).toBeTruthy();
    expect(Object.keys(READINGS).sort()).toEqual(LOCAL_ASKS.map((a) => a.id).sort());
  });

  it('covers people, date, time, area, budget, vibe and food needs, a "not this" refinement and a missing key', () => {
    const covered = new Set(LOCAL_ASKS.flatMap((a) => fieldsOf(READINGS[a.id]!)));
    for (const f of REQUIRED_FIELDS) expect(covered.has(f), f).toBe(true);
    expect(LOCAL_ASKS.some((a) => a.rubric.tagsNot?.length)).toBe(true);
    expect(LOCAL_ASKS.some((a) => a.rubric.clarify)).toBe(true);
  });
});

describe('the runner', () => {
  it('prints the failure rate for the 15 per language kind beside English', () => {
    const out = printSwahili(result).join('\n');
    console.log(out);
    expect(out).toContain('English');
    expect(out).toContain('Swahili, Sheng and mixed together');
    expect(rates(result).picks.find((k) => k.kind.startsWith('Swahili, Sheng'))!.total).toBe(LOCAL_ASKS.length);
  });

  it('counts a deliberately wrong expectation as a failure', () => {
    const ask = LOCAL_ASKS.find((a) => a.id === 'S04')!;
    expect(readAsk(ask, READINGS.S04).pass).toBe(true);
    const wrong = readAsk(ask, { area: 'Karen', tags: ['karaoke'] });
    expect(wrong.pass).toBe(false);
    expect(wrong.fields.find((f) => f.field === 'area')!.ok).toBe(false);
    expect(readAsk(ask, undefined).pass).toBe(false);
  });

  it('checks every field it is given, and a clarify expectation fails when the ask is searchable', () => {
    expect(compare({ clarify: true }, ruleParse('rooftop drinks in Westlands')).every((f) => !f.ok)).toBe(true);
    expect(compare({ budgetMaxKes: 500 }, ruleParse('chini ya 500 chakula')).map((f) => f.ok)).toEqual([true]);
  });

  it('gives a rate of 0 to 100 for each kind', () => {
    for (const k of [...rates(result).picks, ...rates(result).reading]) {
      expect(k.failureRate).toBeGreaterThanOrEqual(0);
      expect(k.failureRate).toBeLessThanOrEqual(100);
    }
    expect(ratesByKind([{ lang: 'sw', pass: false }]).find((k) => k.kind === 'Swahili')!.failureRate).toBe(100);
  });

  it('writes the figures for the report when asked', () => {
    if (process.env.SWAHILI_REPORT) writeFileSync(process.env.SWAHILI_REPORT, JSON.stringify({ rates: rates(result), readings: result.readings, picks: result.picks.filter((v) => v.lang !== 'en' || !v.pass) }, null, 1));
  });
});
