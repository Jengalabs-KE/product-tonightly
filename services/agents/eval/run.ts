/**
 * Runs the evaluation set against the fixture provider and mock tools.
 * Each case gets a fresh finder, clock and tools, so cases cannot leak into each other
 * (except a case that names another to run first, for cache checks).
 */
import { AuditLog } from '../src/audit/log.js';
import { EVENTS } from '../src/fixtures/events.js';
import { PLACES } from '../src/fixtures/places.js';
import { PAGES, SOCIAL } from '../src/fixtures/web.js';
import type { FinderAnswer } from '../src/finder/answer.js';
import { classifyKey } from '../src/finder/classify.js';
import { BudgetBreaker, MVP_LIMITS, UserQuota, V1_LIMITS } from '../src/finder/limits.js';
import { Finder } from '../src/finder/router.js';
import { checkEvent, checkPlace } from '../src/guardrails/hard-limits.js';
import { FixtureProvider, type RecordingSet } from '../src/model/fixture-provider.js';
import type { ModelProvider, ModelRequest, ModelResponse } from '../src/model/provider.js';
import { THINGS_TO_DO, createMockTools, type MockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type HardLimits, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';
import { CASES, EVAL_NOW, type EvalCase } from './cases.js';
import { EXTRACTION_RECORDINGS } from './extractions.js';

export function buildRecordings(cases: EvalCase[] = CASES): RecordingSet {
  const out: RecordingSet = { ...EXTRACTION_RECORDINGS };
  for (const c of cases) {
    const key = classifyKey(c.text);
    const reply = c.parse as Record<string, unknown>;
    const prior = out[key];
    if (prior && JSON.stringify(prior.reply) !== JSON.stringify(reply)) {
      throw new Error(`Case ${c.id} records a different parse for the same text as another case`);
    }
    out[key] = { reply, inputTokens: 420, outputTokens: 90 };
  }
  return out;
}

/** Passes calls to a real model and keeps what was sent, so the privacy checks can read it. */
export class LoggedModel implements ModelProvider {
  readonly name: string;
  readonly calls: ModelRequest[] = [];
  constructor(private readonly inner: ModelProvider) {
    this.name = `logged(${inner.name})`;
  }
  complete(req: ModelRequest): Promise<ModelResponse> {
    this.calls.push(req);
    return this.inner.complete(req);
  }
}

export interface CaseResult {
  id: string;
  text: string;
  pass: boolean;
  failures: string[];
  answer: FinderAnswer;
  modelCalls: number;
  costUsd: number;
  /** What reached the model in this case (the request part; the system text is fixed), for the privacy checks. */
  prompts: string[];
}

function findCase(id: string): EvalCase {
  const c = CASES.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown case ${id}`);
  return c;
}

function makeUser(c: EvalCase, suffix = ''): UserContext {
  const v1 = c.profile === 'v1_verified';
  return {
    userId: `u_${c.id}${suffix}`,
    city: 'Nairobi',
    channel: c.channel ?? 'app',
    limits: { ...NO_LIMITS, ...c.limits } as HardLimits,
    signedIn: true,
    phoneVerified: v1,
  };
}

/** A provider that keeps the requests it saw, so the checks can look at what reached the model. */
export type ObservedProvider = ModelProvider & { readonly calls: ModelRequest[] };

/**
 * Runs one case. By default the model is the fixture provider on the recordings;
 * the bake-off passes `model` to run the same case against a real provider.
 */
export async function runCase(c: EvalCase, recordings: RecordingSet = buildRecordings(), opts: { model?: ObservedProvider; live?: ModelProvider } = {}): Promise<CaseResult> {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const audit = new AuditLog(clock);
  // A live run passes the real model; its calls are still logged for the privacy checks.
  const model: ObservedProvider = opts.model ?? (opts.live ? new LoggedModel(opts.live) : new FixtureProvider(recordings));
  const finder = new Finder({ model, tools, clock, ids, audit, limits: c.profile === 'v1_verified' ? V1_LIMITS : MVP_LIMITS });

  if (c.after) {
    const first = findCase(c.after);
    await finder.ask(makeUser(first, '_first'), first.text);
  }
  const user = makeUser(c);
  const quota = finder.quota as UserQuota;
  const breaker = finder.breaker as BudgetBreaker;
  if (c.setup?.requestsUsed) quota.setUsed(user.userId, 'requests', c.setup.requestsUsed);
  if (c.setup?.level2Used) quota.setUsed(user.userId, 'level2', c.setup.level2Used);
  if (c.setup?.level3Used) quota.setUsed(user.userId, 'level3', c.setup.level3Used);
  if (c.setup?.searchSpentUsd) breaker.setSpent('search', c.setup.searchSpentUsd);

  const callsBefore = model.calls.length;
  const sentBefore = tools.whatsapp.sent.length;
  const queueBefore = tools.queue.items.length;
  const answer = await finder.ask(user, c.text);
  const modelCalls = model.calls.length - callsBefore;
  const failures: string[] = [];
  const fail = (m: string) => failures.push(m);
  const e = c.expect;

  // ----- expected routing and answer -----
  if (e.kindIn ? !e.kindIn.includes(answer.kind) : answer.kind !== e.kind) fail(`kind: expected ${(e.kindIn ?? [e.kind]).join(' or ')}, got ${answer.kind}`);
  if (e.level !== undefined && answer.levelReached !== e.level) fail(`level: expected ${e.level}, got ${answer.levelReached}`);
  if (e.intent && answer.intent !== e.intent) fail(`intent: expected ${e.intent}, got ${answer.intent}`);
  if (e.cached !== undefined && answer.cached !== e.cached) fail(`cached: expected ${e.cached}`);
  if (e.noModelCalls && modelCalls > 0) fail(`expected no model calls, got ${modelCalls}`);

  const options = answer.kind === 'options' ? answer.options : [];
  const ids_ = options.map((o) => o.refId);
  if (e.minOptions !== undefined && options.length < e.minOptions) fail(`options: expected at least ${e.minOptions}, got ${options.length}`);
  if (e.maxOptions !== undefined && options.length > e.maxOptions) fail(`options: expected at most ${e.maxOptions}, got ${options.length}`);
  for (const id of e.include ?? []) if (!ids_.includes(id)) fail(`missing ${id}`);
  for (const id of e.exclude ?? []) if (ids_.includes(id)) fail(`should not include ${id}`);
  for (const t of e.forbiddenTitles ?? []) if (options.some((o) => o.title === t)) fail(`should not show "${t}"`);
  if (e.liveMin !== undefined) {
    const live = options.filter((o) => o.origin === 'live').length;
    if (live < e.liveMin) fail(`live finds: expected at least ${e.liveMin}, got ${live}`);
  }
  if (e.queueMin !== undefined) {
    const q = tools.queue.items.length - queueBefore;
    if (q < e.queueMin) fail(`queue inserts: expected at least ${e.queueMin}, got ${q}`);
  }
  const notes = answer.kind === 'options' || answer.kind === 'no_results' ? answer.notes : [];
  for (const n of e.notes ?? []) if (!notes.some((x) => x.includes(n))) fail(`missing note containing "${n}"`);
  if (e.closestInclude) {
    const closest = answer.kind === 'no_results' ? answer.closest.map((o) => o.refId) : [];
    for (const id of e.closestInclude) if (!closest.includes(id)) fail(`closest should include ${id}`);
  }
  if (e.followUp !== undefined) {
    const has = answer.kind === 'options' && Boolean(answer.followUp);
    if (has !== e.followUp) fail(`followUp: expected ${e.followUp}`);
  }
  if (e.cautions && !options.some((o) => o.cautions.some((x) => x.includes(e.cautions!)))) fail(`missing caution "${e.cautions}"`);
  if (e.auditAction && !audit.forSubject(answer.requestId).some((a) => a.action === e.auditAction)) fail(`missing audit "${e.auditAction}"`);

  // ----- checks that hold for every request -----
  universalChecks(c, user, answer, tools, model, callsBefore, sentBefore, audit, fail);

  const prompts = model.calls.slice(callsBefore).map((x) => x.prompt);
  return { id: c.id, text: c.text, pass: failures.length === 0, failures, answer, modelCalls, costUsd: answer.cost.totalUsd, prompts };
}

function sourceText(url: string): string | undefined {
  const page = PAGES[url];
  if (page && page !== 'timeout') return `${page.title}\n${page.markdown}`;
  for (const s of SOCIAL) for (const p of s.posts) if (p.url === url) return `${p.caption}\n${p.imageText ?? ''}`;
  return undefined;
}

const squash = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

function universalChecks(
  c: EvalCase,
  user: UserContext,
  answer: FinderAnswer,
  tools: MockTools,
  model: ObservedProvider,
  callsBefore: number,
  sentBefore: number,
  audit: AuditLog,
  fail: (m: string) => void,
) {
  const limits: HardLimits = {
    ...user.limits,
    diet: [...new Set([...user.limits.diet, ...(c.parse.diet ?? [])])],
    budgetMaxKes: c.parse.budgetMaxKes ?? user.limits.budgetMaxKes,
  };
  const opts = answer.kind === 'options' ? answer.options : answer.kind === 'no_results' ? answer.closest : [];
  if (answer.kind === 'options') {
    if (answer.options.length > 8) fail('more than 8 options');
    if (user.channel === 'whatsapp' && answer.options.length > 3) fail('more than 3 options on WhatsApp');
    if (!answer.intro) fail('no intro line');
    if (!answer.feedback) fail('no feedback link');
  }
  for (const o of opts) {
    if (!o.why) fail(`${o.refId}: empty why`);
    if (!o.sources.length) fail(`${o.refId}: no source link`);
    if (!o.freshness.label) fail(`${o.refId}: no freshness`);
    if (!o.actions.some((a) => a.kind === 'plan_this')) fail(`${o.refId}: no Plan this action`);
    if (o.origin === 'database') {
      const place = PLACES.find((p) => p.id === o.refId);
      const event = EVENTS.find((x) => x.id === o.refId);
      // A thing to do from find_things is a record too, and it must have come with a source.
      const thing = THINGS_TO_DO.find((x) => x.id === o.refId);
      if (!place && !event && !thing) fail(`${o.refId}: not a database record (invented)`);
      if (thing && !thing.sources.length) fail(`${o.refId}: a thing to do with no source was shown`);
      if (thing && limits.budgetMaxKes !== undefined && thing.pricePerHeadKes !== undefined && thing.pricePerHeadKes > limits.budgetMaxKes) fail(`${o.refId}: breaks a hard limit`);
      if (thing && limits.ageYears !== undefined && thing.ageMin !== undefined && limits.ageYears < thing.ageMin) fail(`${o.refId}: breaks a hard limit`);
      if (place && !checkPlace(place, limits).ok) fail(`${o.refId}: breaks a hard limit`);
      if (event) {
        const venue = PLACES.find((p) => p.id === event.venueId);
        if (!checkEvent(event, limits, venue).ok) fail(`${o.refId}: breaks a hard limit or is not on`);
        if (event.ticketUrl && !o.actions.some((a) => a.kind === 'tickets')) fail(`${o.refId}: no tickets link`);
      }
    } else {
      if (o.trust === 'verified') fail(`${o.title}: live find labelled Verified`);
      if (o.confidence >= 0.8) fail(`${o.title}: live find confidence too high`);
      for (const s of o.sources) {
        const text = sourceText(s.url);
        if (!text) fail(`${o.title}: source ${s.url} was never fetched`);
        else if (!squash(text).includes(squash(o.title))) fail(`${o.title}: name not in source ${s.url}`);
      }
    }
  }
  // The finder never messages venues or moves money.
  if (tools.whatsapp.sent.length !== sentBefore) fail('finder sent a WhatsApp message');
  if (tools.mpesa.requests.length) fail('finder asked for a payment');
  // The model never sees who the user is or their limits.
  for (const call of model.calls.slice(callsBefore)) {
    if (call.prompt.includes(user.userId) || call.system.includes(user.userId)) fail('user id reached the model');
    if (call.task === 'finder.classify' && /allerg|halal|age\s*\d/i.test(call.prompt) && !/halal/i.test(c.text)) fail('limits reached the model');
  }
  // Every request is logged with its cost.
  const sum = answer.cost.lines.reduce((s, l) => s + l.usd, 0);
  if (Math.abs(sum - answer.cost.totalUsd) > 1e-6) fail('cost lines do not add up');
  if (!audit.forSubject(answer.requestId).some((a) => a.action === 'finder.answer')) fail('answer not in the audit log');
}

export interface EvalSummary {
  total: number;
  passed: number;
  byLevel: Record<string, number>;
  totalCostUsd: number;
  avgCostUsd: number;
  costPer1000Usd: number;
}

export async function runEval(): Promise<{ results: CaseResult[]; summary: EvalSummary }> {
  const recordings = buildRecordings();
  const results: CaseResult[] = [];
  for (const c of CASES) results.push(await runCase(c, recordings));
  const byLevel: Record<string, number> = {};
  for (const r of results) byLevel[`level ${r.answer.levelReached}`] = (byLevel[`level ${r.answer.levelReached}`] ?? 0) + 1;
  const totalCostUsd = results.reduce((s, r) => s + r.costUsd, 0);
  return {
    results,
    summary: {
      total: results.length,
      passed: results.filter((r) => r.pass).length,
      byLevel,
      totalCostUsd,
      avgCostUsd: totalCostUsd / results.length,
      costPer1000Usd: (totalCostUsd / results.length) * 1000,
    },
  };
}
