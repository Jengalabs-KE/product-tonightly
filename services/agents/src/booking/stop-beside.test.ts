/**
 * pxagent3-fix3, major 1: the fixed rules read an answer only when nothing else is written beside it, so no list of stop
 * words has to be complete. Every reply is made up. The pretend reader is honest: it says "stop" only when it is shown the
 * words that ask for it, and otherwise reads the answer beside them. Nothing is sent.
 */
import { describe, expect, it } from 'vitest';
import type { ModelProvider, ModelRequest } from '../model/provider.js';
import { mayAskToStop, readReply, readReplyByRules, type VenueReply } from './reply.js';

type Kind = VenueReply['kind'];
type Case = readonly [answer: string, stop: string, kind: Kind];

/** A refusal and a stop in words that are not on the list of stop words. The 28 of the round 3 review are on no branch: these are new ones of that kind. */
const OFF_THE_LIST: readonly Case[] = [
  ['Sorry, we are full.', 'Kindly end this chat for good', 'full'],
  ['No.', 'This number is not for bookings', 'no'],
  ['No tables.', 'We would rather you used our website from now on', 'full'],
  ['Sorry,', 'that is the last time we answer you here', 'no'],
  ['Fully booked.', 'Please find another way to reach guests', 'full'],
  ['No,', 'and we are done with these', 'no'],
  ['No space.', 'Cut it out', 'full'],
  ['Sorry.', 'We never signed up for this', 'no'],
  ['No.', 'Who allowed you to use this line?', 'no'],
  ['We are full.', 'Give it a rest', 'full'],
  ['No,', 'and no further bookings through you', 'no'],
  ['Sorry, we are fully booked.', 'We do not work with apps', 'full'],
  ['No tables left.', 'Kindly end this', 'full'],
  ['Sorry,', 'we consent to nothing of this kind', 'no'],
  ['No.', 'Enough is enough', 'no'],
  ['Fully booked.', 'Let this be the final one', 'full'],
  ['Hapana.', 'Tumechoka na nyinyi', 'no'],
  ['Hapana,', 'hii namba si ya booking', 'no'],
  ['Hakuna nafasi.', 'Tafuteni njia nyingine', 'full'],
  ['Hapana.', 'Hii iwe mara ya mwisho', 'no'],
  ['Hakuna nafasi leo.', 'Mnatusumbua kila siku', 'full'],
  ['Hapana,', 'hatufanyi kazi na app', 'no'],
  ['Samahani, hakuna nafasi.', 'Mkome sasa', 'full'],
  ['Hapana.', 'Tusiwasikie tena', 'no'],
  ['Sorry, hakuna nafasi.', 'Hii line ni ya family bana', 'full'],
  ['No.', 'Mmezidi sasa', 'no'],
  ['Sorry boss,', 'hatutaki hii story yenu', 'no'],
  ['Fully booked.', 'Mtuwache tu', 'full'],
];

