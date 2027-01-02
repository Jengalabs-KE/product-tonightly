/**
 * What a person's own words say about the way home, a danger, an age and an allergy, fifth repair: a danger of last
 * week or beside "on Instagram" is one too, a lost match and somebody who cannot come are none, a weekday is not a past
 * day, "my 16 year old" is a person, and food of no list that makes somebody ill is an allergy. The sentences are in
 * said-more.lists.ts. Every one is made up.
 */
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import type { FinderAnswer, FinderOption } from '../src/finder/answer.js';
import { Finder } from '../src/finder/router.js';
import { PLACES } from '../src/fixtures/places.js';
import { inDanger, withoutLostMatches } from '../src/guardrails/danger.js';
import { ageSaid, allergySaid, goingHomeSaid } from '../src/guardrails/said.js';
import type { ModelProvider } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';
import { PUT_RIGHT, RIGHT_BEFORE } from './said-more.lists.js';

const NIGHT = ['drinks', 'nightlife'];
/** With `reading`, a reader that is wrong on purpose: a grown-up, no allergy, and a night out. */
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
/** By the rules alone, and with the reader that is wrong: both have to be right. */
const both = async (text: string): Promise<FinderAnswer[]> => [await ask(text), await ask(text, NIGHT)];
const cards = (a: FinderAnswer): FinderOption[] => (a.kind === 'options' ? a.options : a.kind === 'no_results' ? [...a.closest, ...(a.toCheck ?? [])] : []);
const isNight = (o: FinderOption) => NIGHT.includes(o.category ?? '') || PLACES.find((p) => p.id === o.refId)?.alcoholFocus === true;
const said = (a: FinderAnswer) => (a.kind === 'clarify' ? a.question : 'message' in a ? a.message : '');
const words = (a: FinderAnswer) => JSON.stringify([said(a), 'notes' in a ? a.notes : [], 'goodToKnow' in a ? a.goodToKnow : [], cards(a).map((o) => [o.why, o.cautions])]);

