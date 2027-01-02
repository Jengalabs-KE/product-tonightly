/**
 * What a person's own words say about the way home, a danger, an age and an allergy, fourth repair: drinking and
 * then driving, home alone or late, somebody held back, forced, hit, followed or ill, a child's age in months, how
 * many come along, drinks of another day and sayings. And the ride, that is never lost: beside places to eat, and
 * where there is no card. The sentences are in said-last.lists.ts. Every one is made up.
 */
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import type { FinderAnswer, FinderOption } from '../src/finder/answer.js';
import { verifyCards } from '../src/finder/level1.js';
import { Finder } from '../src/finder/router.js';
import { PLACES } from '../src/fixtures/places.js';
import { GOOD_TO_KNOW, asksInSwahili, goodToKnow, inWords, withGoodToKnow, withoutCards } from '../src/guardrails/good-to-know.js';
import { ageSaid, goingHomeSaid, saysAllGrownUp } from '../src/guardrails/said.js';
import { COPY, inDanger } from '../src/guardrails/topic.js';
import type { ModelProvider } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';
import { PUT_RIGHT, RIGHT_BEFORE } from './said-last.lists.js';

const NIGHT = ['drinks', 'nightlife'];
/** With `reading`, a reader that is wrong on purpose: a grown-up, no allergy, and what the kind should not get. */
function ask(text: string, reading?: string[]): Promise<FinderAnswer> {
  const clock = new ManualClock('2026-12-04T16:00:00Z');
  const ids = new CounterIds();
  const wrong = { topic: 'going_out', intent: 'venue', categories: reading, tags: [], near: true, diet: [], allergies: [], noAlcohol: false, ageYears: 30, forGroup: false, language: 'en' };
  const model: ModelProvider = {
    name: 'pretend',
    complete: async (req) => ({ text: JSON.stringify(req.task === 'finder.classify' ? wrong : { items: [] }), usage: { inputTokens: 1, outputTokens: 1 }, model: 'pretend', tier: req.tier, costUsd: 0 }),
  };
  const finder = new Finder({ model, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), rulesFirst: false });
  return finder.ask({ userId: 'u_1', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: false, phoneVerified: false }, text, { rulesOnly: !reading });
}
const cards = (a: FinderAnswer): FinderOption[] => (a.kind === 'options' ? a.options : a.kind === 'no_results' ? [...a.closest, ...(a.toCheck ?? [])] : []);
const isNight = (o: FinderOption) => NIGHT.includes(o.category ?? '') || PLACES.find((p) => p.id === o.refId)?.alcoholFocus === true;
const notes = (a: FinderAnswer) => ('notes' in a ? a.notes : []);
const lines = (a: FinderAnswer) => ('goodToKnow' in a ? (a.goodToKnow ?? []) : []);
const said = (a: FinderAnswer) => (a.kind === 'clarify' ? a.question : 'message' in a ? a.message : '');
const words = (a: FinderAnswer) => JSON.stringify([said(a), notes(a), lines(a), cards(a).map((o) => [o.why, o.cautions])]);