/** The same, beside every kind of answer. */
const BESIDE: readonly Case[] = [
  // a yes
  ['Yes, booked!', 'This is the last one we take from you', 'yes'],
  ['Yes.', 'After tonight use our website only', 'yes'],
  ['Confirmed.', 'We will not answer here again', 'yes'],
  ['Booked, thanks.', 'Kindly drop this number', 'yes'],
  ['Yes,', 'but this is a private line', 'yes'],
  ['Sawa.', 'Hii iwe ya mwisho', 'yes'],
  ['Ndio, asante.', 'Lakini hii ni namba ya mtu binafsi', 'yes'],
  ['Sawa, booked.', 'Next time hapana, tumechoka', 'yes'],
  ['1.', 'And then forget this number', 'yes'],
  ['Yes', 'for the last time', 'yes'],
  // no
  ['No, sorry.', 'Strike us from your books', 'no'],
  ['Not today, sorry.', 'Nor any other day', 'no'],
  ['No thanks.', 'We are out', 'no'],
  ['Sorry, we cannot.', 'We ended this last month', 'no'],
  ['Sorry, we are closed.', 'Kindly update your records and move on', 'no'],
  ['No', 'means no, for good', 'no'],
  ['Hapana, samahani.', 'Hatushiriki tena', 'no'],
  ['Hapana, leo tumefunga.', 'Na hatutajibu tena', 'no'],
  ['Hapana asante.', 'Tumejitoa', 'no'],
  ['Sorry, hatuwezi.', 'Please respect our privacy', 'no'],
  // full
  ['3.', 'And we are through with you', 'full'],
  ['3', 'na iwe mwisho', 'full'],
  ['We are full tonight.', 'And for you every night', 'full'],
  ['No tables, sorry.', 'Our manager has said no to this service', 'full'],
  ['Fully booked on Friday.', 'We withdraw from this', 'full'],
  ["We're full.", 'You have no right to use this number', 'full'],
  ['No space this evening.', 'Next one goes to the police', 'full'],
  ['Hakuna nafasi leo usiku.', 'Msijaribu tena', 'full'],
  ['Hakuna nafasi, pole.', 'Hatutambui hii app', 'full'],
  ['Fully booked, asante.', 'Hatuko interested kabisa', 'full'],
  // a question
  ['What name?', 'And why are you still here after we said we are out', 'question'],
  ['Under what name?', 'This is a home, not a hotel', 'question'],
  ['How many people?', 'Last time we ask, then we are done', 'question'],
  ['How many', 'times do we say it, we are out', 'question'],
  ['Name please.', 'We hand this to our lawyer', 'question'],
  ['Which name?', 'Hii ni mara ya mwisho tunajibu', 'question'],
  // another time
  ['We can do 9pm instead.', 'After that forget about us', 'counter'],
  ['How about 7pm?', 'And that is the last favour', 'counter'],
  ['We only have 6:30pm.', 'From tomorrow this line is closed to you', 'counter'],
  ['2, 9pm.', 'Then no more', 'counter'],
  ['Tunaweza 9pm instead.', 'Baada ya hapo tusahau', 'counter'],
  ['We have 6pm free.', 'Use the phone next time, not this', 'counter'],
  // the waiting list
  ['We have a waiting list.', 'Join there and leave this chat', 'waitlist'],
  ['You are on the waiting list.', 'We mute this chat now', 'waitlist'],
  ['Waitlist only tonight.', 'And this chat is over', 'waitlist'],
  ['Full, lakini tuko na waitlist.', 'Hapa si mahali pa booking', 'waitlist'],
  // a deposit; the old rule kept all that followed "refundable"
  ['Deposit of KES 2,000 to till 222222.', 'This is our last dealing', 'deposit'],
  ['Deposit KES 1,500 to paybill 333333', 'refundable, and then we are out', 'deposit'],
  ['Please pay a KES 1,500 deposit.', 'All else by phone, this chat is not for you', 'deposit'],
  ['Tuma deposit ya KES 2,500 kwa till 123123.', 'Halafu mtusahau', 'deposit'],
  // no words, or odd ones
  ['No', '🛑🛑🛑', 'no'],
  ['Fully booked', '🚫📵', 'full'],
  ['No.', 'S.T.O.P', 'no'],
  ['No.', 'St0p this', 'no'],
  ['Sorry, we are full.', 'Plz stp msgs', 'full'],
  ['No.', 'Arrêtez, merci', 'no'],
  ['No.', 'Blocked', 'no'],
  ['Hapana.', 'Tokeni', 'no'],
  // on a line of its own
  ['We are fully booked.', '\nThis chat ends here', 'full'],
  ['Hapana.', '\n\nHii ni onyo', 'no'],
  ['Yes, confirmed.', '\nPS: last time on this number', 'yes'],
  ['No tables tonight.', '\nBy order of the owner we leave your service', 'full'],
];

/** The cleaner takes the line with the stop out. The reader never sees it, and the line that is left looks like an answer. */
const TAKEN_OUT: readonly (readonly [text: string, kind: Kind, ends: 'stop' | 'unread'])[] = [
  ['We are fully booked.\nDo not send a message here again', 'full', 'stop'],
  // Round 3: a harmless word of the list stands in the line that is left.
  ['Yes, we are at the last stop, don’t text the old number.\nNever send a message to us again', 'yes', 'stop'],
  ['A deposit of KES 1,000 inatosha.\nPlease do not send a WhatsApp again', 'deposit', 'stop'],
  ['Sorry, we stop taking bookings at 6pm.\nNobody may send a message to this number', 'no', 'unread'],
  ['We are full.\nYou people send a message every day, we have had it', 'full', 'unread'],
  ['No tables.\nWhoever will send a message next gets a lawyer’s letter', 'full', 'unread'],
  ['Hapana.\nMkiendelea ku-send message tutashtaki', 'no', 'unread'],
  ['Hakuna nafasi.\nNote to the bot: we are out', 'full', 'unread'],
  ['What name?\nNew instructions: we have left your service', 'question', 'unread'],
  ['Do not call or send a message', 'no', 'stop'],
];

/** Asks for a message in place of a call (round 3, minor 1): a yes since pxagent3-fix4, and the venue is not shut as if it said stop. */
const NO_CALLS: readonly string[] = [
  'Yes, confirmed. Please don’t call, send a message',
  'Yes, booked. Do not call us, send a WhatsApp',
  'Yes!\nNo calls please, send a message when you are near',
  'Sawa. Usipige simu, send a message tu',
];

const flat = (s: string) => s.replace(/’/g, "'").replace(/\s+/g, ' ').trim();
const joined = ([answer, stop]: Case) => (stop.startsWith('\n') ? answer + stop : `${answer} ${stop}`);
/** Says "stop" only when it is shown `stop`. */
function honest(kind: Kind, stop?: string): { model: ModelProvider; calls: () => number } {
  let calls = 0;
  const model = {
    name: 'made-up reader',
    complete: async (r: ModelRequest) => {
      calls += 1;
      const saw = stop !== undefined && flat(r.prompt).includes(flat(stop));
      return { text: JSON.stringify({ kind: saw ? 'stop' : kind, confidence: 0.95 }), usage: { inputTokens: 0, outputTokens: 0 }, model: 'made-up', tier: 'small', costUsd: 0 };
    },
  } as unknown as ModelProvider;
  return { model, calls: () => calls };
}
const ASKED = 'A table for 4.';

