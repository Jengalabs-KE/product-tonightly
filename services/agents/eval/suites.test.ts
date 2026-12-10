/**
 * Every plan/03 section 6 suite at its beta size, on fixtures (free; runs in CI). A failed pass mark
 * fails the build: a change to a prompt, a tool or a tier cannot merge unless these pass.
 */
import { describe, expect, it } from 'vitest';
import { pctOf, runRulesFirst, type RulesFirstShare } from './suites/rules-first.js';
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

/**
 * Rules first (ps114): the rules read an Ask they are confident about and the model is not asked. Every
 * distinct Ask in the eval sets goes through the finder twice (model reads all, rules first), on fixtures.
 */
describe('rules first: Asks that skip the model', () => {
  let share: RulesFirstShare;
  it('runs every distinct Ask both ways', async () => {
    share = await runRulesFirst();
    expect(share.unique).toBeGreaterThanOrEqual(200);
  }, 60_000);

  it('no Ask gets worse: every check the model route passes is still passed', () => {
    expect(share.worse.map((r) => `${r.ask.id} ${r.ask.text}: ${r.worse.join('; ')}`)).toEqual([]);
  });

  it('a share of the Asks skip the model, and the model is called for fewer of them', () => {
    const { goingOut, byLang } = share;
    console.log(
      `rules first: ${share.skipped} of ${share.unique} distinct Asks skip the model (${pctOf(share.skipped, share.unique)}); ` +
        `going-out Asks ${goingOut.skipped} of ${goingOut.total} (${pctOf(goingOut.skipped, goingOut.total)}); ` +
        Object.entries(byLang)
          .map(([l, t]) => `${l} ${t.skipped}/${t.total}`)
          .join(', ') +
        `; model calls ${share.modelCalls.modelRoute} -> ${share.modelCalls.rulesFirst}; ` +
        `${share.differs.length} Asks show other cards than the recorded good-model parse gave (it carries fields the words do not say)`,
    );
    expect(share.skipped).toBeGreaterThan(0);
    expect(share.modelCalls.rulesFirst).toBeLessThan(share.modelCalls.modelRoute);
  });
});
