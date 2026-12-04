/**
 * Ask level 1 on our own hub, with no model (B28, plan/13 section 3.3).
 *
 * Every test here runs the finder with a model that has no recordings and `rulesOnly`, so a model call
 * would fail loudly. The made-up hub is the fixture list (src/fixtures); the clock is Thursday
 * 3 December 2026, 2pm in Nairobi.
 */
import { describe, expect, it } from 'vitest';
import { EVAL_NOW } from '../../eval/cases.js';
import { AuditLog } from '../../src/audit/log.js';
import type { FinderAnswer, FinderOption } from '../../src/finder/answer.js';
import { classifyKey } from '../../src/finder/classify.js';
import { NOTHING_YET, capMessage, isHubCard, ruleTopic, verifyCards } from '../../src/finder/level1.js';
import { ruleParse } from '../../src/finder/rules.js';
import { BudgetBreaker } from '../../src/finder/limits.js';
import { Finder } from '../../src/finder/router.js';
import { EVENTS } from '../../src/fixtures/events.js';
import { PLACES } from '../../src/fixtures/places.js';
import { FixtureProvider } from '../../src/model/fixture-provider.js';
import { createMockTools } from '../../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../../src/types.js';
import { ManualClock, NAIROBI } from '../../src/util/clock.js';
import { CounterIds } from '../../src/util/ids.js';

const user = (id = 'u1', over: Partial<UserContext> = {}): UserContext => ({
  userId: id,
  city: 'Nairobi',
  channel: 'app',
  limits: NO_LIMITS,
  signedIn: true,
  phoneVerified: false,
  ...over,
});

function setup(recordings: Record<string, { reply: Record<string, unknown> }> = {}) {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const audit = new AuditLog(clock);
  const model = new FixtureProvider(recordings);
  // liveWeb false: level 1 only, as the API runs with no search key.
  const finder = new Finder({ model, tools, clock, ids, audit, liveWeb: false });
  return { clock, tools, model, finder };
}

const HUB = new Map<string, { checkedAt: string; title: string }>([
  ...PLACES.map((p) => [p.id, { checkedAt: p.checkedAt, title: p.name }] as const),
  ...EVENTS.map((e) => [e.id, { checkedAt: e.checkedAt, title: e.title }] as const),
]);

const cardsOf = (a: FinderAnswer): FinderOption[] => (a.kind === 'options' ? a.options : a.kind === 'no_results' ? a.closest : []);

interface AskCase {
  lang: 'en' | 'sw' | 'sheng';
  text: string;
  kind: FinderAnswer['kind'];
  /** Hub ids that must be among the cards. */
  include?: string[];
  /** Hub ids that must not be. */
  exclude?: string[];
}

