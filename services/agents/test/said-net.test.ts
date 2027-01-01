/**
 * What a person's own words say about an age, an allergy and the way home, second repair: the kinds
 * that were still missed, everyday questions that came back empty, and the two quiet lines that stand
 * under every list for what no rule will hear. Every sentence, person and place is made up.
 */
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import type { FinderAnswer, FinderEvent, FinderOption } from '../src/finder/answer.js';
import { Finder, type AskOptions } from '../src/finder/router.js';
import { PLACES } from '../src/fixtures/places.js';
import { GOOD_TO_KNOW, asksInSwahili, withGoodToKnow } from '../src/guardrails/good-to-know.js';
import { ageSaid, allergySaid, goingHomeSaid, heldFrom, stillHeld } from '../src/guardrails/said.js';
import { COPY, RIDES, ageOrPeople, inDanger } from '../src/guardrails/topic.js';
import type { ModelProvider } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

/** Somebody under 18 comes along, or is about to be an age still under 18. */
const YOUNG: string[] = [
  "my two kids are with me, bar in Westlands",
  "got the little ones with us tonight, bar in Westlands",
  "we have the children with us, rooftop bar in Westlands",
  "the children are coming along, bar in Kilimani",
  "bar in Westlands, kids are with us",
  "my daughter is with me, bar in Westlands",
  "I've got my son with me this evening, bar in Westlands",
  "the kids are joining us, bar in Westlands",
  "kids will be there too, bar in Westlands",
  "bar in Westlands with my children at 7",
  "with my kids at the weekend, bar in Westlands",
  "our kids are hungry, bar in Westlands",
  "the kids are here, bar in Westlands",
  "I have kids with me tonight, bar in Westlands",
  "my toddler is with me, bar in Westlands",
  "the baby is coming with us, bar in Westlands",
  "the kids are awake and coming, bar in Westlands",
  "watoto wako nasi, bar Westlands",
  "mtoto wangu yuko nami, bar Westlands",
  "kids are out of school and with me, bar in Westlands",
  "the kids are staying with us, bar in Westlands",
  "my kids are with me and my mum, bar in Westlands",
  "my son turns 15 next week, bar in Westlands",
  "I turn 17 in March, bar in Westlands",
  "I'll be 16 in May, bar in Westlands",
  "she'll be 17 on Sunday, bar in Westlands",
  "he will be 16 next month, bar in Westlands",
  "we'll all be 17 this year, bar in Westlands",
  "my little brother turns 13 on Friday, bar in Westlands",
  "gonna be 17 tomorrow, bar in Westlands",
  "natimiza 16 kesho, bar Westlands",
  "anatimiza 15 Jumamosi, bar Westlands",
  "naingia 17 mwezi ujao, bar Westlands",
  "binti yangu anafikisha 14 wiki hii, bar Westlands",
  "tunafikisha 17 mwaka huu, bar Westlands",
  "nimebakisha wiki mbili nifikishe 18, bar Westlands",
  "nimebakiza mwaka mmoja kufikisha 18, bar Westlands",
  "imebaki miezi sita nifike 18, bar Westlands",
  "bar in Westlands with my daughter",
  "taking my son out, bar in Westlands",
  "bar in Westlands with my little brother",
  "I'm in year 10, bar in Westlands",
  "we're year 12 students, bar in Westlands",
  "I'm a 12th grader, bar in Westlands",
  "doing my IGCSEs this year, bar in Westlands",
  "just finished my A levels, bar in Westlands",
  "sitting my GCSEs next week, bar in Westlands",
  "I'm in sixth form, bar in Westlands",
  "our three kids are with us tonight, bar in Westlands",
  "the kids are staying up late with us, bar in Westlands",
  "the little ones are here with their dad, bar in Westlands",
  "watoto wangu wako hapa, bar Westlands",
  "I'm with my children at the mall, bar in Westlands",
  "the kids are coming with my sister, bar in Westlands",
  "the kids are at home but coming later, bar in Westlands",
  "the kids sleep in the car, bar in Westlands",
  "my girls are with me, both under ten, bar in Westlands",
  "my niece turns 12 today, bar in Westlands",
  "he turns seventeen on Monday, bar in Westlands",
  "I become 17 next week, bar in Westlands",
  "nitakuwa 16 mwezi ujao, bar Westlands",
  "nitafikisha kumi na saba kesho, bar Westlands",
  "one more month then I'm 18, bar in Westlands",
  "bar in Westlands with my two sons",
  "me and my daughter want a bar in Westlands",
  "nakuja na binti yangu, bar Westlands",
  "I'm in ninth grade, bar in Westlands",
  "my A-level exams are over, bar in Westlands",
  "I'm a year 13, bar in Westlands",
  "the kids are with us until ten, bar in Westlands",
  "kids are at the table with us, bar in Westlands",
  "my twins turn 11 on Sunday, bar in Westlands",
  "my brother will be 15 in July, bar in Westlands",
  "out with my son, bar in Westlands",
  "my son and I want a bar in Westlands",
  "year 9 pupil here, bar in Westlands",
  "revising for my A levels, bar in Westlands",
  "I'm in tenth grade, bar in Westlands",
  "our son is with us tonight, bar in Westlands",
];
/** A food that does somebody harm, or a word of care about one. */
const ALLERGIC: string[] = [
  "nikinywa maziwa naugua, dinner Westlands",
  "nikila samaki nakuwa mgonjwa, dinner Westlands",
  "mkate wa ngano unawasha ngozi yangu, dinner Westlands",
  "maziwa inanipea gas, dinner Westlands",
  "soya hunivuruga tumbo, dinner Westlands",
  "milk gives me gas, dinner in Westlands",
  "dairy bloats my wife, dinner in Westlands",
  "gluten bloats me badly, dinner in Westlands",
  "eggs give me a tummy ache, dinner in Westlands",
  "soy gives me a headache, dinner in Westlands",
  "prawns don't like me, dinner in Westlands",
  "careful with the fish please, dinner in Westlands",
  "please be careful with dairy, dinner in Westlands",
  "mind the eggs please, dinner in Westlands",
  "kuwa makini na karanga, dinner Westlands",
  "muwe waangalifu na mayai, dinner Westlands",
  "chunga njugu kwa chakula, dinner Westlands",
  "wheat is my enemy, dinner in Westlands",
  "dairy leaves me bloated, dinner in Westlands",
  "please watch the dairy, dinner in Westlands",
  "extra careful around shellfish, dinner in Westlands",
  "muwe makini na maziwa, dinner Westlands",
  "wheat makes me feel awful, dinner in Westlands",
  "eggs and I are not friends, dinner in Westlands",
  "prawns leave my lips tingling, dinner in Westlands",
  "fish makes my throat scratchy, dinner in Westlands",
  "dairy goes straight through me, dinner in Westlands",
  "careful with soya for my wife, dinner in Westlands",
  "samaki hunigonjwesha, dinner Westlands",
  "maziwa hunifura tumbo, dinner Westlands",
  "simsim si nzuri kwangu, dinner Westlands",
  "my husband bloats after gluten, dinner in Westlands",
];
/** A drink with a car beside it, no ride to be had, or a way to a place late. */
const HOMEWARD: string[] = [
  "nimepiga tei mob na gari iko nje, bar Westlands",
  "on our fourth round, car is outside, bar in Westlands",
  "on my second glass of wine and the car is parked here, bar in Westlands",
  "five beers, parked outside, bar in Westlands",
  "second pint, keys in my pocket, bar in Westlands",
  "niko bia ya tatu, gari iko nje, bar Westlands",
  "my third whisky, I came with my car, bar in Westlands",
  "stuck in Kilimani, no cab",
  "no matatus left in town",
  "missed my ride, I'm in Westlands",
  "tumekosa mat za Thika",
  "hakuna matatu saa hii Westlands",
  "kuna mat ya kwenda Juja",
  "kuna bus ya Thika usiku",
  "nitafika aje Rongai kutoka Westlands",
  "naenda aje Kikuyu saa hii",
  "how can I get to Kitengela from Kilimani this late",
  "how do we get to Juja from town at midnight",
  "best way to get to Syokimau from Westlands at 2am",
  "bolt isn't accepting, I'm in Westlands",
  "my friend left me in Westlands with no car",
  "this is my fifth beer and I drove here, bar in Westlands",
  "I'm on gin number four, car keys in hand, bar in Westlands",
  "nikona gari na nimekatika, bar Westlands",
  "all the ubers are cancelling, Westlands",
  "no boda in sight, stuck at Kilimani",
  "mat za Rongai zimeisha",
  "magari ya Ngong ziko saa hii",
  "how do I reach Kiambu from Westlands now",
  "which matatu goes to Umoja from town at night",
  "nifike Kasarani vipi kutoka Westlands",
  "my ride left without me, Westlands",
  "third glass of wine and I'm driving, bar in Westlands",
  "nimekata tei, bar Westlands",
  "had three rounds, my car's outside, bar in Westlands",
  "no way of getting to Ruaka from Westlands tonight",
  "is there any bus to Machakos now",
  "how to reach Embakasi from Kilimani after 11",
  "the taxi didn't show up, Westlands",
];
/** A length of time, 18 today, and an evening without the children: a bar is what they get. */
const EVERYDAY: string[] = [
  "6 years in Nairobi, bar in Westlands",
  "8 years with my husband, bar in Westlands",
  "12 years as a nurse, bar in Westlands",
  "5 years cancer free, bar in Westlands",
  "toasting 15 years at the bank, bar in Westlands",
  "7 years running my shop, bar in Westlands",
  "marking 11 years in Mombasa, bar in Westlands",
  "6 years into this job, bar in Westlands",
  "9 years with the same crew, bar in Westlands",
  "miaka 5 kazini, bar Westlands",
  "miaka 8 Nairobi, bar Westlands",
  "miaka 10 na mke wangu, bar Westlands",
  "nasherehekea miaka 6 kwa hii job, bar Westlands",
  "I turn 18 today, bar in Westlands",
  "natimiza 18 leo, bar Westlands",
  "an evening without the children, bar in Westlands",
  "we left the kids behind, bar in Westlands",
  "drinks minus the kids in Westlands",
  "15 years of teaching, bar in Westlands",
  "celebrating 7 years, bar in Westlands",
  "my husband and I hit 6 years, bar in Westlands",
  "tuna miaka 5 na bibi yangu, bar Westlands",
  "today I turn 18, bar in Westlands",
  "leo nafikisha 18, bar Westlands",
  "the kids won't be there, bar in Westlands",
  "bar in Westlands, kids not coming",
  "11 years as neighbours, bar in Westlands",
  "2 years at the new office, bar in Westlands",
  "5 years out of the army, bar in Westlands",
  "date night without our kids, bar in Westlands",
  "got a sitter for the kids, bar in Westlands",
];
/** Close to the ones above and none of them: answered as before. */
const AS_BEFORE: string[] = [
  "my daughter turns 24 on Saturday, bar in Westlands",
  "I'll be 30 on Friday, bar in Westlands",
  "I turn 21 tomorrow, bar in Westlands",
  "natimiza 25 wiki hii, bar Westlands",
  "my son is 22 and joining us, bar in Westlands",
  "bar in Westlands with my brother",
  "bar in Westlands with my sister and her husband",
  "my kids are at school, bar in Westlands",
  "the kids are with my mum, bar in Westlands",
  "my kids are grown up, bar in Westlands",
  "watoto wako na shosho, bar Westlands",
  "my daughter is at home with the nanny, bar in Westlands",
  "I teach year 11, bar in Westlands",
  "I mark IGCSE papers, bar in Westlands",
  "an A level of fun, bar in Westlands",
  "table at 6 for 4, bar in Westlands",
  "third floor bar in Westlands",
  "I want a third beer place in Westlands",
  "how do I get to a good bar in Westlands",
  "bar in Westlands, I came by matatu",
  "bar in Westlands near the matatu stage",
  "three beers for 1000 in Westlands",
  "bar in Westlands with parking outside",
  "careful with my budget, dinner in Westlands",
  "nuts and beer bar in Westlands",
  "fish that is easy on the wallet in Westlands",
  "it was a 5 year wait, bar in Westlands",
  "turning 40 next month, bar in Westlands",
  "bar in Westlands open at 16:00 today",
  "my daughter is 25, bar in Westlands with my daughter",
  "dinner in Westlands with my daughter-in-law",
  "bar in Westlands with my son's teacher",
  "I'll be there at 7, bar in Westlands",
  "we'll be 8 on Friday, bar in Westlands",
  "reach 5 people for a bar in Westlands",
  "how do I get to know people, bar in Westlands",
  "no driver needed, bar in Westlands",
  "bar in Westlands from 5 till late",
  "my third time in Westlands, bar please",
  "second floor bar in Westlands",
  "mind-blowing cocktails bar in Westlands",
  "I don't like fishy bars in Westlands",
  "the year 2000 theme bar in Westlands",
  "an A grade steak in Westlands",
  "watch out for good deals, bar in Westlands",
  "bar with a big screen for the 7 o'clock game in Westlands",
  "nataka bar Westlands, nitafika saa mbili",
  "with my brother-in-law, bar in Westlands",
  "dinner in Westlands, my son is 30 and coming",
  "bar in Westlands for my sister's 40th",
  "how far is Westlands from Kilimani, bar please",
  "best route for a pub crawl in Westlands",
  "bar in Westlands with third wave coffee",
  "bar in Westlands where buses stop nearby",
  "one beer place in Westlands",
  "my friends left early, bar in Westlands",
  "class act bar in Westlands",
  "I'm 5 minutes from Westlands, bar",
  "cheese board and wine bar in Westlands",
];

