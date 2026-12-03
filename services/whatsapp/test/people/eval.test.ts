import { describe, expect, it } from 'vitest';
import { PEOPLE_CASES } from '../../evals/people-cases.js';
import { runChat, runPeopleEvals } from '../../evals/people-run.js';

describe('the scripted chats (English, Swahili and Sheng)', () => {
  it('there are 40 or more chats in each of the three languages together, with every language present', () => {
    expect(PEOPLE_CASES.length).toBeGreaterThanOrEqual(40);
    for (const lang of ['en', 'sw', 'sheng']) expect(PEOPLE_CASES.filter((c) => c.lang === lang).length, lang).toBeGreaterThanOrEqual(10);
    expect(new Set(PEOPLE_CASES.map((c) => c.id)).size).toBe(PEOPLE_CASES.length);
  });

  it('at least 36 chats reach the step they expect, with every fact they name, and break no rule', async () => {
    const report = await runPeopleEvals();
    const failed = report.results.filter((r) => !r.pass).map((r) => `${r.id}: ${r.problems.join('; ')}`);
    console.log(`people evals: ${report.passed}/${report.total} reached the expected step`, JSON.stringify(report.byLang));
    expect(report.total).toBeGreaterThanOrEqual(40);
    expect(report.passed, failed.join('\n')).toBeGreaterThanOrEqual(36);
  });

  it('every chat reaches its step (the bar is 36; this keeps the suite honest if one starts to fail)', async () => {
    const report = await runPeopleEvals();
    expect(report.results.filter((r) => !r.pass).map((r) => `${r.id}: ${r.problems.join('; ')}`)).toEqual([]);
  });

  it('the scoring catches a chat that expects the wrong step, the wrong time or too many messages', async () => {
    const base = PEOPLE_CASES.find((c) => c.id === 'en-01')!;
    expect((await runChat({ ...base, expect: { ...base.expect, step: 'deciding' } })).pass).toBe(false);
    expect((await runChat({ ...base, expect: { ...base.expect, startsAt: '2026-12-04T18:00:00.000Z' } })).pass).toBe(false);
    expect((await runChat({ ...base, expect: { ...base.expect, in: 5 } })).problems.join()).toContain('in, expected 5');
  });
});
