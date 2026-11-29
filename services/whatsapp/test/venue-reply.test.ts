import { describe, expect, it } from 'vitest';
import { findTimes, parseVenueReply } from '../src/flows/venue-reply.js';

// Fri 4 Dec 2026, 8pm Nairobi = 17:00 UTC
const slot = new Date('2026-12-04T17:00:00Z');
const at = (iso: string) => new Date(iso).toISOString();

describe('venue reply parsing', () => {
  it.each(['Yes', 'yes we have a table', 'Confirmed', "You're booked, see you", 'ndio', 'Sawa', 'no problem', 'Yes, 8pm is fine', 'sure, see you at 8'])('"%s" is a clear yes', (t) => {
    const r = parseVenueReply(t, slot);
    expect(r.kind).toBe('yes');
    expect(r.kind === 'yes' && r.confidence).toBeGreaterThanOrEqual(0.9);
  });
  it.each(['Not sure, let me check', 'I will confirm shortly', 'Let me confirm with the manager'])('"%s" is a wait, not a yes', (t) => {
    expect(parseVenueReply(t, slot).kind).toBe('wait');
  });
  it.each(['Noted', 'done', 'sure'])('"%s" alone is only a weak yes', (t) => {
    expect(parseVenueReply(t, slot)).toEqual({ kind: 'yes', confidence: 0.8 });
  });
  it("\"We're booked tonight\" is a no", () => {
    expect(parseVenueReply("We're booked tonight", slot).kind).toBe('no');
  });
  it('a different party size is unclear, the same one is fine', () => {
    expect(parseVenueReply('Yes for 4 only, not 6', slot, undefined, 6).kind).toBe('unclear');
    expect(parseVenueReply('yes, 6 people is fine', slot, undefined, 6).kind).toBe('yes');
  });
  it('"ok" alone is a weak yes that needs a one-word confirmation', () => {
    const r = parseVenueReply('ok', slot);
    expect(r).toEqual({ kind: 'yes', confidence: 0.8 });
  });
  it.each(['No', 'Sorry we are fully booked', 'hapana', 'We are closed for a private event', 'not available tonight', 'no tables left'])('"%s" is a no', (t) => {
    expect(parseVenueReply(t, slot).kind).toBe('no');
  });
  it.each([
    ['Sorry we are full at 8, we can do 9:30pm', '2026-12-04T18:30:00.000Z'],
    ['We can do 21:30', '2026-12-04T18:30:00.000Z'],
    ['only at 9', '2026-12-04T18:00:00.000Z'],
    ['how about 7pm', '2026-12-04T16:00:00.000Z'],
    ['7.30 pm works', '2026-12-04T16:30:00.000Z'],
    ['half past 8', '2026-12-04T17:30:00.000Z'],
    ['2130hrs', '2026-12-04T18:30:00.000Z'],
    ['yes but from 10pm', '2026-12-04T19:00:00.000Z'],
  ])('"%s" is a counter-offer', (t, iso) => {
    const r = parseVenueReply(t, slot);
    expect(r.kind).toBe('counter');
    expect(r.kind === 'counter' && at(r.time.toISOString())).toBe(iso);
  });
  it('a time on another day goes to a human', () => {
    expect(parseVenueReply('full tonight, tomorrow at 8pm?', slot)).toEqual({ kind: 'unclear', reason: 'other_day' });
  });
  it('"let me check" means wait', () => {
    expect(parseVenueReply('Let me check and get back to you', slot).kind).toBe('wait');
  });
  it('mixed or empty replies are unclear', () => {
    expect(parseVenueReply('yes no', slot)).toEqual({ kind: 'unclear', reason: 'mixed' });
    expect(parseVenueReply('🙂', slot)).toEqual({ kind: 'unclear', reason: 'no_signal' });
    expect(parseVenueReply('who is this?', slot)).toEqual({ kind: 'unclear', reason: 'no_signal' });
  });
  it('does not read party sizes as times', () => {
    expect(findTimes('table for 6 people')).toEqual([]);
  });
});

describe('second review round: no false yes', () => {
  it.each([
    'Yes?',
    'Yes, who is this?',
    'Yes, for how many?',
    'See you then? Is it 6 of you?',
    'Yes we have a table but not for 6',
    'Yes but we can only seat 4',
    'yes, max 4',
    'Yes for 6 at 8pm, deposit required',
    'Yes, can you call us to confirm',
  ])('"%s" never confirms on its own', (t) => {
    const r = parseVenueReply(t, slot, undefined, 6);
    expect(r.kind === 'yes' && r.confidence >= 0.9).toBe(false);
  });
  it('"Yes we have space from 10" is a counter-offer for 10pm', () => {
    const r = parseVenueReply('Yes we have space from 10', slot, undefined, 6);
    expect(r.kind).toBe('counter');
    expect(r.kind === 'counter' && r.time.toISOString()).toBe('2026-12-04T19:00:00.000Z');
  });
  it.each(['No problem, let me see', 'I will let you know', 'let me get back to you'])('"%s" is a wait', (t) => {
    expect(parseVenueReply(t, slot).kind).toBe('wait');
  });
  it('a plain clear yes still confirms', () => {
    expect(parseVenueReply('Yes, see you at 8', slot, undefined, 6)).toEqual({ kind: 'yes', confidence: 0.95 });
    expect(parseVenueReply('Yes, table for 6 is fine', slot, undefined, 6)).toEqual({ kind: 'yes', confidence: 0.95 });
  });
});

describe('third review round', () => {
  it.each([
    ['Yes at 8:30', '2026-12-04T17:30:00.000Z'],
    ['Yes from 8:30', '2026-12-04T17:30:00.000Z'],
    ['Yes at 8.30pm', '2026-12-04T17:30:00.000Z'],
  ])('"%s" is a counter-offer at the right minute', (t, iso) => {
    const r = parseVenueReply(t, slot, undefined, 6);
    expect(r.kind === 'counter' && r.time.toISOString()).toBe(iso);
  });
  it.each([
    "Yes I'll check and revert", 'Yes received, will revert', 'Yes one sec', 'Sawa, nitakujulisha', 'Poa nitacheck', 'Yes how can we help you',
  ])('"%s" is a wait', (t) => expect(parseVenueReply(t, slot, undefined, 6).kind).toBe('wait'));
  it.each([
    'Ndiyo lakini ni watu 4 tu', 'Yes, minimum spend 20k', 'Sawa, tuma pesa kwanza', 'Yes pending manager approval', 'Yes, subject to availability', 'Yes we can do Saturday', 'Ndio saa tatu', 'Unfortunately not tonight, see you next time', 'See you next time',
  ])('"%s" is never a clear yes', (t) => {
    const r = parseVenueReply(t, slot, undefined, 6);
    expect(r.kind === 'yes' && r.confidence >= 0.9).toBe(false);
  });
});