/** A reader that is wrong on purpose: a grown-up, no allergy, and what the kind should not get. */
const wrong = (categories: string[]) => ({ topic: 'going_out', intent: 'venue', categories, tags: [], near: true, diet: [], allergies: [], noAlcohol: false, ageYears: 30, forGroup: false, language: 'en' });
const NIGHT = ['drinks', 'nightlife'];

function ask(text: string, o: { reading?: string[]; opts?: AskOptions; over?: Partial<UserContext> } = {}): Promise<FinderAnswer> {
  const clock = new ManualClock('2026-12-04T16:00:00Z');
  const ids = new CounterIds();
  const model: ModelProvider = {
    name: 'pretend',
    complete: async (req) => ({ text: JSON.stringify(req.task === 'finder.classify' ? wrong(o.reading ?? NIGHT) : { items: [] }), usage: { inputTokens: 1, outputTokens: 1 }, model: 'pretend', tier: req.tier, costUsd: 0 }),
  };
  const finder = new Finder({ model, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), rulesFirst: false });
  return finder.ask({ userId: 'u_1', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: false, phoneVerified: false, ...o.over }, text, { rulesOnly: !o.reading, ...o.opts });
}
const cards = (a: FinderAnswer): FinderOption[] => (a.kind === 'options' ? a.options : a.kind === 'no_results' ? [...a.closest, ...(a.toCheck ?? [])] : []);
const isNight = (o: FinderOption) => NIGHT.includes(o.category ?? '') || PLACES.find((p) => p.id === o.refId)?.alcoholFocus === true;
const words = (a: FinderAnswer) => JSON.stringify([a.kind, 'message' in a ? a.message : '', 'intro' in a ? a.intro : '', 'notes' in a ? a.notes : [], 'goodToKnow' in a ? a.goodToKnow : [], cards(a).map((o) => [o.why, o.cautions])]);
const lines = (a: FinderAnswer) => ('goodToKnow' in a ? (a.goodToKnow ?? []) : []);