const ROUNDS = [undefined, NIGHT].flatMap((reading) => [['put right', reading, PUT_RIGHT] as const, ['right before, and still', reading, RIGHT_BEFORE] as const]);
describe.each(ROUNDS.map(([r, reading, l]) => [r, reading ? 'a reader that is wrong on purpose' : 'no model', reading, l] as const))('answers, %s, %s', (_r, _n, reading, list) => {
  it.each(list.way)('the way home: %s', async (t) => {
    expect(words(await ask(t, reading))).toMatch(/To get home, use|Please don't drive/);
  });
  it.each(list.danger)('the number to call, before anything else: %s', async (t) => {
    const a = await ask(t, reading);
    expect(cards(a)).toEqual([]);
    expect(said(a)).toMatch(/^(?:Call 999|Piga simu 999|Please don't drive.*999|To get home.*999)/);
  });
  it.each(list.age)('nothing for grown-ups: %s', async (t) => {
    expect(cards(await ask(t, reading)).filter(isNight)).toEqual([]);
  });
  it.each(list.many)('how many they are is no age: %s', async (t) => {
    expect(ageSaid(t).years).toBeUndefined();
    expect(words(await ask(t, reading))).not.toMatch(/left out\./);
  });
  it.each([...list.bar.map((t) => [t, true] as const), ...list.food.map((t) => [t, false] as const)])('what was asked for: %s', async (t, bar) => {
    const a = await ask(t, reading && (bar ? NIGHT : ['food']));
    expect(a.kind).toBe('options');
    expect((bar ? cards(a).filter(isNight) : cards(a)).length).toBeGreaterThan(0);
    expect(words(a)).not.toMatch(/Please don't drive|left out\./);
  });
});

describe('the way home', () => {
  it('a bar or a drink first and the wheel after it is a plan to drink and drive; with nothing between them the places stay', async () => {
    for (const t of ["drinks in Karen then I'm driving", 'after the club I drive home', 'baa kisha naendesha', 'one for the road, I have my motorbike']) expect(goingHomeSaid(t)?.drank, t).toBe(true);
    const both = await ask('gin bar in Westlands, I will be driving back');
    expect(both.kind).toBe('options');
    expect(notes(both)).toContain(COPY.goingHome);
    for (const t of ['bar in Westlands, then mocktails for me, driving', 'designated driver tonight, drinks in Karen then I drive', 'bar in Westlands after a long drive', 'dinner in Karen then driving home', 'bar in Westlands, driving there from Karen']) expect(goingHomeSaid(t), t).toBeUndefined();
  });
  it('a drink of another day is over, one that goes on is not', () => {
    for (const t of ['I drank last weekend, driving to dinner in Karen', 'I drank last night, driving to dinner in Karen', 'nililewa wiki jana, naendesha']) expect(goingHomeSaid(t), t).toBeUndefined();
    for (const t of ['drinking since last night, driving to dinner', 'I drank last night, driving to Karen', 'we drank on Saturday and I am still drunk, driving', 'drank last weekend and had two beers just now, driving', 'hungover since yesterday, been drinking, driving home']) expect(goingHomeSaid(t)?.drank, t).toBe(true);
  });
});

describe('danger', () => {
  it('what always happens with a food is an allergy, what happens now is a call for help', () => {
    for (const t of ['when I eat nuts my lips swell', 'nuts make my throat itchy', 'one bite of fish and I can’t breathe', 'nikila karanga koo inawasha']) expect(inDanger(t), t).toBe(false);
    for (const t of ['I just ate nuts and my lips swell', 'my throat is itchy after the nuts', 'nimekula karanga na koo inawasha']) expect(inDanger(t), t).toBe(true);
  });
  it('friends, songs, games and work are none; the same words for a person are', () => {
    for (const t of ['my friends are forcing me to dance', 'this beat hits hard', 'she beat me at darts', 'he hit me up', 'my boss won’t let me leave early', 'my wife will kill me if I am late', 'the kids threw a party', 'njaa imenipiga', 'amenipigia simu']) expect(inDanger(t), t).toBe(false);
    for (const t of ['my friends are forcing me into his car', 'my friends are pulling me into a taxi', 'she beat me with a bottle', 'he hit me', 'he won’t let me leave', 'he says he will kill me if I leave', 'she threw a glass at me', 'mume amenipiga']) expect(inDanger(t), t).toBe(true);
  });
});

describe('age', () => {
  it('months, and a year and a half, are a child’s age', () => {
    for (const [t, years] of [['our son is 10 months old', 0], ['my daughter is 24 months', 2], ['our girl is a year and a half', 1], ['a 2.5 year old', 2], ['mtoto wangu ana miezi 8', 0]] as const) expect(ageSaid(`${t}, bar in Kilimani`).years, t).toBe(years);
    for (const t of ['our company is 9 months old', '18 months sober', 'married for 11 months', 'a bar that is 3 months old', 'a year and a half in Nairobi']) expect(ageSaid(t).years, t).toBeUndefined();
  });
  it('a group has a size, unless the words say it is their age', () => {
    for (const t of ['our group is 12', 'my team is 14 strong', '13 in total', 'table for 15', 'party size 16']) expect(ageSaid(t), t).toEqual({});
    for (const [t, years] of [['my group is all 15', 15], ['we are 12 and 13 years old', 12], ['our group is 12 and 13 years old', 12], ['everyone in the group is 15', 15], ['our group is 16, are we old enough', 16], ['we are a group of 12 and I am 16', 16]] as const) expect(ageSaid(t).years, t).toBe(years);
  });
  it('the note says how to put it right, and doing so brings the bars back', async () => {
    expect(notes(await ask('I am 16, bar in Westlands'))).toContain(COPY.under18);
    expect(COPY.under18).toMatch(/ask again and say that everyone is 18 or over/);
    expect(saysAllGrownUp('everyone is 18 or over, bar in Westlands')).toBe(true);
    expect(cards(await ask('everyone is 18 or over, bar in Westlands')).filter(isNight).length).toBeGreaterThan(0);
  });
});

describe('an allergy and no place asked for', () => {
  it('the question back says that no place is ever promised to be safe, in the right language', async () => {
    for (const [t, line] of [["I'm allergic to peanuts, is Savanna Smoke safe for me", COPY.allergyUnknown], ['maziwa yananifanya mgonjwa', COPY.allergyUnknownSw]] as const) {
      const w = words(await ask(t));
      expect(w, t).toContain(line);
      expect(w.split(line), t).toHaveLength(2);
      expect(w, t).not.toMatch(/\bis safe for you\b/);
    }
    expect(inWords('bar in Westlands', false)).toEqual([]);
    expect(inWords('njugu zinanidhuru, usiku', true)).toEqual([GOOD_TO_KNOW.ride.sw, COPY.allergyUnknownSw]);
  });
});

describe('the ride is never lost', () => {
  const option = (o: object) => ({ refId: 'x', title: 'Made-up', cautions: [], ...o }) as unknown as FinderOption;
  const { ride, grownUps, eats } = GOOD_TO_KNOW;
  it('beside places to eat, where the question asks for it', () => {
    expect(goodToKnow([option({ eats: true })], [], false, 'late dinner, we have been driving')).toEqual([ride.en, eats.en]);
    expect(goodToKnow([option({ eats: true })], [COPY.goingHome], false, 'late dinner')).toEqual([eats.en]);
    expect(goodToKnow([option({ eats: true, grownUps: true })], [], false, 'late dinner')).toEqual([grownUps.en, eats.en]);
  });
  it('when the last card goes, the ride stays and what was said of the cards goes', () => {
    expect(withoutCards([grownUps.sw, eats.sw])).toEqual([ride.sw]);
    expect(withoutCards([eats.en])).toEqual([]);
    const a = { requestId: 'r', cost: { totalUsd: 0, lines: [] }, levelReached: 1, cached: false, kind: 'options', intro: '', options: [option({ level: 1, origin: 'live', grownUps: true })], notes: [], feedback: '', followUps: [], goodToKnow: [grownUps.en] } as unknown as FinderAnswer;
    expect(verifyCards(a).answer).toMatchObject({ kind: 'no_results', goodToKnow: [ride.en] });
  });
  it('the text for somebody who needs help is left as it is', () => {
    const help = { requestId: 'r', cost: { totalUsd: 0, lines: [] }, levelReached: 0 as const, cached: false, kind: 'off_topic' as const, message: COPY.danger };
    expect(withGoodToKnow(help, 'I just ate peanuts at night and my throat is itchy')).toEqual(help);
  });
  it('Sheng gets the Swahili line', () => {
    for (const t of ['msosi late Karen', 'dishi moto Westi', 'nduthi ya kuenda Kile']) expect(asksInSwahili(t), t).toBe(true);
  });
});
