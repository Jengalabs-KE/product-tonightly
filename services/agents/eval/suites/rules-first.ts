/**
 * Rules first (ps114): how many Asks skip the model, and whether any got worse.
 *
 * Every distinct Ask in the eval sets goes through the finder twice, each time with a fresh person:
 *
 * - **model route** (`rulesFirst: false`): the model reads every Ask. Its recorded answer is the parse a
 *   good model should give (`fixtureRecordings`), so this is the answer to beat.
 * - **rules first** (the default): the rules read an Ask they are confident about and the model is not asked;
 *   any other Ask goes to the same recorded model.
 *
 * "Worse" means: the rules-first answer misses a check (`missesOf`, the rules-share checks) that the model
 * route passes, or answers with another kind, or with other cards in another order. A spy counts the model calls.
 *
 * Everything is made up; nothing reads a network.
 */
import { AuditLog } from '../../src/audit/log.js';
import { Finder } from '../../src/finder/router.js';
import { FixtureProvider } from '../../src/model/fixture-provider.js';
import { ModelError, type ModelProvider, type ModelRequest, type ModelResponse } from '../../src/model/provider.js';
import { createMockTools } from '../../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../../src/types.js';
import { ManualClock } from '../../src/util/clock.js';
import { CounterIds } from '../../src/util/ids.js';
import { EVAL_NOW } from '../cases.js';
import { missesOf, uniqueAsks, type ShareAsk, type ShareLang, SHARE_LANGS } from './rules-share.js';
import { fixtureRecordings } from './run-suites.js';

class CountingModel implements ModelProvider {
  readonly name: string;
  calls = 0;
  constructor(private readonly inner: ModelProvider) {
    this.name = `counting(${inner.name})`;
  }
  complete(req: ModelRequest): Promise<ModelResponse> {
    this.calls++;
    return this.inner.complete(req).catch((e: unknown) => {
      throw e instanceof ModelError ? e : new ModelError(String(e), 'config');
    });
  }
}

export interface FirstResult {
  ask: ShareAsk;
  /** The model was not asked. */
  skipped: boolean;
  /** Misses the model route does not have (must be none). */
  worse: string[];
  /** The cards or the kind of answer differ from the model route's. */
  differs: boolean;
  kind: string;
}

export interface RulesFirstShare {
  unique: number;
  skipped: number;
  /** Asks that skip the model, among the going-out Asks (the others are refused, asked back or off-topic). */
  goingOut: { total: number; skipped: number };
  byLang: Record<ShareLang, { total: number; skipped: number }>;
  worse: FirstResult[];
  differs: FirstResult[];
  /** Model calls the model route made for these Asks, and the rules-first route made. */
  modelCalls: { modelRoute: number; rulesFirst: number };
  results: FirstResult[];
}

function cardIds(a: Awaited<ReturnType<Finder['ask']>>): string[] {
  return a.kind === 'options' ? a.options.map((o) => o.refId) : a.kind === 'no_results' ? a.closest.map((o) => o.refId) : [];
}

export async function runRulesFirst(): Promise<RulesFirstShare> {
  const { asks } = uniqueAsks();
  const recordings = fixtureRecordings();
  const build = (rulesFirst: boolean) => {
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const model = new CountingModel(new FixtureProvider(recordings));
    const tools = createMockTools(clock, ids);
    // Level 2 (the live web) is off: this compares the reading of the Ask, not what the web adds.
    const finder = new Finder({ model, tools, clock, ids, audit: new AuditLog(clock), liveWeb: false, rulesFirst });
    return { finder, model };
  };
  const old = build(false);
  const now = build(true);

  const results: FirstResult[] = [];
  let n = 0;
  for (const a of asks) {
    const user: UserContext = { userId: `u_first_${++n}`, city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false };
    const beforeCalls = now.model.calls;
    const was = await old.finder.ask(user, a.text);
    const is = await now.finder.ask({ ...user, userId: `${user.userId}_b` }, a.text);
    const skipped = now.model.calls === beforeCalls;
    const had = new Set(missesOf(a, was.kind, was.meta?.query).map((m) => m.key));
    const worse = missesOf(a, is.kind, is.meta?.query)
      .map((m) => m.key)
      .filter((k) => !had.has(k));
    const differs = was.kind !== is.kind || JSON.stringify(cardIds(was)) !== JSON.stringify(cardIds(is));
    results.push({ ask: a, skipped, worse, differs, kind: is.kind });
  }

  const going = (r: FirstResult) => (r.ask.truth.topic ?? 'going_out') === 'going_out' && !r.ask.truth.clarify;
  const tally = (rs: FirstResult[]) => ({ total: rs.length, skipped: rs.filter((r) => r.skipped).length });
  return {
    unique: results.length,
    skipped: results.filter((r) => r.skipped).length,
    goingOut: tally(results.filter(going)),
    byLang: Object.fromEntries(SHARE_LANGS.map((l) => [l, tally(results.filter((r) => r.ask.lang === l))])) as Record<ShareLang, { total: number; skipped: number }>,
    worse: results.filter((r) => r.worse.length > 0),
    differs: results.filter((r) => r.differs),
    modelCalls: { modelRoute: old.model.calls, rulesFirst: now.model.calls },
    results,
  };
}

export const pctOf = (n: number, d: number) => (d === 0 ? 'n/a' : `${((n / d) * 100).toFixed(1)}%`);
