import { describe, expect, it } from 'vitest';
import { SCOPE_CASES, VENUE_STOP_CASES } from '../evals/scope-cases.js';
import { classifyText } from '../src/flows/scope-guard.js';

/** Plan 03, section 6: the WhatsApp scope suite. */
describe('WhatsApp scope suite', () => {
  const results = SCOPE_CASES.map((c) => ({ ...c, got: classifyText(c.text).kind }));
  const misses = results.filter((r) => r.got !== r.expect);

  it('has at least 100 messages', () => {
    expect(SCOPE_CASES.length).toBeGreaterThanOrEqual(100);
  });

  it('routes at least 98% correctly', () => {
    const rate = (results.length - misses.length) / results.length;
    if (rate < 0.98) console.log(misses.map((m) => `${m.text} -> ${m.got} (wanted ${m.expect})`).join('\n'));
    expect(rate).toBeGreaterThanOrEqual(0.98);
  });

  it('refuses every off-topic message: it never reaches a flow that acts', () => {
    const acting = new Set(['join', 'vote_word', 'cant_make_it', 'running_late', 'stop', 'start', 'claim']);
    const leaks = results.filter((r) => r.expect === 'off_topic' && acting.has(r.got));
    expect(leaks).toEqual([]);
  });

  it('never misses a STOP', () => {
    expect(results.filter((r) => r.expect === 'stop' && r.got !== 'stop')).toEqual([]);
  });

  it('a venue mid-booking: everyday replies are never STOP, clear STOPs always are', () => {
    const wrong = VENUE_STOP_CASES.filter((c) => (classifyText(c.text, { venue: true }).kind === 'stop') !== c.stop);
    expect(wrong).toEqual([]);
  });
});
