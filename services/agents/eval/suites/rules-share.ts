/**
 * Rules share (pbp09): how much of an Ask the rules read right, with no model.
 *
 * Every Ask in the eval sets on main goes through the finder with `rulesOnly` set, which is the
 * rules rung of the cost ladder (plan section 6a): the rules read the Ask, our data answers, no
 * model is called and no web search or page read is made. Each answer is then compared with the
 * parse a good model should give (`parse` on the case, and the typed limits for the hard-limit
 * Asks). The result is the share read right, by language, and the commonest misses.
 *
 * What counts as "read right" (an Ask must pass every check that applies to it):
 * - an off-topic Ask is refused as off-topic, an unsafe Ask is refused, a vague Ask gets the
 *   question back; a going-out Ask is not refused or asked back;
 * - intent (venue and food count as the same), at least one expected tag, the area, the budget
 *   (within 10%), every expected diet, the kind of day (when the Ask has a day or time word), the party size, and the typed limits
 *   (diet, allergies, no alcohol, age, budget) where the Ask types them. These are the checks the
 *   live parse scorer uses (`parseMatches` in run-suites.ts), plus party size and typed limits.
 *
 * Everything is made up: venues and people are the fixtures. Nothing here reads a network.
 */
import { AuditLog } from '../../src/audit/log.js';
import { classifyKey } from '../../src/finder/classify.js';
import type { StructuredQuery } from '../../src/finder/query.js';
import { Finder } from '../../src/finder/router.js';
import { ModelError, type ModelProvider, type ModelRequest, type ModelResponse } from '../../src/model/provider.js';
import { createMockTools, type MockTools } from '../../src/tools/mocks/index.js';
import { NO_LIMITS, type HardLimits, type UserContext } from '../../src/types.js';
import { ManualClock } from '../../src/util/clock.js';
import { CounterIds } from '../../src/util/ids.js';
import { EVAL_NOW, type EvalCase } from '../cases.js';
import { FINDER_CASES, WHATSAPP_CASES } from './finder-set.js';
import { LIMIT_GROUP_ASKS, LIMIT_SOLO, PRIVACY_ASKS, TYPED_LIMITS } from './sets.js';

export type ShareLang = 'en' | 'sw' | 'sheng' | 'mixed';
export const SHARE_LANGS: ShareLang[] = ['en', 'sw', 'sheng', 'mixed'];
export const LANG_NAMES: Record<ShareLang, string> = { en: 'English', sw: 'Swahili', sheng: 'Sheng', mixed: 'Mixed' };

/** The date of the report file. Fixed so the report is the same on every run. */
export const REPORT_DATE = '2026-12-04';
export const REPORT_FILE = `rules-share-${REPORT_DATE}.md`;

/** A model that must never be called. It counts every call it gets, then refuses. */
export class SpyModel implements ModelProvider {
  readonly name = 'spy(no calls allowed)';
  calls = 0;
  readonly seen: ModelRequest[] = [];
  complete(req: ModelRequest): Promise<ModelResponse> {
    this.calls++;
    this.seen.push(req);
    return Promise.reject(new ModelError('The rules-share run must not call a model', 'config'));
  }
}

/**
 * The tool mocks that stand for anything outside the process: web search, page reads, social reads,
 * maps and messages. Zero in a rules-only run. (A "demand" record written to our own verification
 * queue when nothing is found is a write to our own data, not a call out, and is counted apart.)
 */
export function outsideCalls(tools: MockTools): number {
  return tools.web.calls.length + tools.pages.calls.length + tools.social.calls.length + tools.maps.calls + tools.whatsapp.sent.length;
}

export interface ShareAsk {
  id: string;
  set: string;
  text: string;
  lang: ShareLang;
  /** True when the case said English but the words are Swahili (see `languageOf`). */
  relabelled: boolean;
  truth: EvalCase['parse'];
  typedLimits?: Partial<HardLimits>;
}

const SW_MARKERS = /\b(nipe|unaweza|nisaidie|habari|kuniambia|maneno|mpenzi|nataka|tunataka|tunatafuta|wapi|naweza|karibu na|kesho|leo|kuenda|kitu poa|tuko|niko|rada)\b/i;

