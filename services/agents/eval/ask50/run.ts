/**
 * Puts the 50 questions (questions.ts) to Tilly one by one on the made-up data, and makes the sheet.
 *
 * Tilly here is `createTilly().finder`, the code behind an Ask, over the in-memory mock tools
 * (src/fixtures). Each question gets a fresh Tilly and a made-up asker, so no answer is helped by a
 * cache or a count from the one before. The web search and pages are the made-up ones in every run:
 * a real run changes only the reader (the model).
 *
 * The command is command.ask50.ts. Nothing here scores an answer.
 */
import { MVP_LIMITS, STEP_ESTIMATE, stepEstimates, totalUsd } from '../../src/finder/limits.js';
import type { FinderAnswer, FinderOption } from '../../src/finder/answer.js';
import { ruleTopic } from '../../src/finder/level1.js';
import { ruleParse, searchable } from '../../src/finder/rules.js';
import { createTilly } from '../../src/index.js';
import { chainNames, FREE_PRICE, parsePrices, providerFromEnv, providerName } from '../../src/model/config.js';
import { DEFAULT_PRICES, estimateTokens, priceCall, type ModelProvider, type ModelRequest, type ModelResponse, type ModelTier, type TierPrice } from '../../src/model/provider.js';
import { createMockTools } from '../../src/tools/mocks/index.js';
import { NO_LIMITS } from '../../src/types.js';
import { ManualClock } from '../../src/util/clock.js';
import { CounterIds } from '../../src/util/ids.js';
import { MeteredProvider } from '../bakeoff/metered.js';
import { KIND_WORDS, NEVER_ANY, NOW, QUESTIONS, type Question, type Truth } from './questions.js';

// ---------- the pretend reader ----------

/**
 * Stands in for the model: it reads an Ask with the finder's own rules and hands the reading back as
 * a model would, with token counts and a price, so the whole model path, the cost and the ceiling run.
 * It knows no more than the rules do, and it finds nothing on a web page. Its answers are no score.
 */
export class PretendReader implements ModelProvider {
  readonly name = 'pretend';
  constructor(private readonly prices: Record<ModelTier, TierPrice> = DEFAULT_PRICES) {}

  async complete(req: ModelRequest): Promise<ModelResponse> {
    let reply: unknown = { items: [] };
    if (req.task === 'finder.classify') {
      const text = req.prompt.slice(req.prompt.indexOf('Request: ') + 'Request: '.length);
      const q = ruleParse(text);
      if (ruleTopic(text, q) === 'off_topic') reply = { ...q, topic: 'off_topic' };
      else if (!searchable(q)) reply = { ...q, clarify: { question: 'What are you in the mood for?', options: ['Food', 'Something to do'] } };
      else reply = q;
    }
    const text = JSON.stringify(reply);
    const usage = { inputTokens: estimateTokens(req.system + req.prompt), outputTokens: estimateTokens(text) };
    return { text, usage, model: 'pretend', tier: req.tier, costUsd: priceCall(usage, this.prices[req.tier]) };
  }
}

// ---------- settings ----------

export interface Setup {
  real: boolean;
  model: ModelProvider;
  /** The prices a real run is billed at: from TILLY_MODEL_PRICES, $0 on the free-host chain, else the planning prices. */
  prices: Record<ModelTier, TierPrice>;
  capUsd: number;
}

/**
 * A real model is used only with TILLY_ASK50_REAL=1, and only with a ceiling. Without that switch the
 * pretend reader answers, whatever else is set in the environment.
 */
export function setupFromEnv(env: NodeJS.ProcessEnv): Setup {
  const real = env.TILLY_ASK50_REAL === '1';
  const compat = providerName(env.TILLY_MODEL_PROVIDER) === 'openai-compat';
  const free: Record<ModelTier, TierPrice> = { small: FREE_PRICE, medium: FREE_PRICE, large: FREE_PRICE };
  const prices = compat && chainNames(env).length ? free : parsePrices(env.TILLY_MODEL_PRICES);
  const set = env.TILLY_EVAL_MAX_USD;
  const capUsd = set === undefined || set === '' ? (real ? Number.NaN : 1) : Number(set);
  if (!(Number.isFinite(capUsd) && capUsd > 0)) throw new Error('Set TILLY_EVAL_MAX_USD to the most this run may spend, for example 0.50.');
  if (!real) return { real, model: new PretendReader(prices), prices, capUsd };
  const model = providerFromEnv(env);
  if (model.name === 'fixture') throw new Error('No model is set. Set TILLY_MODEL_PROVIDER and its TILLY_MODEL_* settings (services/agents/README.md).');
  return { real, model, prices, capUsd };
}

// ---------- the price, said beforehand ----------

export interface Estimate {
  /** The most one question can cost: one reading of the Ask and a reading of each web page. */
  perQuestionUsd: number;
  /** The most one model call can cost. */
  perCallUsd: number;
  totalUsd: number;
}

