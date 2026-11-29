import { describe, expect, it } from 'vitest';
import { PLACES } from '../src/fixtures/places.js';
import { createMockTools, ToolError } from '../src/tools/mocks/index.js';
import { ManualClock } from '../src/util/clock.js';

const clock = new ManualClock('2026-12-03T11:00:00Z');

describe('mock tools', () => {
  it('places search filters by tag and area', async () => {
    const t = createMockTools(clock);
    const r = await t.places.search({ city: 'Nairobi', tags: ['biryani'], areas: ['Parklands'] });
    expect(r.data.map((p) => p.id).sort()).toEqual(['pl_001', 'pl_002', 'pl_003', 'pl_004']);
  });

  it('events search uses the time window', async () => {
    const t = createMockTools(clock);
    const r = await t.events.search({ city: 'Nairobi', from: '2026-12-05T00:00:00+03:00', to: '2026-12-05T23:59:00+03:00', tags: ['afrobeats'] });
    expect(r.data.length).toBeGreaterThanOrEqual(5);
    expect(r.data.every((e) => e.start.startsWith('2026-12-05'))).toBe(true);
  });

  it('web search matches recorded result sets by terms and costs money', async () => {
    const t = createMockTools(clock);
    const r = await t.web.search({ query: 'sushi Westlands Nairobi', count: 4, country: 'KE' });
    expect(r.data).toHaveLength(2);
    expect(r.costUsd).toBeGreaterThan(0);
  });

  it('page fetch can time out', async () => {
    const t = createMockTools(clock);
    await expect(t.pages.fetch('https://slow-site.example/beer', { timeoutMs: 1000 })).rejects.toBeInstanceOf(ToolError);
  });

  it('whatsapp refuses venues that have not opted in', async () => {
    const t = createMockTools(clock);
    const notOpted = PLACES.find((p) => p.booking.kind === 'whatsapp' && !p.booking.optedIn)!;
    const ref = notOpted.booking.kind === 'whatsapp' ? notOpted.booking.venueRef : '';
    await expect(
      t.whatsapp.send({ to: ref, kind: 'template', template: { name: 'x', params: {} }, subjectId: 'b1', idempotencyKey: 'b1:1:x:1' }),
    ).rejects.toThrow(/opted in/);
  });

  it('fixture data holds no phone numbers', () => {
    const blob = JSON.stringify(PLACES);
    expect(blob).not.toMatch(/\+?254\s?7\d{2}/);
    expect(blob).not.toMatch(/\b07\d{8}\b/);
  });

  it('travel time is longer for farther areas', async () => {
    const t = createMockTools(clock);
    const near = await t.maps.travelMinutes({ fromArea: 'Westlands', toArea: 'Parklands', mode: 'drive', at: clock.now().toISOString() });
    const far = await t.maps.travelMinutes({ fromArea: 'Westlands', toArea: 'Karen', mode: 'drive', at: clock.now().toISOString() });
    expect(far.data).toBeGreaterThan(near.data);
  });
});
