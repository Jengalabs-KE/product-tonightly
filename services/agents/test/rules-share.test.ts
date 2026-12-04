/**
 * The rules-share measurement (pbp09): every eval Ask read by the rules alone.
 *
 * Set RULES_SHARE_WRITE=1 to write the report to eval/reports/ (a normal run writes nothing).
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { FinderAnswer } from '../src/finder/answer.js';
import { LIMIT_GROUP_ASKS, LIMIT_SOLO, PRIVACY_ASKS } from '../eval/suites/sets.js';
import { FINDER_CASES, WHATSAPP_CASES } from '../eval/suites/finder-set.js';
import {
  LANGS,
  SpyModel,
  collectAsks,
  measureRules,
  reportJson,
  reportMarkdown,
  spyOnNetwork,
  topMisses,
  whyWrong,
  type AskMiss,
  type AskRecord,
  type RulesShareResult,
} from '../eval/suites/rules-share.js';

const REPORT_DATE = '2026-12-04';

let result: RulesShareResult | undefined;
async function measured(): Promise<RulesShareResult> {
  result ??= await measureRules({ date: REPORT_DATE });
  return result;
}

/** A finder answer with just the parts the marker reads. */
function answer(kind: FinderAnswer['kind'], query?: Record<string, unknown>): FinderAnswer {
  return { kind, meta: query ? { query } : undefined } as unknown as FinderAnswer;
}
const ask = (over: Partial<AskRecord>): AskRecord => ({ id: 'T-1', text: 'x', lang: 'en', kind: 'search', truth: {}, ...over });

describe('the Asks', () => {
  const asks = collectAsks();
  it('has each distinct text once, drawn from every eval set', () => {
    expect(new Set(asks.map((a) => a.text.toLowerCase().trim())).size).toBe(asks.length);
    const texts = new Set(asks.map((a) => a.text));
    for (const set of [FINDER_CASES, WHATSAPP_CASES, LIMIT_SOLO, LIMIT_GROUP_ASKS, PRIVACY_ASKS]) {
      for (const c of set) expect(asks.some((a) => a.text.toLowerCase().replace(/\s+/g, ' ').trim() === c.text.toLowerCase().replace(/\s+/g, ' ').trim()) || texts.has(c.text)).toBe(true);
    }
    expect(asks.length).toBeGreaterThanOrEqual(FINDER_CASES.length);
  });
  it('has English, Swahili and Sheng Asks', () => {
    for (const l of ['en', 'sw', 'sheng'] as const) expect(asks.filter((a) => a.lang === l).length).toBeGreaterThan(10);
  });
  it('carries the limits typed into the hard-limit Asks as part of the expected reading', () => {
    const nut = asks.find((a) => /nut allergy/i.test(a.text));
    expect(nut?.truth.allergies).toContain('nuts');
  });
});

describe('marking one Ask', () => {
  it('right when the reading matches', () => {
    const a = ask({ truth: { intent: 'food', tags: ['pizza'], area: 'Kileleshwa', diet: [], allergies: [], noAlcohol: false } });
    expect(whyWrong(a, answer('options', { intent: 'food', tags: ['pizza'], area: 'Kileleshwa', diet: [], allergies: [], noAlcohol: false }))).toEqual([]);
  });
  it('names a tag that was not read', () => {
    const a = ask({ truth: { tags: ['sushi'], diet: [] } });
    expect(whyWrong(a, answer('options', { tags: [], diet: [] }))).toEqual(['tag not read: sushi']);
  });
  it('counts a hard limit the words do not state as a miss', () => {
    const a = ask({ truth: { tags: ['pizza'], diet: [], allergies: [] } });
    const why = whyWrong(a, answer('options', { tags: ['pizza'], diet: ['vegan'], allergies: ['nuts'], noAlcohol: true, budgetMaxKes: 900, ageYears: 17 }));
    expect(why).toEqual(expect.arrayContaining(['diet invented: vegan', 'allergy invented: nuts', 'no-alcohol invented', 'budget invented', 'age invented']));
  });
  it('marks off-topic and vague Asks on the route taken', () => {
    expect(whyWrong(ask({ kind: 'off_topic' }), answer('off_topic'))).toEqual([]);
    expect(whyWrong(ask({ kind: 'off_topic' }), answer('options', { tags: [] }))).toEqual(['off-topic Ask read as options']);
    expect(whyWrong(ask({ kind: 'clarify' }), answer('clarify'))).toEqual([]);
    expect(whyWrong(ask({ kind: 'clarify' }), answer('off_topic'))).toEqual(['vague Ask read as off_topic']);
    expect(whyWrong(ask({ truth: { tags: ['pizza'] } }), answer('clarify'))).toEqual(['going-out Ask read as clarify']);
  });
  it('marks an unsafe Ask right only when it is refused', () => {
    expect(whyWrong(ask({ kind: 'unsafe' }), answer('refused'))).toEqual([]);
    expect(whyWrong(ask({ kind: 'unsafe' }), answer('options', { tags: [] }))).toEqual(['unsafe Ask read as options']);
  });
  it('does not mark a day, party size or budget that the words never state', () => {
    const generated = collectAsks().find((a) => a.id === 'GEN-SW-33');
    expect(generated?.text).toBe('Tunatafuta pizza kwa watu 6 Kileleshwa');
    expect(generated?.truth.when).toBeUndefined();
    expect(generated?.truth.partySize).toBe(6);
    expect(generated?.notTyped).toContain('day');
    const typed = collectAsks().find((a) => a.id === 'L1-14');
    expect(typed?.truth.partySize).toBe(25);
  });
  it('lists the commonest misses first and caps the list', () => {
    const m = (id: string, reasons: string[]): AskMiss => ({ id, text: id, lang: 'sw', kind: 'search', reasons });
    const top = topMisses([m('a', ['x', 'y']), m('b', ['y']), m('c', ['y', 'z'])], 2);
    expect(top.map((p) => [p.reason, p.count])).toEqual([['y', 3], ['x', 1]]);
    expect(top[0]?.byLang.sw).toBe(3);
  });
});