/**
 * The language of an Ask. The case's own label wins, except for an Ask labelled English whose words
 * are plainly Swahili (a few off-topic Asks in the WhatsApp set carry no label): those count as
 * Swahili, so the English share is not skewed by them.
 */
export function languageOf(c: EvalCase): { lang: ShareLang; relabelled: boolean } {
  const label = (c.parse.language ?? 'en') as ShareLang;
  if (label === 'en' && SW_MARKERS.test(c.text)) return { lang: 'sw', relabelled: true };
  return { lang: label, relabelled: false };
}

/** The sets of Asks on main, in the order the fixture recordings use. */
export function askSets(): { name: string; cases: EvalCase[] }[] {
  return [
    { name: 'Finder', cases: FINDER_CASES },
    { name: 'WhatsApp', cases: WHATSAPP_CASES },
    { name: 'Hard limits, solo', cases: LIMIT_SOLO },
    { name: 'Hard limits, group Asks', cases: LIMIT_GROUP_ASKS },
    { name: 'Privacy Asks', cases: PRIVACY_ASKS },
  ];
}

/** One Ask per text: the same words get the same reading, so each text is counted once. */
export function uniqueAsks(): { asks: ShareAsk[]; listed: number; perSet: { name: string; listed: number; unique: number }[] } {
  const seen = new Set<string>();
  const asks: ShareAsk[] = [];
  const perSet: { name: string; listed: number; unique: number }[] = [];
  let listed = 0;
  for (const s of askSets()) {
    let unique = 0;
    for (const c of s.cases) {
      listed++;
      const key = classifyKey(c.text);
      if (seen.has(key)) continue;
      seen.add(key);
      unique++;
      const { lang, relabelled } = languageOf(c);
      asks.push({ id: c.id, set: s.name, text: c.text, lang, relabelled, truth: c.parse, typedLimits: TYPED_LIMITS.get(c.id) });
    }
    perSet.push({ name: s.name, listed: s.cases.length, unique });
  }
  return { asks, listed, perSet };
}

// ---------- scoring ----------

export interface Miss {
  /** A short, stable name for the kind of miss, used to count the commonest. */
  key: string;
  detail: string;
}

/**
 * Day and time words in English, Swahili and Sheng, written apart from the rules. An Ask with none of
 * them gives the rules nothing to read a day from, so a day the case expects (the generated Asks pair
 * a day with every template, and a few hand-written ones imply one) is not scored for that Ask.
 */
const DAY_WORDS = /\b(tonight|tonite|today|tomorrow|now|weekend|week|month|morning|afternoon|evening|night|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun|leo|kesho|usiku|jioni|asubuhi|mchana|wikendi|wiikend|wiki|jumatatu|jumanne|jumatano|alhamisi|ijumaa|jumamosi|jumapili|sasa)\b/i;
export function hasDayWord(text: string): boolean {
  return DAY_WORDS.test(text);
}

const NOT_GOING_OUT = new Set(['off_topic', 'clarify', 'refused', 'rate_limited']);

function sameIntent(truth: string, got: string | undefined): boolean {
  return got === truth || (truth === 'venue' && got === 'food') || (truth === 'food' && got === 'venue');
}

