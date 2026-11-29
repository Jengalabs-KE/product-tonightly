import { describe, expect, it } from 'vitest';
import { buildRecordings } from '../eval/run.js';
import { createTilly, FixtureProvider } from '../src/index.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

describe('createTilly', () => {
  it('wires a finder that answers from fixtures end to end, then books on a tap', async () => {
    const clock = new ManualClock('2026-12-03T11:00:00Z');
    const tilly = createTilly({ model: new FixtureProvider(buildRecordings()), clock, ids: new CounterIds() });
    const user = { userId: 'u1', city: 'Nairobi', channel: 'app' as const, limits: { diet: [], allergies: [], noAlcohol: false }, signedIn: true, phoneVerified: false };
    const a = await tilly.finder.ask(user, 'nyama choma near Karen tonight');
    expect(a.kind).toBe('options');
    if (a.kind !== 'options') return;
    const pick = a.options.find((o) => o.actions.some((x) => x.kind === 'request_table'))!;
    const b = await tilly.booking.create({
      organiserId: 'u1',
      venueId: pick.refId,
      start: '2026-12-03T17:00:00Z',
      windowFrom: '2026-12-03T16:30:00Z',
      windowTo: '2026-12-03T18:00:00Z',
      partySize: 4,
      guestFirstName: 'Amani',
    });
    const tap = tilly.taps.issue({ userId: 'u1', action: 'send_booking_request', subjectId: b.id, scope: tilly.booking.approvalScope(b.id, 'send_booking_request') });
    await tilly.booking.handle(b.id, { type: 'user_tap', approvalId: tap.id });
    expect(b.state).toBe('waiting_reply');
    expect(tilly.audit.forUser('u1').length).toBeGreaterThan(4);
  });
});
