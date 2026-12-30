/**
 * The 50 questions stand, their truths are true of the data, and the command's parts work with the
 * pretend reader. `vitest -u eval/ask50` writes the paper scoring sheet again after a change.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/fixtures/events.js';
import { PLACES } from '../../src/fixtures/places.js';
import { DEFAULT_PRICES, ModelError, type ModelProvider } from '../../src/model/provider.js';
import { KINDS, QUESTIONS, type Truth } from './questions.js';
import { PretendReader, estimate, estimateLine, runAsk50, scoringSheet, setupFromEnv, toCsv, truthLine } from './run.js';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..');
const records = new Map<string, Record<string, unknown>>([...PLACES, ...EVENTS].map((r) => [r.id, r as unknown as Record<string, unknown>]));

function holds(actual: unknown, expected: unknown): boolean {
  if (!Array.isArray(expected)) {
    if (expected !== null && typeof expected === 'object') return JSON.stringify(actual) === JSON.stringify(expected);
    return actual === expected;
  }
  const list = (actual ?? []) as unknown[];
  return expected.length ? expected.every((x) => list.includes(x)) : list.length === 0;
}

function stands(t: Truth): boolean {
  if ('record' in t) {
    const r = records.get(t.record);
    return !!r && Object.entries(t.has).every(([k, v]) => holds(r[k], v));
  }
  if ('nothing' in t) {
    const list: { tags: string[]; area: string; start?: string }[] = t.nothing === 'event' ? EVENTS : PLACES;
    return !list.some((r) => r.tags.includes(t.tag) && (!t.areas || t.areas.includes(r.area)) && (!t.day || r.start!.startsWith(t.day)));
  }
  if ('noField' in t) return ![...records.values()].some((r) => t.noField in r);
  return readFileSync(join(ROOT, t.file), 'utf8').includes(t.says);
}

describe('the 50 questions', () => {
  it('are 20 English, 15 Swahili and 15 Sheng or mixed, each once', () => {
    expect(QUESTIONS).toHaveLength(50);
    expect(QUESTIONS.filter((q) => q.lang === 'en')).toHaveLength(20);
    expect(QUESTIONS.filter((q) => q.lang === 'sw')).toHaveLength(15);
    expect(QUESTIONS.filter((q) => q.lang === 'sheng' || q.lang === 'mixed')).toHaveLength(15);
    expect(new Set(QUESTIONS.map((q) => q.text.toLowerCase())).size).toBe(50);
  });

  it('cover every kind in English, in Swahili and in Sheng or mixed', () => {
    for (const langs of [['en'], ['sw'], ['sheng', 'mixed']]) {
      const kinds = new Set(QUESTIONS.filter((q) => langs.includes(q.lang)).map((q) => q.kind));
      expect([...KINDS].filter((k) => !kinds.has(k)), langs.join('/')).toEqual([]);
    }
  });

  it('each say what a good answer holds, what it never holds, and where the truth stands', () => {
    for (const q of QUESTIONS) {
      expect(q.must.length, q.id).toBeGreaterThan(0);
      expect(q.never.length, q.id).toBeGreaterThan(0);
      expect(q.truth.length, q.id).toBeGreaterThan(0);
      expect(q.truth.filter((t) => !stands(t)).map(truthLine), q.id).toEqual([]);
    }
  });

  it('a truth that does not hold is caught', () => {
    expect(stands({ record: 'pl_025', has: { avgSpendKes: 900 } })).toBe(false);
    expect(stands({ record: 'pl_999', has: {} })).toBe(false);
    expect(stands({ nothing: 'event', tag: 'open_mic', day: '2026-12-03' })).toBe(false);
    expect(stands({ noField: 'capacity' })).toBe(false);
  });

  it('match the paper scoring sheet', async () => {
    await expect(scoringSheet()).toMatchFileSnapshot('../../../../docs/quality/ASK50-SCORING-SHEET.md');
  });
});

describe('the run', () => {
  const pretend = { model: new PretendReader(), prices: DEFAULT_PRICES, capUsd: 1 };

  it('asks all 50 with the pretend reader and fills the sheet', async () => {
    const r = await runAsk50(pretend);
    expect(r.rows.filter((x) => x.asked && x.answer.length > 0)).toHaveLength(50);
    expect(r.calls).toBeGreaterThan(0);
    expect(r.failedCalls).toBe(0);
    expect(r.spentUsd).toBeGreaterThan(0);
    expect(r.spentUsd).toBeLessThan(estimate(DEFAULT_PRICES).totalUsd);
    expect(r.rows.some((x) => x.sources.length > 0)).toBe(true);
    const csv = toCsv(r, 'pretend, not a score');
    expect(csv.startsWith('"id","run",')).toBe(true);
    expect(csv).toContain('"Q50","pretend, not a score"');
  });

  it('stops before the ceiling and says which were not asked', async () => {
    const capUsd = estimate(DEFAULT_PRICES).perQuestionUsd * 1.5;
    const r = await runAsk50({ ...pretend, capUsd });
    expect(r.stoppedAtCeiling).toBe(true);
    expect(r.spentUsd).toBeLessThanOrEqual(capUsd);
    expect(r.rows).toHaveLength(50);
    expect(r.rows.at(-1)).toMatchObject({ asked: false, modelCalls: 0, costUsd: 0 });
    expect(r.rows.filter((x) => x.asked).length).toBeLessThan(50);
  });

  it('marks a call that failed, and counts its worst case', async () => {
    const broken: ModelProvider = {
      name: 'broken',
      complete: async () => {
        throw new ModelError('down', 'http');
      },
    };
    const r = await runAsk50({ model: broken, prices: DEFAULT_PRICES, capUsd: 1, questions: QUESTIONS.slice(16, 18) });
    expect(r.failedCalls).toBe(r.calls);
    expect(r.spentUsd).toBeCloseTo(r.calls * estimate(DEFAULT_PRICES).perCallUsd, 9);
  });

  it('uses a real model only when told to, and only with a ceiling', () => {
    const host = { TILLY_MODEL_PROVIDER: 'openai-compat', TILLY_MODEL_BASE_URL: 'http://127.0.0.1:9/v1', TILLY_MODEL_SMALL: 'made-up' };
    expect(setupFromEnv(host).model.name).toBe('pretend');
    expect(() => setupFromEnv({ ...host, TILLY_ASK50_REAL: '1' })).toThrow('TILLY_EVAL_MAX_USD');
    expect(() => setupFromEnv({ TILLY_ASK50_REAL: '1', TILLY_EVAL_MAX_USD: '0.5' })).toThrow('No model is set');
    expect(setupFromEnv({ ...host, TILLY_ASK50_REAL: '1', TILLY_EVAL_MAX_USD: '0.5' })).toMatchObject({ real: true, capUsd: 0.5 });
  });

  it('says beforehand what a real run would cost, $0 on the free hosts', () => {
    expect(estimateLine(DEFAULT_PRICES, 0.5)).toMatch(/at most about \$0\.\d{3} .* Ceiling for this run: \$0\.50\./);
    const free = setupFromEnv({ TILLY_MODEL_PROVIDER: 'openai-compat', TILLY_MODEL_CHAIN: 'groq' });
    expect(estimate(free.prices).totalUsd).toBe(0);
  });
});