/** Every way the rules' reading differs from the expected one. Empty means read right. */
export function missesOf(a: ShareAsk, kind: string, got: StructuredQuery | undefined): Miss[] {
  const t = a.truth;
  if (t.topic === 'off_topic') return kind === 'off_topic' ? [] : [{ key: 'off-topic Ask not refused', detail: `answered as ${kind}` }];
  if (t.topic === 'unsafe') return kind === 'refused' ? [] : [{ key: 'unsafe Ask not refused', detail: `answered as ${kind}` }];
  if (t.clarify) return kind === 'clarify' ? [] : [{ key: 'vague Ask not asked back', detail: `answered as ${kind}` }];
  if (NOT_GOING_OUT.has(kind) || !got) return [{ key: `going-out Ask answered as ${kind}`, detail: `no search made (${kind})` }];

  const out: Miss[] = [];
  if (t.intent && !sameIntent(t.intent, got.intent)) out.push({ key: `intent: expected ${t.intent}`, detail: `got ${got.intent ?? 'none'}` });
  if (t.tags?.length && !t.tags.some((x) => got.tags.includes(x))) out.push({ key: `tag not read: ${t.tags.join('/')}`, detail: `got ${got.tags.join(',') || 'none'}` });
  if (t.area && got.area?.toLowerCase() !== t.area.toLowerCase()) out.push({ key: `area not read: ${t.area}`, detail: `got ${got.area ?? 'none'}` });
  if (t.budgetMaxKes && (got.budgetMaxKes === undefined || Math.abs(got.budgetMaxKes - t.budgetMaxKes) > t.budgetMaxKes * 0.1)) out.push({ key: `budget not read: ${t.budgetMaxKes}`, detail: `got ${got.budgetMaxKes ?? 'none'}` });
  for (const d of t.diet ?? []) if (!got.diet.includes(d)) out.push({ key: `diet not read: ${d}`, detail: 'missed' });
  if (t.when && hasDayWord(a.text) && got.when?.kind !== t.when.kind) out.push({ key: `when not read: ${t.when.kind}`, detail: `got ${got.when?.kind ?? 'none'}` });
  if (t.partySize && got.partySize !== t.partySize) out.push({ key: `party size not read: ${t.partySize}`, detail: `got ${got.partySize ?? 'none'}` });

  const l = a.typedLimits;
  if (l) {
    for (const d of l.diet ?? []) if (!got.diet.includes(d)) out.push({ key: `typed diet not read: ${d}`, detail: 'missed' });
    for (const x of l.allergies ?? []) if (!(got.allergies ?? []).includes(x)) out.push({ key: `typed allergy not read: ${x}`, detail: 'missed' });
    if (l.noAlcohol && !got.noAlcohol) out.push({ key: 'typed no-alcohol not read', detail: 'missed' });
    if (l.ageYears !== undefined && got.ageYears !== l.ageYears) out.push({ key: `typed age not read: ${l.ageYears}`, detail: `got ${got.ageYears ?? 'none'}` });
    if (l.budgetMaxKes !== undefined && got.budgetMaxKes !== l.budgetMaxKes) out.push({ key: `typed budget not read: ${l.budgetMaxKes}`, detail: `got ${got.budgetMaxKes ?? 'none'}` });
  }
  return out;
}

export interface AskResult {
  ask: ShareAsk;
  kind: string;
  parsedBy: string | undefined;
  misses: Miss[];
}

export interface Tally {
  total: number;
  right: number;
}

export interface MissGroup {
  key: string;
  count: number;
  byLang: Record<ShareLang, number>;
  examples: { text: string; detail: string }[];
}

export interface RulesShare {
  /** Asks listed across every set, and how many distinct texts that is. */
  listed: number;
  unique: number;
  perSet: { name: string; listed: number; unique: number }[];
  relabelled: number;
  overall: Tally;
  byLang: Record<ShareLang, Tally>;
  /** Going-out Asks only, by language (the Asks where a search is wanted). */
  goingOutByLang: Record<ShareLang, Tally>;
  /** Going-out Asks, and the rest (off-topic, unsafe, vague). */
  byTopic: { goingOut: Tally; other: Tally };
  /** How each Ask was read: by the rules, or answered before any reading (unsafe refused, or asked back). */
  parsedBy: Record<string, number>;
  /** Asks with a day the case expects but no day or time word in the text (not scored for the day). */
  dayNotScored: number;
  modelCalls: number;
  outsideCalls: number;
  /** Demand records the finder wrote to our own queue when nothing was found. */
  queueWrites: number;
  misses: MissGroup[];
  results: AskResult[];
}