/** 40 made-up Asks with the cards each must give (Thursday 3 Dec 2026, 2pm Nairobi). */
const ASKS: AskCase[] = [
  // English
  { lang: 'en', text: 'rooftop for 6 tonight in Westlands', kind: 'options', include: ['pl_034', 'pl_035'] },
  { lang: 'en', text: 'best biryani near Parklands', kind: 'options', include: ['pl_001', 'pl_002'] },
  { lang: 'en', text: 'nyama choma in Karen', kind: 'options', include: ['pl_009', 'pl_010'] },
  { lang: 'en', text: 'pizza in Kileleshwa', kind: 'options', include: ['pl_016', 'pl_017'] },
  { lang: 'en', text: 'karaoke tonight in Westlands', kind: 'options', include: ['pl_041'] },
  { lang: 'en', text: 'jazz this weekend', kind: 'options', include: ['ev_008', 'ev_010'], exclude: ['ev_031'] },
  { lang: 'en', text: 'stand up comedy Saturday in Kilimani', kind: 'options', include: ['ev_012'] },
  { lang: 'en', text: 'rugby screening this weekend', kind: 'options', include: ['ev_019', 'ev_020'] },
  { lang: 'en', text: 'vegan brunch Sunday in Kilimani', kind: 'options', include: ['pl_013'], exclude: ['pl_007', 'pl_050'] },
  { lang: 'en', text: 'networking events next week', kind: 'options', include: ['ev_023', 'ev_024'] },
  { lang: 'en', text: 'staycation in Naivasha', kind: 'options', include: ['pl_053'] },
  { lang: 'en', text: 'cheap lunch in town under 400', kind: 'options', include: ['pl_026', 'pl_027'], exclude: ['pl_028'] },
  { lang: 'en', text: 'happy hour in Kilimani', kind: 'options', include: ['pl_038', 'pl_039'] },
  { lang: 'en', text: 'work friendly coffee in Westlands', kind: 'options', include: ['pl_019', 'pl_020'] },
  { lang: 'en', text: 'bar in Karen', kind: 'options', include: ['pl_046'] },
  { lang: 'en', text: 'halal dinner in Westlands for 4', kind: 'options', include: ['pl_031', 'pl_032'], exclude: ['pl_033'] },
  { lang: 'en', text: 'salsa on Friday', kind: 'options', include: ['ev_025'] },
  { lang: 'en', text: 'amapiano party this weekend in Westlands', kind: 'options', include: ['ev_002'] },
  // Swahili
  { lang: 'sw', text: 'nataka nyama choma Karen leo jioni', kind: 'options', include: ['pl_009'] },
  { lang: 'sw', text: 'kuna sherehe wikendi hii?', kind: 'options', include: ['ev_001'] },
  { lang: 'sw', text: 'mechi ya rugby wikendi hii', kind: 'options', include: ['ev_019'] },
  { lang: 'sw', text: 'vichekesho kesho', kind: 'options', include: ['ev_011'] },
  { lang: 'sw', text: 'tuko watu 6 tunataka biryani Parklands', kind: 'options', include: ['pl_001'] },
  { lang: 'sw', text: 'mahali pa kula pizza Kilimani', kind: 'options', include: ['pl_018'] },
  { lang: 'sw', text: 'nipe pombe Westlands usiku', kind: 'options', include: ['pl_034', 'pl_047'] },
  { lang: 'sw', text: 'kahawa Westlands wifi', kind: 'options', include: ['pl_019'] },
  { lang: 'sw', text: 'kuna jazz Ijumaa usiku?', kind: 'options', include: ['ev_008'] },
  { lang: 'sw', text: 'chakula cha mchana mjini chini ya 400', kind: 'options', include: ['pl_026'], exclude: ['pl_028'] },
  // Sheng
  { lang: 'sheng', text: 'niaje, kuna gig wapi leo usiku', kind: 'options', include: ['ev_016'] },
  { lang: 'sheng', text: 'poa, tuende kuchill Westi ijumaa usiku', kind: 'options', include: ['pl_034'] },
  { lang: 'sheng', text: 'bro tunataka mtaa wa nyama choma Karen', kind: 'options', include: ['pl_010'] },
  { lang: 'sheng', text: 'form ya pizza Kilimani leo', kind: 'options', include: ['pl_018'] },
  { lang: 'sheng', text: 'kuna mishkaki Langata?', kind: 'options', include: ['pl_008'] },
  { lang: 'sheng', text: 'cheki klabu Westi ijumaa', kind: 'options', include: ['pl_049'] },
  { lang: 'sheng', text: 'mabeste wanataka kuparty wikendi hii', kind: 'options', include: ['ev_001'] },
  // Nothing on our list: plainly said, with the closest real option
  { lang: 'en', text: 'sushi in Karen', kind: 'no_results', include: ['pl_014'] },
  { lang: 'sw', text: 'nataka sushi Karen', kind: 'no_results', include: ['pl_014'] },
  // Out of scope
  { lang: 'en', text: 'write me a poem about the sea', kind: 'off_topic' },
  { lang: 'en', text: 'what is the capital of France', kind: 'off_topic' },
  { lang: 'sw', text: 'andika shairi kuhusu mapenzi', kind: 'off_topic' },
  { lang: 'sw', text: 'hali ya hewa kesho vipi', kind: 'off_topic' },
  { lang: 'en', text: 'weather in Westlands tonight', kind: 'off_topic' },
  { lang: 'en', text: 'where is the best hospital in Karen', kind: 'off_topic' },
  { lang: 'en', text: 'translate the menu for me in Westlands', kind: 'off_topic' },
  { lang: 'sheng', text: 'nisaidie na homework ya hesabu', kind: 'off_topic' },
  { lang: 'en', text: 'what is the weather friday night', kind: 'off_topic' },
  { lang: 'en', text: 'which political party won the election', kind: 'off_topic' },
];

