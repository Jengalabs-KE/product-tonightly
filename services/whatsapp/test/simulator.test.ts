import { describe, expect, it } from 'vitest';
import { runFallback, runFullPlan } from '../src/sim/scenario.js';

describe('simulator', () => {
  it('plays the full plan: invite, votes, It\'s on, venue booking with counter-offer, poster, reminder, STOP', async () => {
    const r = await runFullPlan();
    expect(r.checks).toEqual(Object.fromEntries(Object.keys(r.checks).map((k) => [k, true])));
    expect(r.lines.filter((l) => l.kind === 'step')).toHaveLength(9);
    expect(r.cost.spentUsd).toBeLessThan(0.05);
  });
  it('plays the wa.me fallback for a venue that has not opted in', async () => {
    const r = await runFallback();
    expect(r.checks).toEqual({ deepLinkOffered: true, nothingSentToVenue: true });
  });
});
