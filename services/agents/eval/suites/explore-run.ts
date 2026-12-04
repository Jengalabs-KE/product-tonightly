/**
 * Runs the 80 Explore Asks (explore-set.ts) through the rules alone: the words to a parse
 * (`ruleParse`), the parse to the one Explore request (`toExploreRequest`). No model is called.
 *
 * `throughFinder` sends the same Ask through the finder with a model that only counts its calls, to
 * prove the request reaches `find_things` without one.
 */
import { AuditLog } from '../../src/audit/log.js';
import type { FinderAnswer } from '../../src/finder/answer.js';
import type { ExploreRequest } from '../../src/finder/explore.js';
import { toExploreRequest } from '../../src/finder/query.js';
import { Finder } from '../../src/finder/router.js';
import { ruleParse } from '../../src/finder/rules.js';
import { ModelError, type ModelProvider, type ModelRequest, type ModelResponse } from '../../src/model/provider.js';
import { createMockTools } from '../../src/tools/mocks/index.js';
import { NO_LIMITS } from '../../src/types.js';
import { ManualClock, NAIROBI } from '../../src/util/clock.js';
import { CounterIds } from '../../src/util/ids.js';
import { EXPLORE_ASKS, EXPLORE_ASKS_NOW, type ExploreAskCase } from './explore-set.js';

/** The pass mark: at least this many of the 80 right. */
export const EXPLORE_PASS_MARK = 72;

export interface ExploreAskResult {
  id: string;
  lang: ExploreAskCase['lang'];
  text: string;
  ok: boolean;
  /** What was wrong, field by field. Empty when right. */
  why: string[];
  request: ExploreRequest;
}

/** A model that answers nothing and keeps every call it gets. */
export class SpyModel implements ModelProvider {
  readonly name = 'spy';
  readonly calls: ModelRequest[] = [];
  async complete(req: ModelRequest): Promise<ModelResponse> {
    this.calls.push(req);
    throw new ModelError('the Explore Asks must be read by rules alone', 'config');
  }
}

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
const sorted = (o: object) => JSON.stringify(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

/** The request the rules make for an Ask, at the case's clock. */
export function requestFor(c: ExploreAskCase): ExploreRequest {
  return toExploreRequest(ruleParse(c.text), new Date(c.now ?? EXPLORE_ASKS_NOW), NAIROBI, { city: 'Nairobi', planId: c.planId });
}

/** One Ask against what it must become. Window, date, day parts, kinds and filters must all match. */
export function scoreExploreAsk(c: ExploreAskCase): ExploreAskResult {
  const r = requestFor(c);
  const e = c.expect;
  const why: string[] = [];
  if (r.window !== e.window) why.push(`window ${r.window} for ${e.window}`);
  if ((r.date ?? '') !== (e.date ?? '')) why.push(`date ${r.date ?? 'none'} for ${e.date ?? 'none'}`);
  if (!sameSet(r.dayParts ?? [], e.dayParts ?? [])) why.push(`day parts [${(r.dayParts ?? []).join(', ')}] for [${(e.dayParts ?? []).join(', ')}]`);
  if (!sameSet(r.kinds, e.kinds)) why.push(`kinds [${r.kinds.join(', ')}] for [${e.kinds.join(', ')}]`);
  if (sorted(r.filters) !== sorted(e.filters ?? {})) why.push(`filters ${sorted(r.filters)} for ${sorted(e.filters ?? {})}`);
  const where = typeof r.where === 'object' && 'areas' in r.where ? r.where.areas : r.where;
  const wantWhere = e.where ?? 'city';
  if (Array.isArray(wantWhere) ? !Array.isArray(where) || !sameSet(where, wantWhere) : where !== wantWhere) why.push(`where ${JSON.stringify(where)} for ${JSON.stringify(wantWhere)}`);
  for (const cat of e.categories ?? []) if (!r.categories.includes(cat)) why.push(`category ${cat} missing`);
  const wantFor = c.planId ? JSON.stringify({ plan: c.planId }) : '"me"';
  if (JSON.stringify(r.for) !== wantFor) why.push(`for ${JSON.stringify(r.for)}`);
  if (r.source !== 'tilly' || (r.limit ?? 99) > 8) why.push(`source ${r.source}, limit ${r.limit}`);
  return { id: c.id, lang: c.lang, text: c.text, ok: why.length === 0, why, request: r };
}

export interface ExploreRunSummary {
  results: ExploreAskResult[];
  right: number;
  total: number;
  /** Right and total for each language. */
  byLang: Record<string, [number, number]>;
}

export function runExploreAsks(cases: ExploreAskCase[] = EXPLORE_ASKS): ExploreRunSummary {
  const results = cases.map(scoreExploreAsk);
  const byLang: Record<string, [number, number]> = {};
  for (const r of results) {
    const l = (byLang[r.lang] ??= [0, 0]);
    l[1]++;
    if (r.ok) l[0]++;
  }
  return { results, right: results.filter((r) => r.ok).length, total: results.length, byLang };
}

/** The same Ask through the finder, read by rules, with a model that only counts calls. */
export async function throughFinder(c: ExploreAskCase): Promise<{ answer: FinderAnswer; modelCalls: number; sent: ExploreRequest[] }> {
  const clock = new ManualClock(c.now ?? EXPLORE_ASKS_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const model = new SpyModel();
  const finder = new Finder({ model, tools, clock, ids, audit: new AuditLog(clock), liveWeb: false });
  const answer = await finder.ask(
    { userId: `u_${c.id}`, city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false },
    c.text,
    { rulesOnly: true, planId: c.planId },
  );
  return { answer, modelCalls: model.calls.length, sent: tools.things.calls };
}