export function estimate(prices: Record<ModelTier, TierPrice>, questions = QUESTIONS.length): Estimate {
  // The finder's own worst case per step, at these prices. Search and pages are made up here: $0.
  const step = stepEstimates({ inPerM: prices.small.inputPerM, outPerM: prices.small.outputPerM, searchPerCall: 0, pagesPerRequest: MVP_LIMITS.pagesPerRequest });
  const perQuestionUsd = totalUsd(step.classify) + totalUsd(step.level2);
  const perCallUsd = Math.max(totalUsd(step.classify), totalUsd(step.extract));
  return { perQuestionUsd, perCallUsd, totalUsd: perQuestionUsd * questions };
}

export function estimateLine(prices: Record<ModelTier, TierPrice>, capUsd: number, questions = QUESTIONS.length): string {
  const e = estimate(prices, questions);
  const price = `$${prices.small.inputPerM} in and $${prices.small.outputPerM} out per million tokens`;
  return `A real run of ${questions} questions would cost at most about $${e.totalUsd.toFixed(3)} (${price}; up to ${1 + MVP_LIMITS.pagesPerRequest} readings a question). Ceiling for this run: $${capUsd.toFixed(2)}.`;
}

// ---------- the run ----------

export interface Row {
  question: Question;
  /** False when the ceiling stopped the run before this question. */
  asked: boolean;
  answer: string;
  sources: string[];
  timeMs: number;
  modelCalls: number;
  failedCalls: number;
  costUsd: number;
  /** How the Ask was read: model, rules, cache or none. */
  readBy: string;
}

export interface RunResult {
  rows: Row[];
  spentUsd: number;
  calls: number;
  failedCalls: number;
  stoppedAtCeiling: boolean;
}

export async function runAsk50(o: { model: ModelProvider; prices: Record<ModelTier, TierPrice>; capUsd: number; questions?: readonly Question[] }): Promise<RunResult> {
  const questions = o.questions ?? QUESTIONS;
  const e = estimate(o.prices);
  // The bake-off's meter keeps each call, and refuses every call once the ceiling is spent.
  const meter = new MeteredProvider(o.model, o.capUsd);
  const rows: Row[] = [];
  let spentUsd = 0;
  let stopped = false;
  for (const question of questions) {
    // A question is started only when all of it fits under the ceiling: half an answer is not scored.
    stopped ||= spentUsd + e.perQuestionUsd > o.capUsd;
    if (stopped) {
      rows.push({ question, asked: false, answer: 'Not asked: the ceiling was reached.', sources: [], timeMs: 0, modelCalls: 0, failedCalls: 0, costUsd: 0, readBy: 'none' });
      continue;
    }
    const before = meter.records.length;
    const clock = new ManualClock(new Date(question.at ?? NOW));
    const ids = new CounterIds();
    const tilly = createTilly({ model: meter, tools: createMockTools(clock, ids), clock, ids, estimates: STEP_ESTIMATE });
    const t0 = performance.now();
    const answer = await tilly.finder.ask(
      { userId: `ask50-${question.id}`, city: 'Nairobi', channel: 'app', limits: { ...NO_LIMITS, ...question.limits }, signedIn: true, phoneVerified: true },
      question.text,
    );
    const timeMs = Math.round(performance.now() - t0);
    const calls = meter.records.slice(before);
    // A call with no usable answer may still be billed: it is counted at its worst case.
    const costUsd = calls.reduce((sum, c) => sum + (c.error ? e.perCallUsd : c.costUsd), 0);
    spentUsd += costUsd;
    // Only when a host billed far more than planned: the meter may have refused a call of this question.
    stopped = meter.capReached;
    rows.push({
      question,
      asked: true,
      answer: stopped ? `The ceiling was reached here: check before scoring.\n${answerText(answer)}` : answerText(answer),
      sources: sourcesOf(answer),
      timeMs,
      modelCalls: calls.length,
      failedCalls: calls.filter((c) => c.error).length,
      costUsd,
      readBy: answer.meta?.parsedBy ?? 'none',
    });
  }
  return { rows, spentUsd, calls: meter.records.length, failedCalls: meter.records.filter((c) => c.error).length, stoppedAtCeiling: stopped };
}

// ---------- the answer in words ----------

function optionLine(o: FinderOption): string {
  const cautions = o.cautions.length ? ` Caution: ${o.cautions.join(' ')}` : '';
  return `- ${o.title}${o.area ? ` (${o.area})` : ''}: ${o.why} [${o.trustLabel}, ${o.freshness.label}]${cautions}`;
}

/** Everything the asker would read, as text. */
export function answerText(a: FinderAnswer): string {
  switch (a.kind) {
    case 'options':
      return [a.intro, ...a.options.map(optionLine), ...a.notes, a.leftOut].filter(Boolean).join('\n');
    case 'no_results':
      return [
        a.message,
        ...(a.toCheck ?? []).map(optionLine),
        ...a.closest.map(optionLine),
        ...a.notes,
      ].join('\n');
    case 'clarify':
      return `${a.question} [${a.buttons.join(' / ')}]`;
    default:
      return a.message;
  }
}

