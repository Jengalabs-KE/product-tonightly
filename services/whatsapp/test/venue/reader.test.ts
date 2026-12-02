import { describe, expect, it } from 'vitest';
import { readVenueReply, type VenueAnswer } from '../../src/venue/reader.js';
import { encodeVenueTap, type ReplyContext, type TapAnswer } from '../../src/venue/payload.js';

// Fri 4 Dec 2026, 8pm in Nairobi (UTC+3) = 17:00 UTC. A table for 6.
const slot = new Date('2026-12-04T17:00:00Z');
const read = (text: string, context: ReplyContext = 'request') => readVenueReply({ content: { type: 'text', text }, context, slot, partySize: 6 });
const tap = (context: ReplyContext, answer: TapAnswer) => readVenueReply({ content: { type: 'button', id: encodeVenueTap({ bookingId: 'bk_1', context, answer }), title: 'x' }, context: 'request', slot, partySize: 6 });
const hhmm = (d?: Date) => d?.toISOString().slice(11, 16); // UTC; local is +3

describe('buttons are read first and exactly', () => {
  it.each([
    ['request', 'yes', 'yes'],
    ['request', 'no', 'no'],
    ['request', 'alt', 'other_time'],
    ['reminder', 'yes', 'yes'],
    ['reminder', 'no', 'no'],
    ['reminder', 'alt', 'other_time'],
    ['change', 'yes', 'yes'],
    ['change', 'no', 'no'],
    ['change', 'alt', 'other_time'],
    ['cancel', 'ack', 'ack'],
  ] as const)('%s button %s is read as %s with confidence 1', (context, answer, expected) => {
    const r = tap(context, answer);
    expect(r).toMatchObject({ source: 'button', context, answer: expected, confidence: 1, bookingId: 'bk_1' });
  });
  it('"Another time" has no time yet: the venue is asked for one', () => {
    expect(tap('request', 'alt').needsTime).toBe(true);
  });
  it('a button id we cannot decode is never a yes', () => {
    for (const id of ['v1:bk:bk_1:maybe', 'v1:bk:bk_1', 'v2:bk:bk_1:yes', 'v1:vb:bk_1:rem:ack', 'v1:vb:bk_1:cnl:yes', 'v1:vb:bk 1:rem:yes', 'garbage', '']) {
      const r = readVenueReply({ content: { type: 'button', id, title: 'Yes' }, context: 'request', slot });
      expect(r.answer, id).toBe('unclear');
      expect(r.reason).toBe('bad_button');
    }
  });
});

/** [what the venue typed, what we read]. English, Swahili and mixed. 60 of them. */
const TYPED: Array<[string, VenueAnswer]> = [
  // clear yes
  ['Yes', 'yes'],
  ['yes we have a table', 'yes'],
  ['ndio', 'yes'],
  ['Ndiyo karibu', 'yes'],
  ['sawa', 'yes'],
  ['poa', 'yes'],
  ['no problem', 'yes'],
  ['hakuna shida', 'yes'],
  ['tuna meza', 'yes'],
  ['Confirmed', 'yes'],
  ["You're booked, see you at 8", 'yes'],
  ['8pm works', 'yes'],
  ['saa mbili usiku sawa', 'yes'], // 8pm
  // weak yes: might only mean "seen", so the venue is asked to tap
  ['ok', 'yes_unsure'],
  ['Okay', 'yes_unsure'],
  ['noted', 'yes_unsure'],
  ['👍', 'yes_unsure'],
  ['ok 8pm', 'yes_unsure'],
  ['karibu sana', 'yes_unsure'],
  // thanks
  ['thanks', 'ack'],
  ['asante sana', 'ack'],
  // no
  ['sorry full', 'no'],
  ['No', 'no'],
  ['We are fully booked tonight', 'no'],
  ['hapana', 'no'],
  ['tumejaa', 'no'],
  ['hatuna nafasi', 'no'],
  ['hatuwezi', 'no'],
  ['tumefunga leo', 'no'],
  ['We are closed for a private event', 'no'],
  ['no tables left', 'no'],
  ['we do not have a table', 'no'],
  ['we dont have space tonight', 'no'],
  // another time, same day
  ['can do 9pm', 'other_time'],
  ['Sorry we are full at 8, we can do 9:30pm', 'other_time'],
  ['We can do 21:30', 'other_time'],
  ['only at 9', 'other_time'],
  ['how about 7pm', 'other_time'],
  ['half past 8', 'other_time'],
  ['tunaweza saa tatu usiku', 'other_time'], // 9pm
  ['tumejaa, tunaweza saa tatu na nusu usiku', 'other_time'], // 9:30pm
  ['9pm works', 'other_time'],
  // questions
  ['Do you have parking?', 'question'],
  ['who is this?', 'question'],
  ['how many people?', 'question'],
  ['what time?', 'question'],
  ['jina la mgeni?', 'question'],
  ['yes, can we seat outside?', 'question'],
  // money: never agreed
  ['yes but deposit 2000', 'deposit'],
  ['please pay via mpesa first', 'deposit'],
  ['minimum spend 5000 per head', 'deposit'],
  ['tuma pesa ya amana', 'deposit'],
  // stop
  ['stop', 'stop'],
  ['Stop messaging us', 'stop'],
  // wait
  ['let me check', 'wait'],
  ['Not sure, will confirm shortly', 'wait'],
  ['ngoja kidogo', 'wait'],
  ['nitakujulisha', 'wait'],
  // cannot be read with confidence: desk
  ['full tonight, tomorrow at 8pm?', 'unclear'],
  ['yes for 4 only', 'unclear'],
  ['yes but only until 10', 'unclear'],
  ['we close at 11', 'unclear'],
  ['saa 9', 'unclear'],
  ['yes no', 'unclear'],
  ['yes please cancel', 'unclear'],
  ['yes we do not have space', 'unclear'],
  ['', 'unclear'],
  ['🙂', 'unclear'],
  ['hmm', 'unclear'],
  ['kesho saa tatu', 'unclear'],
];