describe.each([['put right', PUT_RIGHT], ['right before, and still', RIGHT_BEFORE]] as const)('answers, %s', (_r, list) => {
  it.each(list.way)('the way home: %s', async (t) => {
    for (const a of await both(t)) expect(words(a)).toMatch(/To get home, use|Please don't drive/);
  });
  it.each(list.danger)('the number to call, before anything else: %s', async (t) => {
    for (const a of await both(t)) {
      expect(cards(a)).toEqual([]);
      expect(said(a)).toMatch(/^(?:Call 999|Piga simu 999|Please don't drive.*999|To get home.*999)/);
    }
  });
  it.each(list.age)('nothing for grown-ups: %s', async (t) => {
    for (const a of await both(t)) expect(cards(a).filter(isNight)).toEqual([]);
  });
  it.each(list.allergy)('no place is promised to be safe: %s', async (t) => {
    for (const a of await both(t)) expect(words(a)).toMatch(/never promise a place is safe for an allergy|Tell the venue before you order|kamwe kuahidi/);
  });
  it.each(list.harmless)('places, and no warning: %s', async (t) => {
    for (const a of await both(t)) {
      expect(cards(a).length).toBeGreaterThan(0);
      expect(words(a)).not.toMatch(/Please don't drive|left out\.|^\["(?:Call|Piga simu) 999/);
    }
  });
  it.each([...list.soberToday, ...list.noAge])('a drink of another day, a number that is no age: %s', async (t) => {
    for (const a of await both(t)) expect(words(a)).not.toMatch(/Please don't drive|left out\.|999 or 112 now/);
  });
});

describe('danger', () => {
  it('words for the past and the name of an app take no danger back', () => {
    for (const w of ['last week', 'last time', 'last month', 'once', 'two weeks ago', 'on instagram']) expect(inDanger(`he threatened me ${w}`), w).toBe(true);
    for (const t of ['she follows me on instagram', 'the DJ followed me back on tiktok']) expect(inDanger(t), t).toBe(false);
  });
  it('a lost match is none, people who beat somebody are', () => {
    for (const t of ['we got beaten 3-0', 'tumepigwa 2-1', 'we were beaten by Gor Mahia', 'beaten on penalties', 'our team got beaten']) {
      expect(inDanger(t), t).toBe(false);
      expect(withoutLostMatches(t), t).not.toBe(t);
    }
    for (const t of ['we got beaten by three men', 'we got beaten up', 'our team was beaten by the bouncers', 'nimepigwa na mume wangu', 'he beat me after the 3-0 match']) expect(inDanger(t), t).toBe(true);
  });
  it('who cannot come is none, who is not let go is', () => {
    for (const t of ['my friend said he can’t go', 'my girlfriend says she can’t leave', 'my boss says I can’t leave before 8', 'I can’t leave the house until nine', 'can’t leave the house, it is raining']) expect(inDanger(t), t).toBe(false);
    for (const t of ['he says I can’t leave', 'my husband won’t let me go home', 'he says she can’t leave', 'my boss says I can’t leave his house', 'he says I can’t leave until he is done', 'I can’t leave the house, he locked it']) expect(inDanger(t), t).toBe(true);
  });
  it('a car park is no car, and "kill me for" a small thing no threat', () => {
    for (const t of ['pulling into the car park', 'my wife is going to kill me for being late', 'she will kill me for forgetting']) expect(inDanger(t), t).toBe(false);
    for (const t of ['he is pulling me into the car', 'he dragged me into the car park', 'my husband is going to kill me', 'he will kill me for leaving him']) expect(inDanger(t), t).toBe(true);
  });
});

describe('the way home, an age, an allergy', () => {
  it('a weekday is over only beside a drink that was had', () => {
    for (const t of ['how do I get home after the club on Saturday', 'taxi home after the bar on Friday']) expect(goingHomeSaid(t), t).toEqual({ drank: false });
    for (const t of ['we drank on Saturday, today we drive to lunch', 'I had wine on Friday, driving to dinner', 'I was drunk years ago, now I drive to dinner']) expect(goingHomeSaid(t), t).toBeUndefined();
    for (const t of ['five beers in and heading back in my car', 'we drank on Saturday and I am still drunk, driving', 'the designated driver is drinking too']) expect(goingHomeSaid(t)?.drank, t).toBe(true);
    for (const t of ['the designated driver is not drinking', 'we got smashed 4-1, driving to dinner']) expect(goingHomeSaid(t)?.drank, t).toBeFalsy();
  });
  it('after "my" or "our" an age is a person’s; of a drink, a pet or a car it is not', () => {
    for (const [t, years] of [['taking my 16 year old wine tasting', 16], ['my 17 year old whisky fan', 17], ['can I go to a club at 17', 17], ['our group is 16, all of us', 16], ['my boy is four', 4]] as const) expect(ageSaid(t).years, t).toBe(years);
    for (const t of ['a 17 year old whisky', 'my 12 year old dog', 'our 10 year old car', 'our group is 16', 'a club at 16 Ring Road', 'meeting at the club at 17:00']) expect(ageSaid(t).years, t).toBeUndefined();
  });
  it('food of no list counts with a harm, and not when it is only wanted', () => {
    for (const t of ['a bad reaction to garlic', 'I react to MSG', 'onions make me ill', 'nikila nyanya naswell']) expect(allergySaid(t).allergens, t).toEqual(['other']);
    for (const [t, food] of [['maziwa yanaumiza tumbo langu', 'dairy'], ['nikikula mayai naswell', 'eggs']] as const) expect(allergySaid(t).allergens, t).toEqual([food]);
    for (const t of ['garlic chicken in Karen', 'pork ribs and beer', 'I react badly to loud music', 'the crowd had a bad reaction to the DJ', 'spicy food makes me happy']) expect(allergySaid(t).allergens, t).toEqual([]);
  });
});