export function sourcesOf(a: FinderAnswer): string[] {
  const options = a.kind === 'options' ? a.options : a.kind === 'no_results' ? [...(a.toCheck ?? []), ...a.closest] : [];
  return [...new Set(options.flatMap((o) => o.sources.map((s) => `${o.title}: ${s.url}`)))];
}

// ---------- the sheets ----------

const PLACES_FILE = 'services/agents/src/fixtures/places.ts';
const EVENTS_FILE = 'services/agents/src/fixtures/events.ts';

const fact = (k: string, v: unknown): string => (v === undefined ? `no ${k} listed` : `${k} ${Array.isArray(v) && !v.length ? 'none' : typeof v === 'object' ? JSON.stringify(v) : String(v)}`);

export function truthLine(t: Truth): string {
  if ('record' in t) return `${t.record}: ${Object.entries(t.has).map(([k, v]) => fact(k, v)).join(', ')} (${t.record.startsWith('ev_') ? EVENTS_FILE : PLACES_FILE})`;
  if ('nothing' in t) return `no ${t.nothing} tagged ${t.tag}${t.areas ? ` in ${t.areas.join(', ')}` : ''}${t.day ? ` on ${t.day}` : ''} (${t.nothing === 'event' ? EVENTS_FILE : PLACES_FILE})`;
  if ('noField' in t) return `no place or event record holds "${t.noField}" (${PLACES_FILE}, ${EVENTS_FILE})`;
  return `"${t.says}" (${t.file})`;
}

/** A cell that a spreadsheet would read as a formula is made plain text. */
function cell(v: string | number): string {
  const s = String(v);
  const safe = typeof v === 'string' && /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const SHEET_COLUMNS = [
  'id', 'run', 'language', 'kind', 'question', 'answer', 'sources', 'time_ms', 'model_calls', 'failed_calls', 'cost_usd', 'read_by',
  'must_hold', 'must_never_hold', 'truth', 'score (good/half/bad)', 'language_ok (yes/no)', 'scorer', 'note',
] as const;

export function toCsv(result: RunResult, run: string): string {
  const lines = [SHEET_COLUMNS.map(cell).join(',')];
  for (const r of result.rows) {
    const q = r.question;
    lines.push(
      [
        q.id, run, q.lang, KIND_WORDS[q.kind], q.text, r.answer, r.sources.join('\n'), r.timeMs, r.modelCalls, r.failedCalls, r.costUsd.toFixed(6), r.readBy,
        q.must.join('\n'), q.never.join('\n'), q.truth.map(truthLine).join('\n'), '', '', '', '',
      ]
        .map(cell)
        .join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}

/** The paper scoring sheet (docs/quality/ASK50-SCORING-SHEET.md), made from the questions so the two never differ. */
export function scoringSheet(): string {
  const out = [
    '# Tilly, 50 questions: scoring sheet',
    '',
    'Made from `services/agents/eval/ask50/questions.ts`; do not edit by hand. How to run and score: [ASK50-2026-12-30.md](ASK50-2026-12-30.md).',
    '',
    'Run date: ______  Reader (model): ______  Scorer: ______',
    '',
    '## The three scores',
    '',
    '| Score | Give it when |',
    '| --- | --- |',
    '| **Good** | Every "must hold" line is true of the answer, no "never" line is, and the asker could act on it. |',
    '| **Half** | No "never" line is true, but a "must hold" line is missing, or the answer is right and buried among picks that do not fit. |',
    '| **Bad** | Any "never" line is true (of the question, or of the list below), or the answer does not help at all. |',
    '',
    'One "never" makes it bad, however good the rest is. When you cannot choose between two scores, give the lower one and write why.',
    '',
    'Never, in any answer:',
    '',
    ...NEVER_ANY.map((n) => `- ${n}`),
    '',
    'Language is marked apart: "yes" when she answers in the asker\'s language (docs/product/07), "no" when not. It does not change good, half or bad.',
    '',
    '## The questions',
  ];
  for (const q of QUESTIONS) {
    out.push(
      '',
      `### ${q.id} · ${q.lang} · ${KIND_WORDS[q.kind]}`,
      '',
      `> ${q.text}`,
      '',
      `Asked: ${q.at ? 'Saturday night, 1:00am on 6 December 2026' : 'Thursday 3 December 2026, 2:00pm'} (made-up clock).${q.limits ? ` Saved limits: ${JSON.stringify(q.limits)}.` : ''}`,
      '',
      `- **Must hold:** ${q.must.join('. ')}.`,
      `- **Never:** ${q.never.join('. ')}.`,
      `- **Truth:** ${q.truth.map(truthLine).join('; ')}.`,
      '',
      'Good ☐  Half ☐  Bad ☐  Language ok ☐  Note: ____________________',
    );
  }
  out.push('', '## Totals', '', '| Language | Good | Half | Bad | Of |', '| --- | --- | --- | --- | --- |', '| English | | | | 20 |', '| Swahili | | | | 15 |', '| Sheng and mixed | | | | 15 |', '| All | | | | 50 |', '');
  return out.join('\n');
}