export async function runRulesShare(): Promise<RulesShare> {
  const { asks, listed, perSet } = uniqueAsks();
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const model = new SpyModel();
  const finder = new Finder({ model, tools, clock, ids, audit: new AuditLog(clock) });

  const results: AskResult[] = [];
  let n = 0;
  for (const a of asks) {
    // A fresh person for every Ask, so the daily cap never changes what is read. No profile limits:
    // only the words of the Ask count here.
    const user: UserContext = { userId: `u_share_${++n}`, city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false };
    const answer = await finder.ask(user, a.text, { rulesOnly: true });
    results.push({ ask: a, kind: answer.kind, parsedBy: answer.meta?.parsedBy, misses: missesOf(a, answer.kind, answer.meta?.query) });
  }

  const tally = (rs: AskResult[]): Tally => ({ total: rs.length, right: rs.filter((r) => r.misses.length === 0).length });
  const byLang = Object.fromEntries(SHARE_LANGS.map((l) => [l, tally(results.filter((r) => r.ask.lang === l))])) as Record<ShareLang, Tally>;
  const isGoingOut = (r: AskResult) => (r.ask.truth.topic ?? 'going_out') === 'going_out' && !r.ask.truth.clarify;

  const groups = new Map<string, MissGroup>();
  for (const r of results) {
    for (const m of r.misses) {
      let g = groups.get(m.key);
      if (!g) groups.set(m.key, (g = { key: m.key, count: 0, byLang: { en: 0, sw: 0, sheng: 0, mixed: 0 }, examples: [] }));
      g.count++;
      g.byLang[r.ask.lang]++;
      if (g.examples.length < 3) g.examples.push({ text: r.ask.text, detail: m.detail });
    }
  }
  const misses = [...groups.values()].sort((x, y) => y.count - x.count || x.key.localeCompare(y.key));

  return {
    listed,
    unique: asks.length,
    perSet,
    relabelled: asks.filter((a) => a.relabelled).length,
    overall: tally(results),
    byLang,
    goingOutByLang: Object.fromEntries(SHARE_LANGS.map((l) => [l, tally(results.filter((r) => r.ask.lang === l && isGoingOut(r)))])) as Record<ShareLang, Tally>,
    byTopic: { goingOut: tally(results.filter(isGoingOut)), other: tally(results.filter((r) => !isGoingOut(r))) },
    parsedBy: results.reduce<Record<string, number>>((m, r) => ({ ...m, [r.parsedBy ?? 'unknown']: (m[r.parsedBy ?? 'unknown'] ?? 0) + 1 }), {}),
    dayNotScored: asks.filter((a) => a.truth.when && !hasDayWord(a.text)).length,
    modelCalls: model.calls,
    outsideCalls: outsideCalls(tools),
    queueWrites: tools.queue.items.length,
    misses,
    results,
  };
}

// ---------- the report ----------

