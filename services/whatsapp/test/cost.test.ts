import { describe, expect, it } from 'vitest';
import { CostMeter } from '../src/cost/meter.js';
import { REST_OF_AFRICA } from '../src/cost/rates.js';

const now = new Date('2026-12-04T09:00:00Z');

describe('cost meter (Kenya, Rest of Africa rates)', () => {
  it('uses the research note rates', () => {
    expect(REST_OF_AFRICA.utility).toBe(0.004);
    expect(REST_OF_AFRICA.marketing).toBe(0.0248);
    expect(REST_OF_AFRICA.confirmed).toBe(false);
  });
  it('charges utility outside the window and nothing inside it', () => {
    const m = new CostMeter(5);
    expect(m.estimate('utility', false, now)).toBe(0.004);
    expect(m.estimate('utility', true, now)).toBe(0);
    expect(m.estimate('marketing', true, now)).toBe(0.0248);
  });
  it('gives 1,000 free service replies a month, then charges', () => {
    const m = new CostMeter(100);
    for (let i = 0; i < 1000; i++) m.record(`s${i}`, 'service', m.estimate('service', true, now), now);
    expect(m.estimate('service', true, now)).toBe(0.004);
    expect(m.report(now).serviceThisMonth).toBe(1000);
    expect(m.estimate('service', true, new Date('2027-01-02T09:00:00Z'))).toBe(0);
  });
  it('counts by category and sums the day', () => {
    const m = new CostMeter(5);
    m.record('a', 'utility', 0.004, now);
    m.record('b', 'utility', 0.004, now);
    m.record('c', 'marketing', 0.0248, now);
    const r = m.report(now);
    expect(r.counts).toMatchObject({ utility: 2, marketing: 1 });
    expect(r.spentUsd).toBeCloseTo(0.0328, 6);
  });
  it('refunds failed messages and frees non-billable ones', () => {
    const m = new CostMeter(5);
    m.record('a', 'utility', 0.004, now);
    m.record('b', 'utility', 0.004, now);
    m.settle('a', 'failed');
    m.settle('b', 'delivered', { billable: false, category: 'utility', type: 'free_customer_service' });
    expect(m.report(now).spentUsd).toBe(0);
    expect(m.report(now).counts.utility).toBe(1);
  });
  it('re-prices when Meta bills a template as marketing', () => {
    const m = new CostMeter(5);
    m.record('a', 'utility', 0.004, now);
    m.settle('a', 'delivered', { billable: true, category: 'marketing' });
    expect(m.report(now).spendByCategory.marketing).toBeCloseTo(0.0248, 6);
  });
  it('warns at 70%, keeps essentials at 100%, and at 150% still never cuts booking and plan-of-tonight messages (plan 03, section 7)', () => {
    const alerts: string[] = [];
    const m = new CostMeter(0.01, (level) => alerts.push(level));
    m.record('a', 'utility', 0.004, now);
    expect(m.level(now)).toBe('ok');
    m.record('b', 'utility', 0.004, now);
    expect(m.level(now)).toBe('warn');
    m.record('c', 'utility', 0.004, now);
    expect(m.level(now)).toBe('over');
    expect(m.check('utility', { essential: false, windowOpen: false }, now).allowed).toBe(false);
    expect(m.check('utility', { essential: true, windowOpen: false }, now).allowed).toBe(true);
    expect(m.check('utility', { essential: false, windowOpen: true }, now).allowed).toBe(true); // free
    m.record('d', 'utility', 0.004, now);
    expect(m.level(now)).toBe('hard_stop');
    expect(m.check('utility', { essential: true, windowOpen: false }, now).allowed).toBe(true);
    expect(m.check('utility', { essential: false, windowOpen: false }, now).allowed).toBe(false);
    expect(m.check('marketing', { essential: false, windowOpen: true }, now).allowed).toBe(false);
    expect(alerts).toEqual(['warn', 'over', 'hard_stop']);
  });
  it('resets on the next Nairobi day (midnight is 21:00 UTC)', () => {
    const m = new CostMeter(0.004);
    m.record('a', 'utility', 0.004, new Date('2026-12-04T20:59:00Z'));
    expect(m.level(new Date('2026-12-04T20:59:30Z'))).toBe('over');
    expect(m.level(new Date('2026-12-04T21:00:00Z'))).toBe('ok');
  });
});