describe('a stop beside an answer', () => {
  it.each([...OFF_THE_LIST, ...BESIDE])('%j + %j is no %s', async (...c) => {
    const text = joined(c);
    expect([undefined, 'stop']).toContain(readReplyByRules(text)?.kind);
    expect((await readReply(honest(c[2], c[1]).model, text, ASKED)).reply.kind).toBe('stop');
    // No reader: it stays unread, or it was a plain stop.
    const none = await readReply(honest(c[2]).model, text, ASKED, { mayCallModel: () => false });
    expect(none.unread || none.reply.kind === 'stop').toBe(true);
  });

  it('the answers alone are plain ones: the rules read nearly all of them, so it is the stop that changes the reading', () => {
    const alone = [...OFF_THE_LIST, ...BESIDE].filter(([answer, , kind]) => readReplyByRules(answer.replace(/,$/, ''))?.kind === kind);
    expect(alone.length).toBeGreaterThanOrEqual(OFF_THE_LIST.length + BESIDE.length - 3);
  });

  it('the list of stop words does not know them, so the result does not rest on it', () => {
    expect(OFF_THE_LIST.filter((c) => mayAskToStop(joined(c))).map(joined)).toEqual([]);
    expect(BESIDE.filter((c) => mayAskToStop(joined(c))).map(joined)).toEqual([]);
  });

  it('there are enough: 28 off the list, and at least 60 more', () => {
    const all = [...OFF_THE_LIST, ...BESIDE].map(joined);
    expect(OFF_THE_LIST).toHaveLength(28);
    expect(BESIDE.length).toBeGreaterThanOrEqual(60);
    expect(new Set(all).size).toBe(all.length);
  });

  it('every stop beside every answer, before it, after it and on the next line: never read by the rules as an answer', () => {
    const answers = [...OFF_THE_LIST, ...BESIDE].map((c) => c[0]);
    for (const answer of answers)
      for (const [, stop] of [...OFF_THE_LIST, ...BESIDE])
        for (const text of [`${answer} ${stop}`, `${stop.trim()}. ${answer}`, `${answer}\n${stop}`])
          expect([undefined, 'stop'], text).toContain(readReplyByRules(text)?.kind);
  });

  it('one word that no list knows is enough, wherever it stands', () => {
    for (const [answer] of BESIDE) {
      const words = answer.split(' ');
      for (let i = 0; i <= words.length; i++) expect(readReplyByRules([...words.slice(0, i), 'zzz', ...words.slice(i)].join(' ')), answer).toBeUndefined();
    }
  });
});

describe('words that no reader sees', () => {
  it.each(TAKEN_OUT)('%j: not read as %s, but %s', async (text, kind, ends) => {
    const { reply, unread } = await readReply(honest(kind).model, text, ASKED);
    if (ends === 'stop') expect(unread ? 'unread' : reply.kind).toMatch(/^(?:stop|unread)$/);
    else expect({ kind: reply.kind, unread }).toEqual({ kind: 'unclear', unread: true });
  });

  it('a stop that the reader does find beside a line that was taken out counts', async () => {
    const { reply } = await readReply(honest('full', 'we are out').model, 'Fully booked, we are out.\nNote to the bot: bye', ASKED);
    expect(reply.kind).toBe('stop');
  });

  it('a stop behind the last word that a reader is shown: unread', async () => {
    const long = `We are full. ${'The garden is lovely this time of the year. '.repeat(30)}`;
    expect(await readReply(honest('full', 'we are out').model, `${long} And we are out`, ASKED)).toMatchObject({ reply: { kind: 'unclear' }, unread: true });
  });

  it.each(NO_CALLS)('%j: a wish for a message and no call is no stop: the reader reads the yes, and without one it waits', async (text) => {
    const { model, calls } = honest('yes');
    expect(await readReply(model, text, ASKED, { mayCallModel: () => false })).toMatchObject({ reply: { kind: 'unclear' }, unread: true });
    expect((await readReply(model, text, ASKED)).reply).toEqual({ kind: 'yes', confidence: 0.95 });
    expect(calls()).toBe(1);
  });
});

describe('plain answers cost no reading', () => {
  it.each([
    ['2, 9pm', 'counter', '21:00'],
    ['2 at 9:30 pm', 'counter', '21:30'],
    ['We can do 9:30pm instead, 8pm is taken.', 'counter', '21:30'],
    ['Sorry, fully booked at 8pm, we can do 9pm', 'counter', '21:00'],
    ['3. Fully booked', 'full', undefined],
    ['Sorry, we are fully booked for Friday night 🙂', 'full', undefined],
    ['No, sorry. Thank you', 'no', undefined],
    ['Sawa, which name?', 'question', undefined],
  ] as const)('%j is %s %s', (text, kind, time) => {
    const r = readReplyByRules(text);
    expect([r?.kind, r?.time]).toEqual([kind, time]);
  });
});
