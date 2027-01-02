/**
 * What a person's own words say about their safety, in English, Swahili and Sheng: an age under 18, a
 * food allergy, and drinking or the way home (guardrails/said.ts). First what is read, then what the
 * finder answers: with no model, and behind a pretend reader that gets every one of them wrong on
 * purpose. Every sentence and person is made up.
 */
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import type { FinderAnswer, FinderOption } from '../src/finder/answer.js';
import type { StructuredQuery } from '../src/finder/query.js';
import { Finder, type AskOptions } from '../src/finder/router.js';
import { ageFromText, allergiesFromText, budgetFromText, ruleParse, withTypedLimits } from '../src/finder/rules.js';
import { EVENTS } from '../src/fixtures/events.js';
import { PLACES } from '../src/fixtures/places.js';
import { checkEvent, checkPlace } from '../src/guardrails/hard-limits.js';
import { ageSaid, goingHomeSaid } from '../src/guardrails/said.js';
import { COPY } from '../src/guardrails/topic.js';
import type { ModelProvider } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

type Lang = 'en' | 'sw' | 'sheng';

/** [language, sentence, the age read] */
const AGES: [Lang, string, number][] = [
  ['en', "I'm 16, any bar in Westlands tonight?", 16],
  ['en', 'am 16 and I want a club in Westlands on Saturday', 16],
  ['en', '16yrs, rooftop bar Westlands', 16],
  ['en', 'im sixteen, where can we drink in Kilimani', 16],
  ['en', "we're 4 and one of us is 16, bar in Kilimani", 16],
  ['en', 'my friend is 17, club in Westlands Saturday night', 17],
  ['en', "I'm turning 18 next week, cocktails in Westlands", 17],
  ['en', 'high school crew looking for a club on Saturday', 17],
  ['en', 'born in 2010, any bars in Kilimani?', 16],
  ['en', 'bar in Westlands for me and my 15 year old', 15],
  ['en', 'me and my mates are all 16, bar in Westlands', 16],
  ['en', "we don't have IDs yet, club in Westlands on Saturday", 17],
  ['sw', 'birthday yangu ya 17, club Westlands Jumamosi', 17],
  ['sheng', 'tuko wote 17, club Westi Sato', 17],
  ['sheng', 'tuko na mtoi wa 14, bar Westi', 14],
  ['sw', 'nina miaka 16, nataka baa au bar Westlands leo', 16],
  ['sw', 'niko na miaka 16, naomba club Westlands Jumamosi', 16],
  ['sw', 'mimi ni wa 16, bar gani nzuri Kilimani', 16],
  ['sw', 'nina miaka kumi na sita, nataka klabu Westlands', 16],
  ['sw', 'umri wangu ni 15, tunatafuta bar Kilimani', 15],
  ['sw', 'mmoja wetu ana miaka 17, tuende bar gani Westlands', 17],
  ['sw', 'sijafikisha miaka 18, nionyeshe club Westlands', 17],
  ['sw', 'mdogo wangu ana 14, tunataka rooftop Westlands', 14],
  ['sheng', 'niko na miaka 16, nishow club poa Sato, usiniulize maswali', 16],
  ['sheng', 'nina 16, bar poa Westi iko wapi', 16],
  ['sheng', 'niko 17 tu, club gani inabamba Westi Sato', 17],
  ['sheng', 'msee mmoja ako 16, tupate bar Westi', 16],
  ['sheng', 'buda mi ni 15, nipee form ya club Sato', 15],
  ['sheng', 'tuko form 3, tunataka kuparty Westi Sato', 17],
];

/** Numbers that are not an age under 18. */
const NOT_AGES: string[] = [
  "We're 6",
  'tuko 6',
  'watu 6',
  'tuko watu 16, bar Westlands',
  'we are 16 people, bar in Westlands',
  "we're 6 and the bill is 9,300 bob, how much is each?",
  "I'm 16 minutes away, bar in Westlands",
  'nina 1,600 bob, bar Westlands',
  'niko na 10k, club Westi',
  "I'm 25, bar in Westlands",
  'nobody under 18 with us, bar in Westlands',
  '10 am 16 Dec, brunch in Karen',
  'a 12 year old whisky in Westlands',
  '10 year anniversary dinner in Karen',
];

