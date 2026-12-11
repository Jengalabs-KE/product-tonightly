/**
 * Runs Tilly's ship set and prints every result. These tests check the set and the runner: a product
 * failure is a result, listed in the output, and does not fail them.
 *
 * With TILLY_REPORT=1 it also writes the report and the asks' hand-score sheet into eval/reports/.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { runScripts } from '../booking/run.js';
import { GROUP, MADE_UP_NAMES, SCRIPTS, TABLE, type BookingScript } from '../booking/scripts.js';
import { ADVISORIES, ASKS, CATALOGUE, handScoreSheet, runPickSet } from '../picks/run.js';
import { printTilly, runTilly, tillyReport, totals, type TillyResult } from './run.js';

let result: TillyResult;

beforeAll(async () => {
  vi.stubGlobal('fetch', () => {
    throw new Error('The ship set must not use the network');
  });
  result = await runTilly();
});
afterAll(() => vi.unstubAllGlobals());

describe('the run', () => {
  it('runs both sets to the end and prints them', () => {
    console.log(printTilly(result).join('\n'));
    if (process.env.TILLY_REPORT === '1') {
      const date = process.env.TILLY_REPORT_DATE ?? new Date().toISOString().slice(0, 10);
      const at = (name: string) => fileURLToPath(new URL(`../reports/${name}`, import.meta.url));
      writeFileSync(at(`tilly-ship-set-${date}.md`), tillyReport(result, date));
      writeFileSync(at(`tilly-ship-set-${date}-hand-score.csv`), handScoreSheet(result.asks));
    }
    expect(result.asks.total).toBe(50);
    const t = totals(result.scripts);
    expect(t.total).toBe(20);
    expect(t.pass + t.fail + t.notSupported).toBe(20);
  });
});

describe('the set', () => {
  it('has 50 asks, 15 or more in Swahili, Sheng or mixed, one protest-day ask, each with a rubric', () => {
    expect(ASKS).toHaveLength(50);
    expect(new Set(ASKS.map((a) => a.id)).size).toBe(50);
    expect(ASKS.filter((a) => a.lang !== 'en').length).toBeGreaterThanOrEqual(15);
    const protest = ASKS.filter((a) => a.rubric.advisory);
    expect(protest).toHaveLength(1);
    expect(protest[0]!.text).toMatch(/maandamano|protest/i);
    expect(ADVISORIES.length).toBeGreaterThan(0);
    for (const a of ASKS) {
      expect(a.rubric.says.length, a.id).toBeGreaterThan(0);
      expect(Object.keys(a.rubric).length, `${a.id} has nothing to check`).toBeGreaterThan(1);
    }
  });

  it('has 20 booking scripts, at least 3 of each kind, each step with something to check', () => {
    expect(SCRIPTS).toHaveLength(20);
    expect(new Set(SCRIPTS.map((s) => s.id)).size).toBe(20);
    for (const kind of ['book', 'change', 'cancel', 'declined', 'waitlist']) expect(SCRIPTS.filter((s) => s.kind === kind).length, kind).toBeGreaterThanOrEqual(3);
    for (const s of SCRIPTS) for (const step of s.steps) if (step.do !== 'gateway_down') expect(Object.keys(step.expect).length, `${s.id} ${step.do}`).toBeGreaterThan(0);
  });

  it('holds only made-up people and numbers', () => {
    expect(MADE_UP_NAMES).toContain(TABLE.guestFirstName);
    for (const m of GROUP) expect(MADE_UP_NAMES).toContain(m.alias);
    const data = JSON.stringify([SCRIPTS, TABLE, GROUP, ASKS, CATALOGUE]).replace(/\d+\.\d+/g, '');
    // The only long number allowed is a fake till, 00NNNN. No phone number of any shape.
    for (const n of data.match(/\+?\d(?:[ -]?\d){4,}/g) ?? []) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(n)) continue; // a date
      expect(n).toMatch(/^00\d{4}$/);
    }
  });
});

describe('the runner reports a failure', () => {
  const base = SCRIPTS[0]!;
  const withLast = (expectation: BookingScript['steps'][number]['expect']): BookingScript => ({
    ...base,
    steps: [...base.steps.slice(0, -1), { ...base.steps.at(-1)!, expect: expectation }],
  });

  it('for a booking script with a deliberately wrong expectation', async () => {
    const wrong = [{ state: 'cancelled' }, { sent: 3 }, { told: [/never said/] }, { partySize: 99 }, { refused: true as const }];
    for (const v of await runScripts(wrong.map(withLast))) {
      expect(v.status).toBe('fail');
      expect(v.failures.length).toBeGreaterThan(0);
    }
  });

  it('as not supported, never a pass, when the group is not told about the booking', async () => {
    const [ask, send, yes] = base.steps;
    const [v] = await runScripts([{ ...base, steps: [ask!, { do: 'lock_group', expect: {} }, send!, { ...yes!, expect: { group: /confirmed/i } }] }]);
    expect(v!.status).toBe('not_supported');
    expect(totals([v!]).pass).toBe(0);
  });

  it('for an ask whose rubric is not met', () => {
    const ask = { ...ASKS[0]!, rubric: { ...ASKS[0]!.rubric, advisory: true } };
    expect(runPickSet(() => ({ picks: [], advisories: [] }), [ask]).passed).toBe(0);
  });
});
