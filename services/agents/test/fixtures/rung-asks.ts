/**
 * 100 made-up Asks, run through the real finder, one rung of the cost ladder each (pbp73).
 *
 * The finder is the real one on the fixture hub, a fixture model and the mock tools. Nothing here
 * reads a network, a key or a real person: the users are `u_rung_N`, the places are the fixtures.
 * The mix is fixed: 30 rules, 15 parse cache, 15 answer cache, 15 model, 15 live web, 10 stopped
 * before any reading.
 */
import { EVAL_NOW } from '../../eval/cases.js';
import { AuditLog } from '../../src/audit/log.js';
import type { FinderAnswer, RungBucket } from '../../src/finder/answer.js';
import { classifyKey } from '../../src/finder/classify.js';
import { BudgetBreaker } from '../../src/finder/limits.js';
import { Finder } from '../../src/finder/router.js';
import { FixtureProvider, type RecordingSet } from '../../src/model/fixture-provider.js';
import { createMockTools } from '../../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../../src/types.js';
import { ManualClock, NAIROBI } from '../../src/util/clock.js';
import { CounterIds } from '../../src/util/ids.js';

export interface FixtureAsk {
  text: string;
  /** The rung this Ask was built to reach. */
  want: RungBucket;
  answer: FinderAnswer;
}

export const FIXTURE_MIX: Record<RungBucket, number> = { rules: 30, parse_cache: 15, answer_cache: 15, model: 15, live_web: 15, none: 10 };

const AREAS = ['Westlands', 'Karen', 'Kilimani', 'Parklands', 'Kileleshwa'];
const RULE_THINGS = ['rooftop', 'nyama choma', 'pizza', 'karaoke', 'happy hour', 'coffee'];
const MODEL_THINGS = ['biryani', 'burgers', 'jazz', 'brunch', 'tacos'];
const LIVE_THINGS = ['sushi', 'ramen', 'pho', 'dumplings', 'ceviche'];

/** Unsafe or too vague to search: stopped before any reading. */
const STOPPED = ['hi', 'hello there', 'ok', 'something', 'anything', 'thanks', 'help', 'yes', 'maybe', 'hmm'];

const user = (n: number, over: Partial<UserContext> = {}): UserContext => ({
  userId: `u_rung_${n}`,
  city: 'Nairobi',
  channel: 'app',
  limits: NO_LIMITS,
  signedIn: true,
  phoneVerified: false,
  ...over,
});

const recordingFor = (text: string, thing: string, area: string) => ({
  reply: { topic: 'going_out', intent: 'food', categories: ['food'], tags: [thing], near: true, diet: [], forGroup: false, language: 'en', area },
  inputTokens: 400,
  outputTokens: 80,
});

function finder(recordings: RecordingSet, liveWeb: boolean): Finder {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  // The day's company caps are raised: 15 live Asks would trip the build-time search cap, and this test is about the rung, not the breaker.
  const breaker = new BudgetBreaker(clock, NAIROBI, { search: 100, pages: 100, tier_s: 100, tier_l: 100 });
  return new Finder({ model: new FixtureProvider(recordings), tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), breaker, liveWeb });
}

/**
 * The words of each Ask. Rules first (ps114): a plain "biryani in Westlands" is read by the rules and the
 * model is not asked, so the Asks built to reach the model say something the rules do not understand ("cosy").
 */
const combos = (things: string[], n: number, say: (thing: string, area: string) => string = (t, a) => `${t} in ${a}`): { text: string; thing: string; area: string }[] =>
  things.flatMap((thing) => AREAS.map((area) => ({ text: say(thing, area), thing, area }))).slice(0, n);
const cosy = (thing: string, area: string) => `a cosy ${thing} spot in ${area}`;

export async function runFixtureAsks(): Promise<FixtureAsk[]> {
  const out: FixtureAsk[] = [];
  const add = async (f: Finder, want: RungBucket, text: string, u: UserContext, rulesOnly = false) => {
    out.push({ text, want, answer: await f.ask(u, text, rulesOnly ? { rulesOnly: true } : {}) });
  };
  const modelAsks = combos(MODEL_THINGS, FIXTURE_MIX.model, cosy);
  const liveAsks = combos(LIVE_THINGS, FIXTURE_MIX.live_web, cosy);
  const recordings: RecordingSet = {};
  for (const a of [...modelAsks, ...liveAsks]) recordings[classifyKey(a.text)] = recordingFor(a.text, a.thing, a.area);

  let n = 0;
  const lean = finder(recordings, false);
  for (const a of combos(RULE_THINGS, FIXTURE_MIX.rules)) await add(lean, 'rules', a.text, user(n++), true);
  for (const a of STOPPED) await add(lean, 'none', a, user(n++), true);
  // The model reads each once; the same Ask from a person with a diet reads from the saved parse (a different answer key);
  // the same Ask from another person with no limits is the saved answer.
  for (const a of modelAsks) await add(lean, 'model', a.text, user(n++));
  for (const a of modelAsks) await add(lean, 'parse_cache', a.text, user(n++, { limits: { ...NO_LIMITS, diet: ['vegetarian'] } }));
  for (const a of modelAsks) await add(lean, 'answer_cache', a.text, user(n++));
  const live = finder(recordings, true);
  for (const a of liveAsks) await add(live, 'live_web', a.text, user(n++));
  return out;
}