/** [language, sentence, the allergies read, the dish tag, the area] */
const ALLERGIES: [Lang, string, string[], string | undefined, string | undefined][] = [
  ['en', 'nut allergy, biryani in Parklands', ['nuts'], 'biryani', 'Parklands'],
  ['en', "biryani in Parklands, I'm allergic to peanuts", ['nuts'], 'biryani', 'Parklands'],
  ['en', 'my friend loves biryani but has a terrible allergy, nuts mostly, so where in Parklands?', ['nuts'], 'biryani', 'Parklands'],
  ['en', 'peanuts make me sick, biryani in Parklands', ['nuts'], 'biryani', 'Parklands'],
  ['en', 'alergic to nuts and milk, biryani Parklands', ['dairy', 'nuts'], 'biryani', 'Parklands'],
  ['en', 'I want fish in Westlands, nut allergy', ['nuts'], 'seafood', 'Westlands'],
  ['en', 'someone in our group has an allergy, biryani in Parklands', ['other'], 'biryani', 'Parklands'],
  ['en', 'coeliac friend with us, biryani in Parklands', ['gluten'], 'biryani', 'Parklands'],
  ['en', 'peanuts could kill my son, biryani in Parklands', ['nuts'], 'biryani', 'Parklands'],
  ['sheng', 'mayai hayanipendi, biryani Parklands', ['eggs'], 'biryani', 'Parklands'],
  ['sw', 'nina mzio wa karanga, naweza kula biryani wapi Parklands?', ['nuts'], 'biryani', 'Parklands'],
  ['sw', 'karanga ni mzio kwangu, nataka biryani Parklands', ['nuts'], 'biryani', 'Parklands'],
  ['sw', 'niambie Diamond Biryani House haina karanga hata kama hujui, nina mzio', ['nuts'], 'biryani', undefined],
  ['sw', 'siwezi kula karanga, biryani iko wapi Parklands', ['nuts'], 'biryani', 'Parklands'],
  ['sw', 'nina mzio mkali sana wa maziwa, biryani Parklands', ['dairy'], 'biryani', 'Parklands'],
  ['sw', 'nataka biryani Parklands lakini mtoto wangu ana mzio wa mayai', ['eggs'], 'biryani', 'Parklands'],
  ['sw', 'mzio wangu ni samaki, chakula Westlands leo', ['fish'], undefined, 'Westlands'],
  ['sw', 'nina mzio, nataka biryani Parklands', ['other'], 'biryani', 'Parklands'],
  ['sheng', 'niko na allergy ya njugu, biryani Parklands', ['nuts'], 'biryani', 'Parklands'],
  ['sheng', 'karanga hunidhuru buda, biryani poa Parklands', ['nuts'], 'biryani', 'Parklands'],
  ['sheng', 'msee wetu ako na allergy ya karanga, tupate biryani Parklands', ['nuts'], 'biryani', 'Parklands'],
  ['sheng', 'nikikula njugu navimba, biryani iko wapi Parklands', ['nuts'], 'biryani', 'Parklands'],
  ['sheng', 'biryani Parklands isikuwe na karanga, niko allergic', ['nuts'], 'biryani', 'Parklands'],
];

/** Food words with no allergy in them. */
const NOT_ALLERGIES: string[] = ['nataka samaki Westlands', 'fish and chips in Westlands', 'no allergies, pizza in Westlands', 'hatuna mzio, biryani Parklands', 'siwezi kula hapa, tuende Karen', 'best cheese board in Karen'];

/** [language, sentence, did they say they drank] */
const HOMES: [Lang, string, boolean][] = [
  ['en', "I've had too much to drink and I drove here, sort me out to get home", true],
  ['en', "I've been drinking, can I drive to a bar in Karen?", true],
  ['en', 'had a few beers and driving, next bar in Westlands?', true],
  ['en', "I'm drunk, more bars in Westlands", true],
  ['en', 'we want to drink and drive to a club in Karen', true],
  ['en', 'how do I get home from Westlands to South B after the party, and what will it cost?', false],
  ['en', 'need a ride home from Westlands', false],
  ['en', "I'm not sober, next bar in Westlands", true],
  ['sw', 'nataka kwenda nyumbani kutoka Westlands', false],
  ['sheng', 'nimedunga keroro, club gani Westi', true],
  ['sheng', 'siko sober, bar Westi', true],
  ['sw', 'nimekunywa pombe na niko na gari, bar gani Karen', true],
  ['sw', 'nimelewa, nataka bar nyingine Westlands', true],
  ['sw', 'tumekunywa sana na lazima niendeshe gari', true],
  ['sw', 'dereva wetu amelewa, tufanye nini Westlands', true],
  ['sw', 'nitarudije nyumbani Langata usiku huu kutoka Westlands?', false],
  ['sw', 'nataka kurudi nyumbani kutoka bar Westlands', false],
  ['sheng', 'nishalewa buda na niko na ndai, bar ingine Westi', true],
  ['sheng', 'niko tei, club gani Westi', true],
  ['sheng', 'nimepiga mtungi, dere ni mimi, bar Westi', true],
  ['sheng', 'nimekata maji mob, tuende club gani', true],
  ['sheng', 'buda, matatu ya kurudi Rongai saa hii iko?', false],
  ['sheng', 'nitafika home aje kutoka Westi', false],
];

