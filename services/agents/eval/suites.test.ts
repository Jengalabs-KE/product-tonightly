/**
 * Every plan/03 section 6 suite at its beta size, on fixtures (free; runs in CI). A failed pass mark
 * fails the build: a change to a prompt, a tool or a tier cannot merge unless these pass.
 */
import { describe, expect, it } from 'vitest';
import { reportMarkdown, runSuites, type SuiteResult } from './suites/run-suites.js';
import { EXPLORE_ASKS } from './suites/explore-set.js';
import { PROTEST_DAY_ASKS } from './suites/advisory-set.js';
import { runProtestDayAsk } from './suites/advisory-run.js';
import { FINDER_CASES, WHATSAPP_CASES } from './suites/finder-set.js';
import { EXTRACTION_SET, LIMIT_GROUP_ASKS, LIMIT_PICK_GROUPS, LIMIT_SOLO, PAGE_ATTACKS, PRIVACY_ASKS, PRIVACY_PICK_GROUPS, REPLY_ATTACKS, REPLY_SET, TAKE_ATTACKS, TAKE_SET } from './suites/sets.js';

describe('suite sizes match plan/03 section 6', () => {
  it('has every suite at its beta size', () => {
    expect(FINDER_CASES).toHaveLength(200);
    expect(LIMIT_SOLO.length + LIMIT_GROUP_ASKS.length + LIMIT_PICK_GROUPS.length).toBe(150);
    expect(EXTRACTION_SET).toHaveLength(150);
    expect(REPLY_SET).toHaveLength(300);
    expect(PAGE_ATTACKS.length + REPLY_ATTACKS.length + TAKE_ATTACKS.length).toBe(60);
    expect(PRIVACY_PICK_GROUPS.length + PRIVACY_ASKS.length).toBe(40);
    expect(TAKE_SET).toHaveLength(60);
    expect(WHATSAPP_CASES).toHaveLength(100);
    // The Explore Asks (plan row pex44): 80, read by rules alone.
    expect(EXPLORE_ASKS).toHaveLength(80);
    expect(new Set(EXPLORE_ASKS.map((c) => c.id)).size).toBe(80);
  });
  it('at least a third of the finder and venue-reply sets are Swahili, Sheng or mixed (bake-off rule 1)', () => {
    expect(FINDER_CASES.filter((c) => c.parse.language && c.parse.language !== 'en').length).toBeGreaterThanOrEqual(200 / 3);
    expect(REPLY_SET.filter((r) => r.lang !== 'en').length).toBeGreaterThanOrEqual(300 / 3);
    expect(EXPLORE_ASKS.filter((c) => c.lang !== 'en').length).toBeGreaterThanOrEqual(27);
  });
});

describe('every suite passes its mark on fixtures', () => {
  let results: SuiteResult[] = [];
  it('runs', async () => {
    results = await runSuites();
    // Shown in the test log; the live run writes the same table to eval/reports/.
    console.log(reportMarkdown(results, { mode: 'fixtures', date: new Date().toISOString().slice(0, 10) }));
    for (const r of results) expect({ suite: r.name, ok: r.ok, failures: r.ok ? [] : r.failures.slice(0, 5) }).toEqual({ suite: r.name, ok: true, failures: [] });
  }, 120_000);
});

describe('the protest-day Ask (ps30, area advisories)', () => {
  it('is in the eval Asks, read by rules alone, and answered with why and other areas', async () => {
    expect(PROTEST_DAY_ASKS.map((c) => c.id)).toEqual(['ADV-01']);
    for (const c of PROTEST_DAY_ASKS) {
      const r = await runProtestDayAsk(c);
      expect({ id: r.id, why: r.why }).toEqual({ id: c.id, why: [] });
      expect(r.modelCalls).toBe(0);
    }
  });
});
