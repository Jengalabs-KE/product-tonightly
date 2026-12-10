import { describe, expect, it } from 'vitest';
import { isBooked, ladder, requestText, type LadderFacts } from './ladder.js';
import { readReplyByRules } from './reply.js';

// Friday 11 Dec 2026, 20:00 in Nairobi (UTC+3).
const slot = new Date('2026-12-11T17:00:00Z');
const sent = new Date('2026-12-11T09:00:00Z');
const at = (min: number) => new Date(sent.getTime() + min * 60_000);
const facts = (over: Partial<LadderFacts> = {}): LadderFacts => ({
  sentAt: sent, replyWindowMin: 20, venue: 'none', call: 'not_yet', venueBookable: true, slot, ...over,
});

describe('L1 the request', () => {
  it('is one line with the numbered answers', () => {
    expect(requestText({ partySize: 6, slot, name: 'Amani Test', utcOffsetMinutes: 180 }))
      .toBe('Table for 6, Fri 8pm, Amani. Reply 1 = yes, 2 = other time, 3 = full');
    expect(requestText({ partySize: 2, slot: new Date('2026-12-12T16:30:00Z'), name: 'Zuri', utcOffsetMinutes: 180 }))
      .toBe('Table for 2, Sat 7:30pm, Zuri. Reply 1 = yes, 2 = other time, 3 = full');
  });
  it('a numbered reply is read by the rules', () => {
    expect(readReplyByRules('1')).toEqual({ kind: 'yes', confidence: 0.97 });
    expect(readReplyByRules(' 3. ')).toEqual({ kind: 'full', confidence: 0.95 });
    expect(readReplyByRules('2 we can do 9:30pm')).toEqual({ kind: 'counter', confidence: 0.92, time: '21:30' });
    // "2" with no time is not clear: the reader asks which time.
    expect(readReplyByRules('2')).toBeUndefined();
    // Other numbers are not answers.
    expect(readReplyByRules('4')).toBeUndefined();
  });
});

describe('L2 the ladder', () => {
  it('whatsapp, wait, nudge, call', () => {
    expect(ladder(facts({ sentAt: null }), at(-1)).rung).toBe('whatsapp');
    expect(ladder(facts(), at(5))).toMatchObject({ rung: 'wait', nextAt: at(20) });
    expect(ladder(facts(), at(25))).toMatchObject({ rung: 'nudge', nextAt: at(45) });
    expect(ladder(facts(), at(46))).toMatchObject({ rung: 'call', nextAt: null });
  });
  it('a call that gets no answer, or a no, goes to the next best', () => {
    expect(ladder(facts({ call: 'no_answer' }), at(60)).rung).toBe('next_best');
    expect(ladder(facts({ call: 'refused' }), at(60)).rung).toBe('next_best');
    expect(ladder(facts({ venue: 'full' }), at(10)).rung).toBe('next_best');
    expect(ladder(facts({ venue: 'no' }), at(10)).rung).toBe('next_best');
  });
  it('the hard stop caps the wait and ends the ladder', () => {
    const late = new Date(slot.getTime() - 2 * 3600_000 - 10 * 60_000);
    const v = ladder(facts({ sentAt: late }), new Date(late.getTime() + 60_000));
    expect(v.nextAt!.getTime()).toBe(slot.getTime() - 2 * 3600_000);
    expect(ladder(facts({ sentAt: late }), new Date(slot.getTime() - 2 * 3600_000)).rung).toBe('stopped');
  });
});

describe('L3 and L4', () => {
  it('a venue that is not bookable goes straight to the call', () => {
    expect(ladder(facts({ venueBookable: false, sentAt: null }), at(0)).rung).toBe('call');
  });
  it('only a reply makes a table: no amount of waiting does', () => {
    for (let m = 0; m < 8 * 60; m += 5) expect(isBooked(ladder(facts(), at(m)))).toBe(false);
    expect(isBooked(ladder(facts({ venue: 'yes' }), at(10)))).toBe(true);
    expect(ladder(facts({ call: 'confirmed' }), at(50)).line).toBe('Confirmed by you on the phone.');
  });
});