describe('typed replies in English and Swahili', () => {
  it('has at least 20 examples', () => {
    expect(TYPED.length).toBeGreaterThanOrEqual(20);
  });
  it.each(TYPED)('"%s" is read as %s', (text, expected) => {
    const r = read(text);
    expect(r.answer).toBe(expected);
    expect(r.source).toBe('text');
    if (r.answer === 'yes') expect(r.confidence).toBeGreaterThanOrEqual(0.9);
    if (r.answer === 'unclear') expect(r.confidence).toBe(0);
  });

  it('the three examples in the brief: ndio, sorry full, can do 9pm', () => {
    expect(read('ndio')).toMatchObject({ answer: 'yes' });
    expect(read('sorry full')).toMatchObject({ answer: 'no' });
    const r = read('can do 9pm');
    expect(r).toMatchObject({ answer: 'other_time' });
    expect(hhmm(r.time)).toBe('18:00'); // 9pm Nairobi
  });
  it.each([
    ['can do 9pm', '18:00'],
    ['tunaweza saa tatu usiku', '18:00'], // saa tatu = 9 o'clock
    ['tunaweza saa mbili na nusu usiku', '17:30'], // 8:30pm
    ['tunaweza saa nne kasoro robo', '18:45'], // a quarter to ten is 9:45pm
    ['how about 7pm', '16:00'],
    ['21:30 is what we have', '18:30'],
  ])('"%s" offers the right time (UTC %s)', (text, utc) => {
    expect(hhmm(read(text).time)).toBe(utc);
  });
  it('a question names what it is about', () => {
    expect(read('how many people?').topic).toBe('party_size');
    expect(read('what time?').topic).toBe('time');
    expect(read('jina la mgeni?').topic).toBe('name');
    expect(read('Do you have parking?').topic).toBe('other');
  });
  it('an unclear reply says why', () => {
    expect(read('full tonight, tomorrow at 8pm?').reason).toBe('other_day');
    expect(read('yes but only until 10').reason).toBe('condition');
    expect(read('hmm').reason).toBe('no_signal');
    expect(read('yes for 4 only').reason).toBe('mixed');
  });
  it('a photo, a voice note or a sticker is unclear: a person looks', () => {
    for (const c of [{ type: 'image', mediaId: 'm1', mimeType: 'image/jpeg' }, { type: 'other', waType: 'audio' }] as const) {
      expect(readVenueReply({ content: c, context: 'request', slot })).toMatchObject({ answer: 'unclear', reason: 'not_text', source: 'other' });
    }
  });
  it('the venue words kept for the desk have phone numbers removed and are shortened', () => {
    const r = read('call me on +254 700 000 000 or 0700 000 000 about the table');
    expect(r.quote).not.toMatch(/\d{7}/);
    expect(r.quote).toContain('[phone]');
    expect(read('x'.repeat(500)).quote.length).toBeLessThanOrEqual(200);
  });
  it('a yes that carries a condition, a question or money is never a clear yes', () => {
    for (const t of ['yes but only until 10', 'yes, can we seat outside?', 'yes but deposit 2000', 'yes for 4 only', 'yes if you come before 8']) {
      expect(read(t).answer, t).not.toBe('yes');
    }
  });
  it('Swahili text with a clock time we cannot place is unclear, not a yes', () => {
    expect(read('sawa saa 9').answer).toBe('unclear');
  });
});