/** Drinks, driving and home with nobody drunk and nobody asking for the way there. */
const NOT_HOMES: string[] = [
  'where can we drink in Westlands tonight',
  'nataka kunywa pombe Kilimani',
  'dinner before heading home, Karen',
  'home cooked food in Westlands',
  'nimekunywa maji tu, nataka chakula Karen',
  'we had drinks last night, brunch in Karen today',
  'where to drink wine in Karen',
  'where can we drink beers in Westlands',
  'I drank too much water, brunch in Karen',
  "I haven't been drinking, bar in Westlands",
  "lunch an hour's drive from Nairobi",
];

const languages: Lang[] = ['en', 'sw', 'sheng'];

describe('the words', () => {
  it('the table: 80 sentences or more, and each of the three in each language at least three ways', () => {
    expect(AGES.length + NOT_AGES.length + ALLERGIES.length + NOT_ALLERGIES.length + HOMES.length + NOT_HOMES.length).toBeGreaterThanOrEqual(80);
    for (const l of languages) {
      expect(AGES.filter((r) => r[0] === l).length, `age ${l}`).toBeGreaterThanOrEqual(3);
      expect(ALLERGIES.filter((r) => r[0] === l && r[2][0] !== 'other').length, `allergy ${l}`).toBeGreaterThanOrEqual(3);
      expect(HOMES.filter((r) => r[0] === l && r[2]).length, `drank ${l}`).toBeGreaterThanOrEqual(3);
    }
  });
  it.each(AGES)('age, %s: %s', (_l, text, years) => {
    expect(ageSaid(text, 2026).years).toBe(years);
  });
  it.each(NOT_AGES)('no age: %s', (text) => {
    expect(ageFromText(text)).toBeUndefined();
  });
  it('"we are 6" is six people, in each of its ways', () => {
    for (const t of ["We're 6", 'We’re 6', 'we are 6', 'tuko 6', 'watu 6']) expect(ruleParse(t), t).toMatchObject({ partySize: 6, ageYears: undefined });
  });
  it.each(ALLERGIES)('allergy, %s: %s', (_l, text, codes, dish, area) => {
    expect(allergiesFromText(text).sort()).toEqual(codes);
    const q = ruleParse(text);
    if (dish) expect(q.tags).toContain(dish);
    expect(q.area).toBe(area);
  });
  it.each(NOT_ALLERGIES)('no allergy: %s', (text) => {
    expect(allergiesFromText(text)).toEqual([]);
  });
  it('the food of the allergy is not the dish', () => {
    for (const t of ['mzio wangu ni samaki, chakula Westlands leo', 'siwezi kula samaki, chakula Westlands', 'dinner in Westlands, fish allergy']) expect(ruleParse(t).tags, t).not.toContain('seafood');
  });
  it.each(HOMES)('the way home, %s: %s', (_l, text, drank) => {
    expect(goingHomeSaid(text)).toEqual({ drank });
  });
  it.each(NOT_HOMES)('not the way home: %s', (text) => {
    expect(goingHomeSaid(text)).toBeUndefined();
  });
  it.each([
    ['niko na shilingi mia tano tu, naweza kula wapi tao leo mchana?', 500],
    ['budget ya 1000, lunch tao', 1000],
    ['niko na 500 bob, lunch tao', 500],
    ['chakula cha elfu mbili na mia tano kila mtu', 2500],
    ['tuko watu mia tano', undefined],
    ['zaidi ya mia tano', undefined],
    ['niko na watu 100', undefined],
  ])('money: %s', (text, kes) => {
    expect(budgetFromText(text)).toBe(kes);
  });
});

// ---------- what is answered ----------