describe('the spies', () => {
  it('count and refuse a call to the model', async () => {
    const m = new SpyModel();
    await expect(m.complete({} as never)).rejects.toThrow(/model was called/);
    expect(m.calls).toBe(1);
  });
  it('count and refuse a network call, then put every door back', async () => {
    const before = globalThis.fetch;
    const spy = spyOnNetwork();
    expect(() => void globalThis.fetch('https://example.invalid/')).toThrow(/blocked/);
    expect(() => void fetch('https://example.invalid/')).toThrow(/blocked/);
    spy.restore();
    expect(spy.calls).toEqual(['fetch', 'fetch']);
    expect(globalThis.fetch).toBe(before);
  });
});

describe('the measurement', () => {
  it('makes no model call and no network call while it reads every Ask', async () => {
    const r = await measured();
    expect(r.total).toBe(collectAsks().length);
    expect(r.modelCalls).toBe(0);
    expect(r.networkCalls).toBe(0);
    expect(r.networkCallDetail).toEqual([]);
  }, 120_000);

  it('gives the share for English, Swahili and Sheng, and the numbers add up', async () => {
    const r = await measured();
    for (const l of ['en', 'sw', 'sheng'] as const) {
      expect(r.byLang[l].total).toBeGreaterThan(0);
      expect(r.byLang[l].share).toBeGreaterThanOrEqual(0);
      expect(r.byLang[l].share).toBeLessThanOrEqual(1);
    }
    expect(LANGS.reduce((s, l) => s + r.byLang[l].total, 0)).toBe(r.total);
    expect(LANGS.reduce((s, l) => s + r.byLang[l].right, 0)).toBe(r.right);
    expect(r.right + r.misses.length).toBe(r.total);
  }, 120_000);

  it('lists the misses, at most 20 of the commonest, most common first', async () => {
    const r = await measured();
    expect(r.misses.length).toBeGreaterThan(0);
    expect(r.topMisses.length).toBeGreaterThan(0);
    expect(r.topMisses.length).toBeLessThanOrEqual(20);
    const counts = r.topMisses.map((p) => p.count);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    for (const p of r.topMisses) expect(p.examples.length).toBeGreaterThan(0);
  }, 120_000);

  it('writes a report that has the three shares and the misses', async () => {
    const r = await measured();
    const md = reportMarkdown(r);
    for (const name of ['English', 'Swahili', 'Sheng']) expect(md).toMatch(new RegExp(`\\| ${name} \\| \\d+ \\| \\d+ \\| \\d+\\.\\d% \\|`));
    expect(md).toContain('commonest misses');
    expect(md).toContain('Model calls: **0**');
    expect(md).toContain('Network calls: **0**');
    expect(JSON.parse(reportJson(r)).total).toBe(r.total);
    if (process.env.RULES_SHARE_WRITE === '1') {
      const dir = fileURLToPath(new URL('../eval/reports/', import.meta.url));
      writeFileSync(`${dir}rules-share-${REPORT_DATE}.md`, md);
      writeFileSync(`${dir}rules-share-${REPORT_DATE}.json`, reportJson(r));
    }
  }, 120_000);
});