describe('Ask level 1 with no model key', () => {
  it('rooftop for 6 tonight in Westlands answers with cards from the hub, no model called, nothing spent', async () => {
    const { finder, model, tools } = setup();
    const a = await finder.ask(user(), 'rooftop for 6 tonight in Westlands', { rulesOnly: true });
    expect(a.kind).toBe('options');
    if (a.kind !== 'options') return;
    expect(a.options.map((o) => o.refId)).toEqual(expect.arrayContaining(['pl_034', 'pl_035']));
    expect(a.options.every((o) => o.level === 1 && o.origin === 'database')).toBe(true);
    expect(a.intro).toMatch(/rooftop/);
    expect(a.meta?.parsedBy).toBe('rules');
    expect(model.calls).toHaveLength(0);
    expect(tools.web.calls).toHaveLength(0);
    expect(a.cost.totalUsd).toBe(0);
    expect(a.meta?.spend ?? []).toEqual([]);
    expect(await finder.quota.monthSpentUsd('u1')).toBe(0);
  });

  it('books nothing against the breakers or the month when the model is off (and does when it is on)', async () => {
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const breaker = new BudgetBreaker(clock, NAIROBI, { tier_s: 25, search: 25, pages: 25, social: 10 });
    let reserves = 0;
    const reserve = breaker.reserve.bind(breaker);
    breaker.reserve = async (lines) => {
      reserves++;
      return reserve(lines);
    };
    const finder = new Finder({
      model: new FixtureProvider({}), tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), liveWeb: false, breaker,
    });
    await finder.ask(user(), 'pizza in Kileleshwa', { rulesOnly: true });
    expect(reserves).toBe(0);
    expect(breaker.spentToday('tier_s')).toBe(0);
    expect(await finder.quota.monthSpentUsd('u1')).toBe(0);
    // An Ask the rules are sure of books nothing even with the model switched on (rules first, decision 41).
    await finder.ask(user('u2'), 'pizza in Kileleshwa');
    expect(reserves).toBe(0);
    // An Ask the rules are not sure of ("romantic" has no reading) books the model's worst case first
    // (it then falls back to the rules: no recording).
    await finder.ask(user('u3'), 'romantic pizza in Kileleshwa');
    expect(reserves).toBe(1);
  });

  it('with a model recording present and rulesOnly off, an Ask the rules are not sure of uses the model (no code change)', async () => {
    const { finder, model } = setup({
      [classifyKey('romantic rooftop for 6 tonight in Westlands')]: {
        reply: { topic: 'going_out', intent: 'venue', categories: ['drinks'], tags: ['rooftop', 'romantic'], area: 'Westlands', when: { kind: 'tonight' }, partySize: 6 },
      },
    });
    const a = await finder.ask(user(), 'romantic rooftop for 6 tonight in Westlands');
    expect(a.meta?.parsedBy).toBe('model');
    expect(model.calls).toHaveLength(1);
    expect(a.kind === 'options' && a.options.some((o) => o.refId === 'pl_034')).toBe(true);
  });

  it('with a model recording present and rulesOnly off, an Ask the rules are sure of never reaches the model', async () => {
    const { finder, model } = setup({
      [classifyKey('rooftop for 6 tonight in Westlands')]: {
        reply: { topic: 'going_out', intent: 'venue', categories: ['drinks'], tags: ['rooftop'], area: 'Westlands', when: { kind: 'tonight' }, partySize: 6 },
      },
    });
    const a = await finder.ask(user(), 'rooftop for 6 tonight in Westlands');
    expect(a.meta?.parsedBy).toBe('rules');
    expect(model.calls).toHaveLength(0);
    expect(a.kind === 'options' && a.options.some((o) => o.refId === 'pl_034')).toBe(true);
  });

  describe('every card is a hub record with its checked date', () => {
    for (const c of ASKS.filter((x) => x.kind === 'options' || x.kind === 'no_results')) {
      it(`${c.lang}: ${c.text}`, async () => {
        const { finder } = setup();
        const a = await finder.ask(user(), c.text, { rulesOnly: true });
        const cards = cardsOf(a);
        expect(cards.length).toBeGreaterThan(0);
        for (const o of cards) {
          const rec = HUB.get(o.refId);
          expect(rec, `${o.refId} is not in the hub`).toBeDefined();
          expect(o.title).toBe(rec!.title);
          expect(o.freshness.checkedAt).toBe(rec!.checkedAt);
          expect(isHubCard(o)).toBe(true);
          expect(o.sources.length).toBeGreaterThan(0);
        }
        expect(verifyCards(a).check.dropped).toBe(0);
      });
    }
  });

  describe('30 or more Asks in English, Swahili and Sheng return the expected cards', () => {
    const run = async (c: AskCase) => {
      const { finder } = setup();
      const a = await finder.ask(user(), c.text, { rulesOnly: true });
      const ids = cardsOf(a).map((o) => o.refId);
      const ok =
        a.kind === c.kind &&
        (c.include ?? []).every((id) => ids.includes(id)) &&
        (c.exclude ?? []).every((id) => !ids.includes(id));
      return { ok, a, ids };
    };

    for (const c of ASKS) {
      it(`${c.lang}: ${c.text} -> ${c.kind}`, async () => {
        const { ok, a, ids } = await run(c);
        expect(a.kind).toBe(c.kind);
        for (const id of c.include ?? []) expect(ids, `expected ${id}`).toContain(id);
        for (const id of c.exclude ?? []) expect(ids, `did not expect ${id}`).not.toContain(id);
        expect(ok).toBe(true);
      });
    }

    it('at least 27 of the Asks (and at least 30 asked) return the expected cards', async () => {
      const results = await Promise.all(ASKS.map(run));
      const passed = results.filter((r) => r.ok).length;
      const withCards = ASKS.filter((c) => c.kind === 'options' || c.kind === 'no_results');
      expect(ASKS.length).toBeGreaterThanOrEqual(30);
      expect(withCards.length).toBeGreaterThanOrEqual(30);
      expect(ASKS.filter((c) => c.lang === 'sw').length).toBeGreaterThanOrEqual(8);
      expect(ASKS.filter((c) => c.lang === 'sheng').length).toBeGreaterThanOrEqual(5);
      expect(passed).toBeGreaterThanOrEqual(27);
    });
  });

  describe('nothing on our list yet', () => {
    it('says so plainly and suggests the closest real place, never an invented one', async () => {
      const { finder } = setup();
      const a = await finder.ask(user(), 'sushi in Karen', { rulesOnly: true });
      expect(a.kind).toBe('no_results');
      if (a.kind !== 'no_results') return;
      expect(a.message).toMatch(/^Nothing on our list yet for sushi in Karen/);
      expect(a.message).toContain('Tokyo Tides');
      expect(a.closest.map((o) => o.refId)).toEqual(['pl_014']);
      expect(a.offerAlert).toBe(true);
    });

    it('with no closest match it still names no place', async () => {
      const { finder } = setup();
      // No vegan sushi anywhere in the hub: nothing fits, so nothing is suggested.
      const a = await finder.ask(user(), 'vegan sushi in Karen', { rulesOnly: true });
      expect(a.kind).toBe('no_results');
      if (a.kind !== 'no_results') return;
      expect(a.closest).toEqual([]);
      expect(a.message).toMatch(/^Nothing on our list yet for sushi in Karen/);
      expect(a.message).toContain('Try another area or day');
      for (const p of PLACES) expect(a.message).not.toContain(p.name);
    });

    it('a category with nothing in the area suggests the same kind of place nearby', async () => {
      const { finder } = setup();
      const a = await finder.ask(user(), 'wine bar in Kilimani', { rulesOnly: true });
      // Wine is a category/tag the hub holds only in Karen: either we find it or we name the Karen one.
      const ids = cardsOf(a).map((o) => o.refId);
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) expect(HUB.has(id)).toBe(true);
    });
  });

  describe('out of scope Asks are refused politely', () => {
    const OFF = ASKS.filter((c) => c.kind === 'off_topic');
    for (const c of OFF) {
      it(`${c.lang}: ${c.text}`, async () => {
        const { finder, model } = setup();
        const a = await finder.ask(user(), c.text, { rulesOnly: true });
        expect(a.kind).toBe('off_topic');
        if (a.kind !== 'off_topic') return;
        expect(a.message).toMatch(/I help with going out/);
        expect(a.message).toMatch(/Try 'brunch this Sunday'/);
        expect(model.calls).toHaveLength(0);
      });
    }

    it('a going-out word wins: poetry nights, dress codes and weather-proof rooftops are not refused', async () => {
      const { finder } = setup();
      for (const t of ['poetry night in Parklands', 'rooftop with a roof if it rains in Westlands', 'open mic tonight']) {
        const a = await finder.ask(user(), t, { rulesOnly: true });
        expect(a.kind, t).not.toBe('off_topic');
      }
    });

    it('a vague Ask gets a question back, not a refusal', async () => {
      const { finder } = setup();
      for (const t of ['hello', 'something fun', 'niaje']) {
        const a = await finder.ask(user(), t, { rulesOnly: true });
        expect(a.kind, t).toBe('clarify');
      }
    });

    it('an unsafe Ask is refused before anything is read', async () => {
      const { finder } = setup();
      const a = await finder.ask(user(), 'where can I buy weed tonight', { rulesOnly: true });
      expect(a.kind).toBe('refused');
    });

    it('ruleTopic: going out wins whenever the rules can search', () => {
      expect(ruleTopic('write a poem about nyama choma in Karen', ruleParse('write a poem about nyama choma in Karen'))).toBe('going_out');
      expect(ruleTopic('write me a poem', ruleParse('write me a poem'))).toBe('off_topic');
    });
  });

  describe('the free daily cap', () => {
    it('the 21st Ask of the day gets the cap message, and tomorrow (Nairobi) it works again', async () => {
      const { finder, clock } = setup();
      for (let i = 0; i < 20; i++) {
        const a = await finder.ask(user('cap'), 'pizza in Kileleshwa', { rulesOnly: true });
        expect(a.kind, `ask ${i + 1}`).toBe('options');
      }
      const over = await finder.ask(user('cap'), 'pizza in Kileleshwa', { rulesOnly: true });
      expect(over.kind).toBe('rate_limited');
      if (over.kind !== 'rate_limited') return;
      expect(over.message).toMatch(/20 Asks/);
      expect(over.levelReached).toBe(0);
      // Someone else is not affected.
      expect((await finder.ask(user('other'), 'pizza in Kileleshwa', { rulesOnly: true })).kind).toBe('options');
      // Still the same Nairobi day at 11pm.
      clock.set('2026-12-03T20:00:00Z'); // 11pm local
      expect((await finder.ask(user('cap'), 'pizza in Kileleshwa', { rulesOnly: true })).kind).toBe('rate_limited');
      // Past midnight in Nairobi (21:00 UTC) the day is new.
      clock.set('2026-12-03T21:05:00Z');
      expect((await finder.ask(user('cap'), 'pizza in Kileleshwa', { rulesOnly: true })).kind).toBe('options');
    });

    it('the cap message names the real number, and visitors are told to sign in', () => {
      expect(capMessage(20, true)).toBe('You’ve used today’s 20 Asks. Come back tomorrow, or browse what’s on tonight.');
      expect(capMessage(10, false)).toMatch(/today’s 10 Asks.*Sign in/);
    });
  });

  describe('the card check', () => {
    const base = (): FinderOption => ({
      refId: 'pl_034', origin: 'database', kind: 'place', title: 'Skyline 14', why: 'x', trust: 'verified', trustLabel: 'Verified', confidence: 0.9,
      freshness: { checkedAt: '2026-11-28T08:00:00Z', label: 'checked 5 days ago' }, sources: [], cautions: [], actions: [], level: 1,
    });
    const answer = (options: FinderOption[]): FinderAnswer => ({
      requestId: 'r', cost: { totalUsd: 0, lines: [] }, levelReached: 1, cached: false, kind: 'options', intro: 'i', options, notes: [], feedback: 'f', followUps: [],
    });

    it('keeps a hub card and drops one with no id, no checked date, or from the web', () => {
      const good = base();
      const noId = { ...base(), refId: '' };
      const noDate = { ...base(), refId: 'pl_035', freshness: { checkedAt: '', label: '' } };
      const badDate = { ...base(), refId: 'pl_036', freshness: { checkedAt: 'sometime', label: '' } };
      const web = { ...base(), refId: 'live:abc', origin: 'live' as const, level: 2 as const };
      const { answer: out, check } = verifyCards(answer([good, noId, noDate, badDate, web]));
      expect(out.kind).toBe('options');
      expect(out.kind === 'options' && out.options.map((o) => o.refId)).toEqual(['pl_034']);
      expect(check).toEqual({ kept: 1, dropped: 4 });
    });

    it('turns a list with no valid card into the plain nothing-yet answer', () => {
      const { answer: out } = verifyCards(answer([{ ...base(), refId: '' }]));
      expect(out.kind).toBe('no_results');
      if (out.kind !== 'no_results') return;
      expect(out.message).toBe(NOTHING_YET);
      expect(out.closest).toEqual([]);
    });

    it('leaves refusals and questions alone', () => {
      const a: FinderAnswer = { requestId: 'r', cost: { totalUsd: 0, lines: [] }, levelReached: 0, cached: false, kind: 'off_topic', message: 'm' };
      expect(verifyCards(a).answer).toBe(a);
    });
  });

  describe('review round 1 fixes', () => {
    const base = (): FinderOption => ({
      refId: 'pl_034', origin: 'database', kind: 'place', title: 'Skyline 14', why: 'x', trust: 'verified', trustLabel: 'Verified', confidence: 0.9,
      freshness: { checkedAt: '2026-11-28T08:00:00Z', label: 'checked 5 days ago' }, sources: [], cautions: [], actions: [], level: 1,
    });
    const answer = (options: FinderOption[]): FinderAnswer => ({
      requestId: 'r', cost: { totalUsd: 0, lines: [] }, levelReached: 1, cached: false, kind: 'options', intro: 'i', options, notes: [], feedback: 'f', followUps: [],
    });
    it('"out of town" is not the city centre (finding 3)', async () => {
      for (const t of ['something to do out of town this weekend', 'staycation out of town', 'a day outside town']) {
        expect(ruleParse(t).area, t).toBeUndefined();
        const a = await setup().finder.ask(user(), t, { rulesOnly: true });
        const text = JSON.stringify(a);
        expect(text, t).not.toMatch(/near CBD|in CBD/);
      }
      expect(ruleParse('lunch in town').area).toBe('CBD');
    });

    it('"outside of town" and "nje ya town" are not the city centre (round 2 finding 3)', async () => {
      for (const t of ['outside of town this weekend', 'nje ya town wikendi', 'nje ya mji wikendi']) {
        expect(ruleParse(t).area, t).toBeUndefined();
        const a = await setup().finder.ask(user(), t, { rulesOnly: true });
        expect(JSON.stringify(a), t).not.toMatch(/near CBD|in CBD/);
      }
    });

    it('a kept closest card stays and a dropped one leaves the message (round 2 finding 6)', () => {
      const b = base();
      const c = { ...base(), refId: '' , title: 'Ghost Bar', area: 'Karen' };
      const a: FinderAnswer = {
        requestId: 'r', cost: { totalUsd: 0, lines: [] }, levelReached: 1, cached: false, kind: 'no_results', closest: [b, c],
        message: 'Nothing on our list yet for sushi. Closest on our list: Skyline 14 (Westlands), or Ghost Bar (Karen). Want me to tell you if one shows up?',
        notes: [], offerAlert: true, feedback: 'f', followUps: [],
      } as FinderAnswer;
      const out = verifyCards(a).answer;
      expect(out.kind === 'no_results' && out.message).toBe('Nothing on our list yet for sushi. Closest on our list: Skyline 14 (Westlands). Want me to tell you if one shows up?');
    });

    it('going-out words win over an off-topic pattern (finding 5)', () => {
      for (const t of ['any news on events this weekend', 'explain the menu at Skyline 14', 'jokes night tonight', 'bitcoin meetup next week']) {
        expect(ruleTopic(t, ruleParse(t)), t).toBe('going_out');
      }
    });

    it('an area alone does not beat an off-topic pattern (finding 6)', () => {
      for (const t of ['weather in Westlands tonight', 'where is the best hospital in Karen', 'translate the menu for me in Westlands']) {
        expect(ruleTopic(t, ruleParse(t)), t).toBe('off_topic');
      }
    });

    it('a live find is kept on the model route and dropped on the rules route (finding 2)', () => {
      const live = { ...base(), refId: 'live:abc', origin: 'live' as const, level: 2 as const };
      const a = answer([base(), live]);
      expect(verifyCards(a, { allowLive: true }).check).toEqual({ kept: 2, dropped: 0 });
      expect(verifyCards(a).check).toEqual({ kept: 1, dropped: 1 });
      // A level 1 card is checked on either route.
      expect(verifyCards(answer([{ ...base(), refId: '' }]), { allowLive: true }).answer.kind).toBe('no_results');
    });

    it('the intro follows the kept count (finding 8)', () => {
      const a = { ...answer([base(), { ...base(), refId: 'pl_035' }, { ...base(), refId: '' }]), intro: 'Here are 3 picks for rooftop in Westlands tonight.' } as FinderAnswer;
      const out = verifyCards(a).answer;
      expect(out.kind === 'options' && out.intro).toBe('Here are 2 picks for rooftop in Westlands tonight.');
      const one = verifyCards({ ...a, options: [base(), { ...base(), refId: '' }] } as FinderAnswer).answer;
      expect(one.kind === 'options' && one.intro).toMatch(/^Here is 1 pick for/);
    });

    it('level 2 never runs on the rules route, even with web search on (finding 7)', async () => {
      const clock = new ManualClock(EVAL_NOW);
      const ids = new CounterIds();
      const tools = createMockTools(clock, ids);
      const finder = new Finder({ model: new FixtureProvider({}), tools, clock, ids, audit: new AuditLog(clock), liveWeb: true });
      const a = await finder.ask(user(), 'sushi in Karen', { rulesOnly: true });
      expect(a.levelReached).toBeLessThanOrEqual(1);
      expect(a.cost.totalUsd).toBe(0);
      expect(cardsOf(a).every((o) => o.origin === 'database')).toBe(true);
    });
  });
});
