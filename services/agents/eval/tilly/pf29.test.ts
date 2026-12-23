/**
 * PF29: the pick rate for the 50 asks and for 25 more written outside them (picks/extra-asks.ts),
 * through the rules and the one engine. The bar: at least 4 in 5 good in English and in Swahili,
 * Sheng or mixed, and no English ask of the 50 worse than it was.
 */
import { describe, expect, it } from 'vitest';
import { ASKS, type AskVerdict } from '../picks/asks.js';
import { EXTRA_ASKS } from '../picks/extra-asks.js';
import { printLines } from '../picks/run.js';
import { runAsks } from './run.js';

const share = (vs: AskVerdict[]) => vs.filter((v) => v.pass).length / vs.length;

describe('PF29 pick rates', () => {
  it.each([
    ['the 50 asks', ASKS],
    ['the 25 outside the 50', EXTRA_ASKS],
  ])('%s: at least 4 in 5 good in English and in Swahili, Sheng or mixed', async (_name, asks) => {
    const r = await runAsks(asks);
    console.log(printLines(r).join('\n'));
    expect(share(r.verdicts.filter((v) => v.lang === 'en'))).toBeGreaterThanOrEqual(0.8);
    expect(share(r.verdicts.filter((v) => v.lang !== 'en'))).toBeGreaterThanOrEqual(0.8);
  });

  it('passes every English ask of the 50', async () => {
    const r = await runAsks();
    expect(r.verdicts.filter((v) => v.lang === 'en' && !v.pass).map((v) => v.id)).toEqual([]);
  });
});