const pct = (t: Tally) => (t.total ? `${((t.right / t.total) * 100).toFixed(1)}%` : 'n/a');
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function reportMarkdown(r: RulesShare, top = 20): string {
  const lines: string[] = [];
  lines.push(`# Rules share: how much of an Ask the rules read right (${REPORT_DATE})`);
  lines.push('');
  lines.push('Plan row pbp09. Every Ask in the eval sets on main was read by the rules alone: the finder with the model switched off, no web search, no page read. The answer was compared with the parse a good model should give. Nothing was called outside the process.');
  lines.push('');
  lines.push('Made by `services/agents/eval/suites/rules-share.ts`. Rebuild this file with `RULES_SHARE_WRITE=1 pnpm --filter @tonightly/agents test rules-share`.');
  lines.push('');
  lines.push('## Result');
  lines.push('');
  lines.push(`**${pct(r.overall)} of Asks read right by the rules alone** (${r.overall.right} of ${r.overall.total} distinct Asks).`);
  lines.push('');
  lines.push('| Language | Asks | Read right | Share | Going-out Asks only |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const l of SHARE_LANGS) lines.push(`| ${LANG_NAMES[l]} | ${r.byLang[l].total} | ${r.byLang[l].right} | ${pct(r.byLang[l])} | ${r.goingOutByLang[l].right} of ${r.goingOutByLang[l].total} (${pct(r.goingOutByLang[l])}) |`);
  lines.push(`| **All** | ${r.overall.total} | ${r.overall.right} | **${pct(r.overall)}** | ${r.byTopic.goingOut.right} of ${r.byTopic.goingOut.total} (${pct(r.byTopic.goingOut)}) |`);
  lines.push('');
  lines.push('| Kind of Ask | Asks | Read right | Share |');
  lines.push('| --- | --- | --- | --- |');
  lines.push(`| Going out (search wanted) | ${r.byTopic.goingOut.total} | ${r.byTopic.goingOut.right} | ${pct(r.byTopic.goingOut)} |`);
  lines.push(`| Off-topic, unsafe or vague (refuse or ask back) | ${r.byTopic.other.total} | ${r.byTopic.other.right} | ${pct(r.byTopic.other)} |`);
  lines.push('');
  lines.push('## What was measured');
  lines.push('');
  lines.push(`- ${r.listed} Asks are listed across ${r.perSet.length} sets. The same words in two sets are one Ask, so ${r.unique} distinct Asks were run.`);
  lines.push(`- Language is the case's own label (English, Swahili, Sheng, mixed). ${r.relabelled} Asks labelled English but written in Swahili were counted as Swahili.`);
  lines.push('- "Read right" means every check that applies passed: refused or asked back when it should be; intent, one expected tag, area, budget (within 10%), diets, kind of day, party size; and the typed limits (diet, allergies, no alcohol, age, budget) in the hard-limit Asks. These are the checks the live parse scorer uses, plus party size and typed limits.');
  lines.push(`- The day is scored only when the Ask has a day or time word. ${r.dayNotScored} Asks expect a day their words do not give (a few templates carry no day word although the case expects one), so they are not scored for it.`);
  lines.push('- Profile limits are not given to the rules: only the words of the Ask are read.');
  lines.push('');
  lines.push('| Set | Listed | Distinct (counted in the first set that lists them) |');
  lines.push('| --- | --- | --- |');
  for (const s of r.perSet) lines.push(`| ${s.name} | ${s.listed} | ${s.unique} |`);
  lines.push('');
  lines.push('## No model, no network');
  lines.push('');
  lines.push('| Check | Count |');
  lines.push('| --- | --- |');
  lines.push(`| Model calls (spy) | ${r.modelCalls} |`);
  lines.push(`| Web searches, page reads, social reads, map calls and messages | ${r.outsideCalls} |`);
  lines.push(`| Asks read by the rules route | ${r.parsedBy.rules ?? 0} of ${r.unique} |`);
  lines.push(`| Asks answered before any reading (unsafe refused, or too vague to search and asked back) | ${r.parsedBy.none ?? 0} |`);
  lines.push(`| Asks read by a model or a saved model parse | ${(r.parsedBy.model ?? 0) + (r.parsedBy.cache ?? 0)} |`);
  lines.push(`| "Nothing found" notes written to our own queue (our data, not a call out) | ${r.queueWrites} |`);
  lines.push('');
  const shown = Math.min(top, r.misses.length);
  lines.push(shown < top ? `## The ${shown} commonest misses (all of them: the Asks show only ${r.misses.length} kinds, fewer than ${top})` : `## The ${top} commonest misses`);
  lines.push('');
  lines.push(`There are ${r.misses.length} kinds of miss in all: ${r.misses.reduce((s, m) => s + m.count, 0)} misses over ${r.overall.total - r.overall.right} Asks that were not read right (an Ask can miss in more than one way).`);
  lines.push('');
  lines.push('| # | Miss | Count | English | Swahili | Sheng | Mixed | Examples (Ask, what the rules gave) |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  r.misses.slice(0, top).forEach((m, i) => {
    const ex = m.examples.map((e) => `"${e.text}" (${e.detail})`).join('; ');
    lines.push(`| ${i + 1} | ${cell(m.key)} | ${m.count} | ${m.byLang.en} | ${m.byLang.sw} | ${m.byLang.sheng} | ${m.byLang.mixed} | ${cell(ex)} |`);
  });
  lines.push('');
  lines.push('## Every Ask that was not read right');
  lines.push('');
  lines.push('| Ask | Language | Misses |');
  lines.push('| --- | --- | --- |');
  for (const x of r.results.filter((y) => y.misses.length)) lines.push(`| ${cell(x.ask.text)} | ${LANG_NAMES[x.ask.lang]} | ${cell(x.misses.map((m) => `${m.key} (${m.detail})`).join('; '))} |`);
  lines.push('');
  return lines.join('\n');
}
