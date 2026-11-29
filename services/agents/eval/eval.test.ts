import { afterAll, describe, expect, it } from 'vitest';
import { CASES } from './cases.js';
import { buildRecordings, runCase, runEval, type CaseResult } from './run.js';

const recordings = buildRecordings();
const results: CaseResult[] = [];

describe('evaluation set (50 requests, recorded fixtures)', () => {
  it('has 50 cases with unique ids', () => {
    expect(CASES).toHaveLength(50);
    expect(new Set(CASES.map((c) => c.id)).size).toBe(50);
  });

  it.each(CASES.map((c) => [c.id, c] as const))('%s', async (_id, c) => {
    const r = await runCase(c, recordings);
    results.push(r);
    expect(r.failures, `${c.id} "${c.text}"`).toEqual([]);
  });

  it('summary: every case passes and the cost mix is sane', async () => {
    const { summary } = await runEval();
    expect(summary.passed).toBe(summary.total);
    // The eval set leans on live search on purpose, so it costs more than the 70/25/5 target mix.
    expect(summary.costPer1000Usd).toBeLessThan(60);
  });
});

afterAll(() => {
  if (!results.length) return;
  const rows = results.map((r) => `${r.pass ? 'pass' : 'FAIL'}  ${r.id.padEnd(7)} L${r.answer.levelReached}  ${r.answer.kind.padEnd(12)} $${r.costUsd.toFixed(4)}  ${r.text}`);
  // Printed so `npm run eval` shows the routing table.
  console.log(`\nTilly finder evaluation\n${rows.join('\n')}`);
});