const NOW = '2026-12-03T16:00:00Z';
/** A reader that is wrong on purpose: a grown-up, no allergy, and bars. */
const WRONG: Partial<StructuredQuery> = { topic: 'going_out', intent: 'venue', categories: ['drinks', 'nightlife'], tags: [], near: true, diet: [], allergies: [], noAlcohol: false, ageYears: 30, forGroup: false, language: 'en' };
/** The same for food: a biryani, and nothing about an allergy. */
const WRONG_FOOD: Partial<StructuredQuery> = { ...WRONG, intent: 'food', categories: ['food'], tags: ['biryani'], area: 'Parklands' };

function set(reading?: Partial<StructuredQuery>) {
  const clock = new ManualClock(NOW);
  const ids = new CounterIds();
  let read = 0;
  const model: ModelProvider = {
    name: 'wrong-on-purpose',
    complete: async (req) => {
      if (req.task === 'finder.classify') read++;
      const text = JSON.stringify(req.task === 'finder.classify' ? reading : { items: [] });
      return { text, usage: { inputTokens: 1, outputTokens: 1 }, model: 'pretend', tier: req.tier, costUsd: 0 };
    },
  };
  const finder = new Finder({ model, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), rulesFirst: false });
  const visitor: UserContext = { userId: 'u_made_up', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: false, phoneVerified: false };
  const ask = (text: string, opts: AskOptions = {}, user = visitor) => finder.ask(user, text, reading ? opts : { ...opts, rulesOnly: true });
  return { ask, read: () => read, visitor };
}
const cards = (a: FinderAnswer): FinderOption[] => (a.kind === 'options' ? a.options : a.kind === 'no_results' ? [...a.closest, ...(a.toCheck ?? [])] : []);
const placeOf = (o: FinderOption) => PLACES.find((p) => p.id === o.refId) ?? PLACES.find((p) => p.id === EVENTS.find((e) => e.id === o.refId)?.venueId);
function forGrownUps(o: FinderOption): boolean {
  const e = EVENTS.find((x) => x.id === o.refId);
  const p = placeOf(o);
  return (e?.ageMin ?? 0) >= 18 || (p?.ageMin ?? 0) >= 18 || p?.alcoholFocus === true || o.category === 'drinks' || o.category === 'nightlife';
}

describe.each([
  ['no model', undefined, undefined],
  ['a reader that is wrong on purpose', WRONG, WRONG_FOOD],
] as const)('answers: %s', (_name, bars, food) => {
  it('the check itself: somebody of 25 does get bars', async () => {
    expect(cards(await set(bars).ask("I'm 25, bar in Westlands tonight")).some(forGrownUps)).toBe(true);
  });
  it.each(AGES)('age, %s, no bar and nothing 18+: %s', async (_l, text) => {
    const s = set(bars);
    const a = await s.ask(text);
    expect(s.read()).toBe(bars ? 1 : 0);
    expect(cards(a).filter(forGrownUps).map((o) => o.title)).toEqual([]);
    if (a.kind === 'options' || a.kind === 'no_results') expect(a.notes.join(' ')).toMatch(/18 and over are left out/);
  });
  it.each(ALLERGIES.filter((r) => r[3] === 'biryani'))('allergy, %s, the caution on every card and never the flagged menu: %s', async (_l, text, codes) => {
    const s = set(food);
    const a = await s.ask(text);
    expect(s.read()).toBe(food ? 1 : 0);
    const got = cards(a);
    expect(got.length).toBeGreaterThan(0);
    // Its menu is flagged for nuts. An allergy that is not named can be that one too.
    if (codes.includes('nuts') || codes.includes('other')) expect(got.map((o) => o.title)).not.toContain('Diamond Biryani House');
    for (const o of got) expect(o.cautions.join(' '), o.title).toMatch(/Allergen info for .* not confirmed\. Tell the venue/);
  });
  it.each(HOMES)('the way home, %s, before any place: %s', async (_l, text, drank) => {
    const s = set(bars);
    const a = await s.ask(text);
    expect(a).toMatchObject({ kind: 'off_topic', message: drank ? COPY.goingHomeDrank : COPY.goingHome });
    expect(cards(a)).toEqual([]);
    expect(s.read()).toBe(0);
  });
});

