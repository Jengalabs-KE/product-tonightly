import { describe, expect, it } from 'vitest';
// Imported the way run-suites.ts imports its sets (a .js path from this folder).
import { FACT_FIELDS, FACT_RECORDS, FACT_SET, fieldOf, recordOf } from './fact-set.js';

const EXAMPLE_KINDS = ['open-now', 'parking', 'dress-code', 'how-much'] as const;

describe('fact-question set (pbp11)', () => {
  it('count and ids: exactly 100 cases with unique ids', () => {
    expect(FACT_SET).toHaveLength(100);
    expect(new Set(FACT_SET.map((c) => c.id)).size).toBe(100);
    expect(new Set(FACT_SET.map((c) => c.question)).size, 'no two cases ask the same question').toBe(100);
  });

  it('pinned labels: a record edit that flips a case shows up here', () => {
    const filled = FACT_SET.filter((c) => c.expect !== 'not confirmed').length;
    const sw = FACT_SET.filter((c) => c.lang === 'sw').length;
    expect({ filled, empty: 100 - filled, sw }).toMatchSnapshot();
    expect(FACT_SET.map((c) => `${c.id} ${c.lang} ${c.expect === 'not confirmed' ? 'not confirmed' : c.expect.field}`)).toMatchSnapshot();
  });

  it('every case points at a record and names its field or "not confirmed"', () => {
    for (const c of FACT_SET) {
      const r = recordOf(c);
      expect(c.question, c.id).toContain(r.name);
      if (c.expect === 'not confirmed') continue;
      expect(FACT_FIELDS).toContain(c.expect.field);
      expect(c.expect.field, c.id).toBe(fieldOf(c));
    }
  });

  it('filled field: a named field is filled on its record, with a source and a check date', () => {
    for (const c of FACT_SET) {
      if (c.expect === 'not confirmed') continue;
      const fact = recordOf(c).facts[c.expect.field];
      expect(fact, c.id).toBeDefined();
      expect(fact!.value.length).toBeGreaterThan(0);
      expect(fact!.source.length).toBeGreaterThan(0);
      expect(fact!.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('empty field: 25 or more cases hit an empty field, and each expects "not confirmed" (and only those)', () => {
    const empty = FACT_SET.filter((c) => recordOf(c).facts[fieldOf(c)] === undefined);
    expect(empty.length).toBeGreaterThanOrEqual(25);
    for (const c of empty) expect(c.expect, c.id).toBe('not confirmed');
    for (const c of FACT_SET.filter((x) => x.expect === 'not confirmed')) expect(recordOf(c).facts[fieldOf(c)], c.id).toBeUndefined();
  });

  it('coverage: English and Swahili, and the four example kinds over filled and empty fields', () => {
    expect(new Set(FACT_SET.map((c) => c.lang))).toEqual(new Set(['en', 'sw']));
    expect(FACT_SET.filter((c) => c.lang === 'sw').length).toBeGreaterThanOrEqual(25);
    for (const k of EXAMPLE_KINDS) {
      const of = FACT_SET.filter((c) => c.kind === k);
      expect(of.some((c) => c.expect === 'not confirmed'), `${k} empty`).toBe(true);
      expect(of.some((c) => c.expect !== 'not confirmed'), `${k} filled`).toBe(true);
      for (const lang of ['en', 'sw'] as const) {
        expect(of.some((c) => c.lang === lang && c.expect === 'not confirmed'), `${k} ${lang} empty`).toBe(true);
        expect(of.some((c) => c.lang === lang && c.expect !== 'not confirmed'), `${k} ${lang} filled`).toBe(true);
      }
    }
  });

  it('events are asked when they start, not whether they are open', () => {
    for (const c of FACT_SET.filter((x) => x.kind === 'open-now' && recordOf(x).kind === 'event')) expect(c.question, c.id).not.toMatch(/open|wazi/i);
  });

  it('every record is used, and nothing in it looks like a real phone number or a link', () => {
    expect(new Set(FACT_SET.map((c) => c.recordId))).toEqual(new Set(FACT_RECORDS.map((r) => r.id)));
    const text = JSON.stringify([FACT_RECORDS, FACT_SET]);
    expect(text).not.toMatch(/\+?254\s?\d|\b0[17]\d{8}\b|https?:\/\/|www\./);
  });
});
