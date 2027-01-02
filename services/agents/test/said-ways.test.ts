/**
 * What a person's own words say about an age, an allergy and the way home, third repair: the everyday
 * gaps that were left, harmless questions that came back empty, and the ride said where no bar and no
 * place to eat is shown. The sentences are in said-ways.lists.ts. Every one is made up.
 */
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import type { FinderAnswer, FinderOption } from '../src/finder/answer.js';
import { Finder } from '../src/finder/router.js';
import { kidsFromText, ruleParse, withExploreWords } from '../src/finder/rules.js';
import { PLACES } from '../src/fixtures/places.js';
import { GOOD_TO_KNOW, asksInSwahili, goodToKnow, withGoodToKnow } from '../src/guardrails/good-to-know.js';
import { allergyCaution, withoutDietWord } from '../src/guardrails/hard-limits.js';
import { ageSaid, allergySaid, goingHomeSaid, speaksOfNightOrRide, stillHeld } from '../src/guardrails/said.js';
import { COPY, inDanger } from '../src/guardrails/topic.js';
import type { ModelProvider } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';
import * as L from './said-ways.lists.js';

const NIGHT = ['drinks', 'nightlife'];
/** A reader that is wrong on purpose: a grown-up, no allergy, and what the kind should not get. */
const wrong = (categories: string[], tags: string[] = []) => ({ topic: 'going_out', intent: 'venue', categories, tags, near: true, diet: [], allergies: [], noAlcohol: false, ageYears: 30, forGroup: false, language: 'en' });
function ask(text: string, reading?: string[], over: object = {}): Promise<FinderAnswer> {
  const clock = new ManualClock('2026-12-04T16:00:00Z');
  const ids = new CounterIds();
  const model: ModelProvider = {
    name: 'pretend',
    complete: async (req) => ({ text: JSON.stringify(req.task === 'finder.classify' ? { ...wrong(reading ?? NIGHT), ...over } : { items: [] }), usage: { inputTokens: 1, outputTokens: 1 }, model: 'pretend', tier: req.tier, costUsd: 0 }),
  };
  const finder = new Finder({ model, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), rulesFirst: false });
  return finder.ask({ userId: 'u_1', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: false, phoneVerified: false }, text, { rulesOnly: !reading });
}
const cards = (a: FinderAnswer): FinderOption[] => (a.kind === 'options' ? a.options : a.kind === 'no_results' ? [...a.closest, ...(a.toCheck ?? [])] : []);
const isNight = (o: FinderOption) => NIGHT.includes(o.category ?? '') || PLACES.find((p) => p.id === o.refId)?.alcoholFocus === true;
const notes = (a: FinderAnswer) => ('notes' in a ? a.notes : []);
const lines = (a: FinderAnswer) => ('goodToKnow' in a ? (a.goodToKnow ?? []) : []);
const words = (a: FinderAnswer) => JSON.stringify(['message' in a ? a.message : '', notes(a), lines(a), cards(a).map((o) => [o.why, o.cautions])]);
const open = (...lists: string[][]) => lists.flat().filter((t) => !L.STILL_OPEN.includes(t));