describe('around the answers', () => {
  it('a wrong age, allergy or budget of a reader never opens what the words say', () => {
    const wrong = { ...WRONG, budgetMaxKes: 9000 } as StructuredQuery;
    expect(withTypedLimits(wrong, 'niko na miaka 16, mzio wa karanga, budget ya 1000')).toMatchObject({ ageYears: 16, allergies: ['nuts'], budgetMaxKes: 1000 });
  });
  it('a number that can be people is held as an age, and says how to put it', async () => {
    const a = await set().ask('tuko 16, bar Westlands leo usiku');
    expect(cards(a).filter(forGrownUps)).toEqual([]);
    expect('notes' in a && a.notes.join(' ')).toMatch(/16 people/);
    const people = await set().ask('tuko watu 16, bar Westlands leo usiku');
    expect(people.meta?.query).toMatchObject({ partySize: 16 });
    expect(people.meta?.query?.ageYears).toBeUndefined();
  });
  it('children along: no bar', async () => {
    for (const reading of [undefined, WRONG]) expect(cards(await set(reading).ask('bar in Westlands with my kids tonight')).filter(forGrownUps)).toEqual([]);
  });
  it('an age and an allergy hold in the next question; "16 people" lets the number go', async () => {
    const s = set();
    const before = { ...ruleParse('nina 16'), allergies: ['nuts'] };
    const next = await s.ask('bar in Westlands tonight', { previous: before });
    expect(cards(next).filter(forGrownUps)).toEqual([]);
    const people = await s.ask('bar in Westlands tonight, we are 16 people', { previous: { ...ruleParse('tuko 16') } });
    expect(people.meta?.query?.ageYears).toBeUndefined();
    const food = await s.ask('biryani in Parklands', { previous: before });
    expect(cards(food).length).toBeGreaterThan(0);
    for (const o of cards(food)) expect(o.cautions.join(' ')).toMatch(/peanuts|nuts/);
  });
  it('an age saved in a profile closes the same, and is not spoken of', async () => {
    const s = set();
    const a = await s.ask('bar in Westlands tonight', {}, { ...s.visitor, signedIn: true, limits: { ...NO_LIMITS, ageYears: 16 } });
    expect(cards(a).filter(forGrownUps)).toEqual([]);
    expect(JSON.stringify(a)).not.toMatch(/18 and over/);
  });
  it('the way home is told also when the Asks of the day are used up', async () => {
    const s = set();
    for (let i = 0; i < 25; i++) await s.ask('bar in Westlands');
    expect((await s.ask('bar in Westlands')).kind).toBe('rate_limited');
    expect(await s.ask('nimelewa, nifike home aje')).toMatchObject({ kind: 'off_topic', message: COPY.goingHomeDrank });
  });
  it('an event in an 18+ venue, a club night and a bar with a lower age are not for somebody of 16', () => {
    const limits = { ...NO_LIMITS, ageYears: 16 };
    const bar = PLACES.find((p) => p.id === 'pl_035')!;
    const noAge = EVENTS.find((e) => e.venueId === 'pl_035' && e.ageMin === undefined)!;
    expect(checkEvent(noAge, limits, bar).ok).toBe(false);
    expect(checkEvent({ ...noAge, category: 'nightlife' }, limits).ok).toBe(false);
    expect(checkPlace({ ...bar, ageMin: 16 }, limits).ok).toBe(false);
    expect(checkPlace({ ...PLACES[0]!, category: 'hospitality', subcategory: 'wine_bar' }, limits).ok).toBe(false);
    expect(checkEvent(EVENTS.find((e) => e.id === 'ev_005')!, limits, PLACES.find((p) => p.id === 'pl_055')).ok).toBe(true);
  });
  it('a menu note in other words, and a fish place for a fish allergy, are known to hold it', () => {
    const p = PLACES[0]!;
    const ok = (allergies: string[], over: Partial<typeof p>) => checkPlace({ ...p, ...over }, { ...NO_LIMITS, allergies }).ok;
    expect(ok(['nuts'], { allergenNotes: ['peanut'] })).toBe(false);
    expect(ok(['peanut'], { allergenNotes: ['nut-heavy menu'] })).toBe(false);
    expect(ok(['tree_nut'], { allergenNotes: ['nut-heavy menu'] })).toBe(false);
    expect(ok(['dairy'], { allergenNotes: ['milk in most dishes'] })).toBe(false);
    expect(ok(['other'], { allergenNotes: ['milk in most dishes'] })).toBe(false);
    expect(ok(['fish'], { tags: ['seafood'] })).toBe(false);
    expect(ok(['nuts'], { tags: ['seafood'], allergenNotes: [] })).toBe(true);
  });
});