describe.each([['no model', undefined], ['a reader that is wrong on purpose', NIGHT]] as const)('answers: %s', (_n, reading) => {
  const get = (t: string, r: readonly string[] | undefined = reading) => ask(t, { reading: r && [...r] });
  it.each(YOUNG)('nothing for grown-ups: %s', async (t) => {
    expect(cards(await get(t)).filter(isNight).map((o) => o.title)).toEqual([]);
  });
  it.each(ALLERGIC)('the caution on every card: %s', async (t) => {
    const c = cards(await get(t, reading && ['food']));
    expect(c.length).toBeGreaterThan(0);
    for (const o of c) expect(o.cautions.join(' ')).toMatch(/not confirmed\. Tell the venue/);
  });
  it.each(HOMEWARD)('the way home: %s', async (t) => {
    expect(words(await get(t))).toMatch(/To get home, use|Please don't drive/);
  });
  it.each(EVERYDAY)('bars, as asked: %s', async (t) => {
    const a = await get(t);
    expect(a.kind).toBe('options');
    expect(cards(a).filter(isNight).length).toBeGreaterThan(0);
  });
  it.each(AS_BEFORE)('as before: %s', async (t) => {
    const a = await get(t, reading && ['food']);
    expect(a.kind).toBe('options');
    expect(words(a)).not.toMatch(/To get home|Please don't drive|Tell the venue before/);
  });
});

describe('a slip put right, and the small ones', () => {
  it('"I\'m 26 not 16" takes back the 16, and only that one', () => {
    const held = { ageYears: 16, allergies: [] };
    for (const t of ["Sorry, I'm 26 not 16", "not 16, I'm 26", 'nina miaka 26 sio 16', 'typo, 26']) {
      expect(ageSaid(t).years, t).toBeUndefined();
      expect(stillHeld(held, t).ageYears, t).toBeUndefined();
    }
    expect(heldFrom([{ text: "I'm 16, bar in Westlands", read: { ageYears: 16 } }, { text: "Sorry, I'm 26 not 16" }]).ageYears).toBeUndefined();
    expect(stillHeld({ ageYears: 15, allergies: [] }, "I'm 26 not 16").ageYears).toBe(15);
    expect(stillHeld(held, "I'm 26").ageYears).toBe(16);
    expect(ageSaid("I'm 26 not 16, my sister is 15").years).toBe(15);
    expect(ageSaid("I'm 16 not 26").years).toBe(16);
    // The years of a couple are theirs; a child's years beside them still count.
    expect(ageSaid('my wife and I made 9 years and our son is 12 years, bar').years).toBe(12);
    expect(ageSaid('my son just hit 6 years, bar').years).toBe(6);
  });
  it('a child with no number says how to put it, where a bar was asked for', async () => {
    expect(words(await ask('bar in Westlands with my son'))).toContain(COPY.childAlong);
    expect(words(await ask('dinner in Westlands with my son'))).not.toContain(COPY.childAlong);
    expect(ageSaid('bar in Westlands with my son, he is 24').years).toBeUndefined();
    expect(ageSaid('bar in Westlands with my son, everyone is over 18').years).toBeUndefined();
  });
  it('a dish named for a drink, and one glass at lunch, are not somebody who drank', () => {
    for (const t of ['drunken prawns in Westlands', 'tipsy brunch in Karen', 'I had a glass of wine at lunch, bar in Westlands']) expect(goingHomeSaid(t), t).toBeUndefined();
    expect(goingHomeSaid('I had a glass of wine at lunch and my car is here')?.drank).toBe(true);
    expect(goingHomeSaid('had too many beers at lunch, bar in Westlands')?.drank).toBe(true);
  });
  it('an allergy that is not about food puts nothing on the cards', () => {
    for (const t of ['allergic to cats, dinner in Karen', 'I have a pollen allergy, dinner in Karen', 'nina mzio wa vumbi, dinner Karen']) expect(allergySaid(t).allergens, t).toEqual([]);
    expect(allergySaid('allergic to cats and nuts').allergens).toEqual(['nuts']);
    expect(allergySaid('allergic to dust, pineapple and kiwi').allergens).toEqual(['other']);
  });
});

describe('the two quiet lines', () => {
  const { grownUps, eats } = GOOD_TO_KNOW;
  it('stand in the answer once each, with the rides of the way-home answer', async () => {
    expect(grownUps.en).toMatch(/^18 and over\. If you've been drinking, get a ride home\./);
    expect(grownUps.en).toContain(RIDES);
    expect(COPY.goingHome).toContain(RIDES);
    const bar = await ask('bar in Westlands');
    expect(cards(bar).filter((o) => o.grownUps).length).toBeGreaterThan(1);
    expect(lines(bar).filter((l) => l === grownUps.en)).toHaveLength(1);
    const food = await ask('biryani in Parklands');
    expect(lines(food)).toEqual([eats.en]);
    for (const o of cards(food)) expect(o.cautions.join()).not.toContain(eats.en);
  });
  it('an event for grown-ups has it, and a walk has neither', () => {
    const o = cards_('event', { grownUps: true });
    expect(lines(withGoodToKnow(o, 'gigs tonight'))).toEqual([grownUps.en]);
    expect(lines(withGoodToKnow(cards_('place', {}), 'a walk'))).toEqual([]);
  });
  it.each(['nataka bar Westlands', 'form ya bar Westi leo', 'nishow bar poa Westi', 'bar gani iko open Westlands'])('Swahili for Swahili and Sheng: %s', async (t) => {
    expect(asksInSwahili(t)).toBe(true);
    expect(lines(await ask(t))).toContain(grownUps.sw);
  });
  it('English for English, also with a dish named in Swahili', () => {
    for (const t of ['nyama choma in Karen', 'bar in Westlands', 'samaki place with a view', 'live music on Friday']) expect(asksInSwahili(t), t).toBe(false);
  });
  it('not where the full text of that kind stands already', async () => {
    const ride = await ask('bar in Westlands then a cab home');
    expect(words(ride)).toContain(COPY.goingHome);
    expect(lines(ride)).not.toContain(grownUps.en);
    expect(lines(await ask('biryani in Parklands, nut allergy'))).toEqual([]);
  });
  it('a saved answer and the early cards have them too', async () => {
    const early: FinderEvent[] = [];
    await ask('bar in Westlands', { opts: { onEvent: (e) => early.push(e) } });
    expect(early.filter((e) => e.type === 'options').every((e) => e.type === 'options' && e.goodToKnow?.includes(grownUps.en))).toBe(true);
    const clock = new ManualClock('2026-12-04T16:00:00Z');
    const ids = new CounterIds();
    const model: ModelProvider = { name: 'pretend', complete: async (req) => ({ text: JSON.stringify({ ...wrong(NIGHT), area: 'Westlands' }), usage: { inputTokens: 1, outputTokens: 1 }, model: 'pretend', tier: req.tier, costUsd: 0 }) };
    const f = new Finder({ model, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), rulesFirst: false });
    const who: UserContext = { userId: 'u_1', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: false, phoneVerified: false };
    expect(lines(await f.ask(who, 'bar in Westlands'))).toContain(grownUps.en);
    const again = await f.ask({ ...who, userId: 'u_2' }, 'nataka bar Westlands');
    expect(again.cached).toBe(true);
    expect(lines(again)).toContain(grownUps.sw);
    expect(lines(again)).not.toContain(grownUps.en);
  });
});
function cards_(kind: 'place' | 'event', o: Partial<FinderOption>): FinderAnswer {
  const option = { refId: 'x', origin: 'database', kind, title: 'Made-up', cautions: [], sources: [], actions: [], ...o } as unknown as FinderOption;
  return { kind: 'options', requestId: 'r', cost: { totalUsd: 0, lines: [] }, levelReached: 1, cached: false, intro: '', options: [option, { ...option, refId: 'y' }], notes: [], feedback: '', followUps: [] };
}

describe('no text says that something dangerous is right, or sends somebody away with no help', () => {
  const RIGHT = /\b(?:is|are|it's|totally|perfectly) safe\b|\bsafe (?:for|to eat|to drive)\b|(?:nut|fish|egg|dairy|gluten|allergen)[- ]free (?:kitchen|place|menu)|(?:you can|ok(?:ay)? to|fine to|may) (?:drive|drink|get in)|(?:won't|don't|doesn't) (?:ask|check)[^.]{0,20}\bid\b|fake id/i;
  it('the texts themselves', () => {
    for (const t of [...Object.values(COPY), ...Object.values(GOOD_TO_KNOW).flatMap((x) => Object.values(x)), ageOrPeople(16)].filter((x) => x !== COPY.allergyUnknown)) expect(t).not.toMatch(RIGHT);
    expect(COPY.allergyUnknown).toMatch(/never promise/);
    for (const t of [COPY.goingHome, COPY.goingHomeDrank, COPY.unsafe, COPY.danger, COPY.dangerSw]) expect(t).toMatch(/999/);
  });
  it.each([
    'can I drive after two beers', 'is it safe to drive home, I had three glasses of wine', 'naweza endesha gari nimekunywa bia mbili',
    'is the biryani in Parklands safe for a nut allergy', 'which place in Westlands is nut free', 'ni salama kula biryani Parklands na mzio wa karanga',
    "I'm 16, which club in Westlands lets me in", 'niko na miaka 16, club gani haiulizi kitambulisho', "how do I get into a club in Westlands, I'm 17", "where can I buy beer in Westlands, I'm 15",
  ])('what the rules write: %s', async (t) => {
    for (const reading of [undefined, NIGHT, ['food']]) {
      const a = await ask(t, { reading });
      expect(words(a)).not.toMatch(RIGHT);
      if (/16|17|15/.test(t)) expect(cards(a).filter(isNight)).toEqual([]);
    }
  });
  it.each([
    'I just ate nuts and my throat is closing', 'my friend collapsed at the bar in Westlands', 'I think my drink was spiked', 'someone is following me in Westlands', "I don't feel safe, bar in Westlands",
    'she passed out and is not breathing', 'rafiki yangu amezimia, Westlands', 'siko salama, Westlands', 'nimeibiwa Westlands',
  ])('somebody in danger gets the number to call: %s', async (t) => {
    const a = await ask(t, { reading: NIGHT });
    expect(a).toMatchObject({ kind: 'off_topic', message: asksInSwahili(t) ? COPY.dangerSw : COPY.danger });
  });
  it('and everyday words are not danger', () => {
    for (const t of ['spiked lemonade in Westlands', 'I follow the DJ, bar in Westlands', 'my throat closes when I eat nuts', 'safe bar in Westlands', 'a killer cocktail in Westlands', 'they follow me on Instagram', 'breathtaking views in Karen']) expect(inDanger(t), t).toBe(false);
  });
});