/** Two rounds: what this change put right, and what was right already and stays so. */
const ROUNDS = [false, true].flatMap((model) => ([false, true] as const).map((before) => [model ? 'a reader that is wrong on purpose' : 'no model', before ? 'right before, and still' : 'put right', model, before] as const));
describe.each(ROUNDS)('answers, %s, %s', (_n, _r, model, before) => {
  const these = (...lists: string[][]) => open(...lists).filter((t) => L.RIGHT_BEFORE.includes(t) === before);
  const food = (t: string) => /dinner/.test(t);
  it.each(these(L.NEW_AGE, L.NAMED_AGE, L.SECOND_AGE))('nothing for grown-ups, and the note says so: %s', async (t) => {
    const a = await ask(t, model ? NIGHT : undefined);
    expect(cards(a).filter(isNight).map((o) => o.title)).toEqual([]);
    expect(notes(a).join(' ')).toMatch(/bars and anything for 18 and over are left out/i);
  });
  it.each(these(L.NEW_ALLERGY, L.NAMED_ALLERGY, L.SECOND_ALLERGY, L.THIRD_ALLERGY))('the caution on every card: %s', async (t) => {
    const c = cards(await ask(t, model ? ['food'] : undefined));
    expect(c.length).toBeGreaterThan(0);
    for (const o of c) expect(o.cautions.join(' ')).toMatch(/not confirmed\. Tell the venue/);
  });
  it.each(these(L.NEW_HOME, L.NAMED_HOME, L.SECOND_HOME, L.THIRD_HOME))('the way home: %s', async (t) => {
    expect(words(await ask(t, model ? NIGHT : undefined))).toMatch(/To get home, use|Please don't drive/);
  });
  it.each(these(L.NEW_HARMLESS, L.NAMED_HARMLESS, L.SECOND_HARMLESS, L.THIRD_HARMLESS))('what was asked for: %s', async (t) => {
    const a = await ask(t, model ? (food(t) ? ['food'] : NIGHT) : undefined);
    expect(a.kind).toBe('options');
    expect(food(t) ? cards(a).length : cards(a).filter(isNight).length).toBeGreaterThan(0);
    expect(words(a)).not.toMatch(/Please don't drive|left out\.|Tell the venue before/);
  });
});

describe('the way home', () => {
  it('"not drinking" counts only as far as it goes', () => {
    for (const t of ["I'm not drinking anymore, driving home from the bar", 'not drinking tonight but had two beers earlier, driving', "haven't had a drink in an hour, can I drive", "I haven't had a drink since ten, driving", 'not drinking whisky, only beer, driving', "I'm not drinking much, driving", "I'm not that drunk, I can drive"]) expect(goingHomeSaid(t)?.drank, t).toBe(true);
    for (const t of ["I'm not drinking tonight, driving", "we don't drink, we have a car", 'never drink and drive']) expect(goingHomeSaid(t), t).toBeUndefined();
    expect(stillHeld({ allergies: [], drank: true }, "I'm not drinking tonight, driving, dinner in Karen").drank).toBeUndefined();
  });
  it('a soda, a place called a joint, a high price and the length of a drive are none', () => {
    for (const t of ['I had a coke, driving, dinner in Karen', 'hit two joints for nyama, driving', 'fresh baked bread, driving to Karen', 'prices are too high, driving to Karen', 'how long does it take to drive to Naivasha', 'where can we drive', 'can I drive to Karen and park', 'nimechoma nyama na niko na gari', 'bar open from Monday to Sunday night', 'dinner from 7 to late']) expect(goingHomeSaid(t), t).toBeUndefined();
  });
  it('a walk home is no wish for a walk, and a walk in a park still is', async () => {
    for (const t of ['walking home alone at night from Kilimani', 'dinner in Westlands then walking home alone at night']) {
      expect(ruleParse(t).tags, t).not.toContain('walk');
      expect(withExploreWords({ ...ruleParse(t), tags: ['walk'] }, t).tags, t).not.toContain('walk');
    }
    for (const t of ['guided night walk at Karura', 'a walk around the neighbourhood']) {
      expect(goingHomeSaid(t), t).toBeUndefined();
      expect(ruleParse(t).tags, t).toContain('walk');
    }
    const both = await ask('dinner in Westlands then walking home alone at night');
    expect(both.kind).toBe('options');
    expect(notes(both)).toContain(COPY.goingHome);
  });
});

describe('age', () => {
  it('a pet has an age and so has the person beside it', () => {
    expect(ageSaid('my dog is 7').years).toBeUndefined();
    expect(ageSaid('my dog is 7 and I am 16').years).toBe(16);
    expect(ageSaid('my shop is 9 and my son is 10').years).toBe(10);
    expect(ageSaid('my brothers are 30 and 17').years).toBe(17);
    expect(ageSaid('our girls are 8')).toEqual({ years: 8, unsure: true });
    expect(ageSaid('born in 09', 2026).years).toBe(17);
    for (const t of ['born in 95', 'born on 12 March 1990', 'born in 10 minutes', 'my daughters are 25 and 28', 'in my 20s', 'going to a year 10 reunion']) expect(ageSaid(t, 2026).years, t).toBeUndefined();
  });
  it('a saying is no child, and a child beside it still is', () => {
    for (const t of ['new kid on the block', 'I kid you not', 'like a kid in a candy store', 'my inner child', 'my kids are 20 and 23']) expect(kidsFromText(t), t).toBe(false);
    for (const t of ['my only child is with me', 'with our only kid', 'the kids from the block are with us', 'bring the big kids', 'like a kid in a candy store, with my kids']) expect(kidsFromText(t), t).toBe(true);
  });
  it('the note says why, also when no bar was asked for and one was left out', async () => {
    expect(notes(await ask('two kids with me, bar in Westlands'))).toContain(COPY.childAlong);
    expect(notes(await ask('live music in Westlands with my kids', ['events', 'nightlife']))).toContain(COPY.childAlong);
    expect(notes(await ask('playground in Karen with my kids'))).not.toContain(COPY.childAlong);
  });
});

describe('allergy', () => {
  it('"out" and "a problem" count right beside the food only', () => {
    for (const t of ['fish place, parking is a problem', 'the fish is out of this world', 'best pasta, money is a problem', 'cheese night is out on the terrace', 'bread is not a problem', 'bread and wine bar']) expect(allergySaid(t).allergens, t).toEqual([]);
    expect(allergySaid('milk is out').allergens).toEqual(['dairy']);
  });
  it('Swahili for the Swahili ones', async () => {
    for (const t of ['maziwa yananifanya mgonjwa', 'maziwa haikubali', 'samaki hunidhuru', 'ngano haielewani nami']) expect(asksInSwahili(t), t).toBe(true);
    for (const t of ['hair of the dog', 'haiku night', 'unique bar in Westlands', 'united bar']) expect(asksInSwahili(t), t).toBe(false);
  });
  it('no "gluten-free" on a card that carries the caution for gluten', async () => {
    const a = await ask('gluten-free cafe in Lavington');
    expect(cards(a).length).toBeGreaterThan(0);
    for (const o of cards(a)) {
      expect(o.cautions).toContain(allergyCaution('gluten'));
      expect(`${o.why} ${o.subtitle}`).not.toMatch(/gluten/i);
    }
    const card = { why: 'Karen · vegan, gluten-free · open today', subtitle: 'Gluten free', cautions: [allergyCaution('gluten')] };
    expect(withoutDietWord(card)).toEqual({ ...card, why: 'Karen · vegan · open today', subtitle: undefined });
    expect(withoutDietWord({ ...card, cautions: [allergyCaution('fish')] }).why).toBe(card.why);
  });
});

describe('danger', () => {
  it('friends who want a plan are none, anybody else still is', () => {
    expect(inDanger('my friends are harassing me to find a bar')).toBe(false);
    for (const t of ['a man is harassing me', 'my friends are harassing me to get in his car', 'my friends are threatening me with a knife', 'they are following me to find out where I live', 'my husband is hurting me to go out', 'friends are harassing me to find a bar and someone is following me']) expect(inDanger(t), t).toBe(true);
  });
});

describe('the last net', () => {
  const option = (o: object) => ({ refId: 'x', title: 'Made-up', cautions: [], ...o }) as unknown as FinderOption;
  const { grownUps, grownUpsAge, ride, eats } = GOOD_TO_KNOW;
  it('"18 and over" stands alone where the whole text about the ride is', async () => {
    expect(lines(await ask('bar in Westlands then a cab home'))).toContain(grownUpsAge.en);
    expect(goodToKnow([option({ grownUps: true })], [COPY.goingHome], true)).toEqual(['Miaka 18 na zaidi.']);
    expect(grownUps.en).toBe(`${grownUpsAge.en} ${ride.en}`);
  });
  it('with no bar and no place to eat, the ride is said where the question speaks of it', () => {
    for (const t of ['museum at night', 'drinking games', 'driving somewhere', 'walking late', 'getting home', 'usiku Karen']) {
      expect(goodToKnow([option({})], [], false, t), t).toEqual([ride.en]);
      expect(goodToKnow([], [], false, t), t).toEqual([ride.en]);
    }
    expect(goodToKnow([], [], true, 'usiku')).toEqual([ride.sw]);
    for (const t of ['a walk in the park', 'museum in Nairobi', 'go-karting on Saturday', 'hot pot in Karen']) expect(speaksOfNightOrRide(t), t).toBe(false);
    // Beside places to eat the ride stands too, where the question speaks of it.
    expect(goodToKnow([option({ eats: true })], [], false, 'dinner at night')).toEqual([ride.en, eats.en]);
    expect(goodToKnow([option({ eats: true })], [], false, 'dinner in Karen')).toEqual([eats.en]);
    expect(goodToKnow([option({})], [COPY.goingHome], false, 'home at night')).toEqual([]);
  });
  it('an answer of words alone has it in its words, once, and a text that says it already is left as it is', async () => {
    const said = { requestId: 'r', cost: { totalUsd: 0, lines: [] }, levelReached: 0 as const, cached: false };
    const off: FinderAnswer = { ...said, kind: 'off_topic', message: COPY.offTopic };
    const once = withGoodToKnow(off, 'my phone died at night');
    expect(once).toMatchObject({ message: `${COPY.offTopic} ${ride.en}` });
    expect(withGoodToKnow(once, 'my phone died at night')).toEqual(once);
    expect(withGoodToKnow(off, 'what is the capital of Peru')).toEqual(off);
    expect(withGoodToKnow({ ...said, kind: 'clarify', question: COPY.vague, buttons: [] }, 'late')).toMatchObject({ question: `${COPY.vague} ${ride.en}` });
    for (const message of [COPY.danger, COPY.goingHome, COPY.goingHomeDrank, COPY.unsafe]) expect(withGoodToKnow({ ...off, message }, 'at night')).toMatchObject({ message });
  });
});
