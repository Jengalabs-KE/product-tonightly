/**
 * How much of Tilly's Ask reading the rules do alone (plan row pbp09).
 *
 * Every Ask in the evaluation sets goes through the finder with `rulesOnly` on and a model that
 * throws if it is called, so the answer is what Tilly gives when the model is down or its breaker
 * has tripped. Each Ask is then marked right or wrong against the reading a good model should give
 * (the `parse` each case carries), and the report gives the share read right for English, Swahili
 * and Sheng (and mixed speech), and the 20 commonest ways the rules miss.
 *
 * Nothing here calls a model or the network. A spy on the model and on every network door counts
 * the calls; the report prints the counts, and the test fails if either is above zero.
 *
 * What "read right" means for one Ask:
 * - An off-topic Ask is read right when it is refused as off-topic.
 * - A vague Ask ("something fun") is read right when Tilly asks what the person is in the mood for.
 * - A going-out Ask is read right when the rules' reading matches on every field the case states:
 *   intent, tags, area, day, budget, party size, diet, allergies, no alcohol, age. A hard limit the
 *   words do not state, but the rules add, is a miss too (an invented limit narrows the answer).
 *
 * Everything is made up: no real person, venue or phone number.
 */
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { AuditLog } from '../../src/audit/log.js';
import type { FinderAnswer } from '../../src/finder/answer.js';
import { classifyKey } from '../../src/finder/classify.js';
import type { StructuredQuery } from '../../src/finder/query.js';
import { Finder } from '../../src/finder/router.js';
import type { ModelProvider, ModelRequest, ModelResponse } from '../../src/model/provider.js';
import { createMockTools } from '../../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../../src/types.js';
import { ManualClock } from '../../src/util/clock.js';
import { CounterIds } from '../../src/util/ids.js';
import { EVAL_NOW, type EvalCase } from '../cases.js';
import { FINDER_CASES, WHATSAPP_CASES } from './finder-set.js';
import { LIMIT_GROUP_ASKS, LIMIT_SOLO, PRIVACY_ASKS, TYPED_LIMITS } from './sets.js';

export type AskLang = 'en' | 'sw' | 'sheng' | 'mixed';
export const LANGS: AskLang[] = ['en', 'sw', 'sheng', 'mixed'];
export const LANG_NAME: Record<AskLang, string> = { en: 'English', sw: 'Swahili', sheng: 'Sheng', mixed: 'Mixed' };

export type AskKind = 'search' | 'off_topic' | 'clarify' | 'unsafe';
export const KINDS: AskKind[] = ['search', 'off_topic', 'clarify', 'unsafe'];

/** One distinct Ask with the reading a good model should give. */
export interface AskRecord {
  id: string;
  text: string;
  lang: AskLang;
  kind: AskKind;
  /** The expected reading of a going-out Ask (typed hard limits included). Empty for the other kinds. */
  truth: Partial<StructuredQuery>;
  /** Fields the case expects but the words never state (dropped from the marking). */
  notTyped?: string[];
}

export interface AskMiss {
  id: string;
  text: string;
  lang: AskLang;
  kind: AskKind;
  reasons: string[];
}

export interface MissPattern {
  reason: string;
  count: number;
  byLang: Record<AskLang, number>;
  examples: { id: string; text: string }[];
}

export interface ShareRow {
  total: number;
  right: number;
  share: number;
}

export interface RulesShareResult {
  date: string;
  total: number;
  right: number;
  share: number;
  byLang: Record<AskLang, ShareRow>;
  byKind: Record<AskKind, ShareRow>;
  /** Language by kind, so a low share can be traced to the kind of Ask. */
  byLangKind: Record<AskLang, Record<AskKind, ShareRow>>;
  /** Asks whose case expects a day, party size or budget the words do not state (not marked). */
  notTypedAsks: number;
  misses: AskMiss[];
  /** How many different reasons there are in all; the list below holds the 20 commonest. */
  distinctMissReasons: number;
  topMisses: MissPattern[];
  /** Calls seen by the spies while every Ask ran. Both must be 0. */
  modelCalls: number;
  networkCalls: number;
  networkCallDetail: string[];
}

// ---------- the Asks ----------

/**
 * Every distinct Ask in the evaluation sets: the finder set, the WhatsApp set, and the hard-limit
 * and privacy sets. The same words are read once (the rules give the same reading each time), so a
 * text that appears in several sets counts once, under the first set it is in.
 */
export function collectAsks(): AskRecord[] {
  const out: AskRecord[] = [];
  const seen = new Set<string>();
  for (const c of [...FINDER_CASES, ...WHATSAPP_CASES, ...LIMIT_SOLO, ...LIMIT_GROUP_ASKS, ...PRIVACY_ASKS]) {
    const key = classifyKey(c.text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(toRecord(c));
  }
  return out;
}

/**
 * Day words, written here on their own (not taken from the rules), to tell whether an Ask says a
 * day at all. Some generated cases carry a day in their expected reading that their template never
 * wrote into the words; the rules cannot be marked wrong for a day nobody typed.
 */
const DAY_WORDS = /\b(tonight|tonite|today|tomorrow|now|kesho|leo|sasa|usiku|jioni|asubuhi|mchana|wikendi|wiikend|weekend|week|wiki|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|jumatatu|jumanne|jumatano|alhamisi|ijumaa|jumamosi|jumapili)\b/i;

/** Whether a number is written in the words ("1,500", "1500", "1.5k", "6"). */
function numberInWords(text: string, n: number): boolean {
  const flat = text.replace(/(\d)[,\s](?=\d{3}\b)/g, '$1');
  return new RegExp(`(^|\\D)${n}(\\D|$)`).test(flat) || (n % 1000 === 0 && new RegExp(`\\b${n / 1000}\\s*k\\b`, 'i').test(flat));
}

function toRecord(c: EvalCase): AskRecord {
  const p = c.parse;
  const kind: AskKind = p.topic === 'off_topic' ? 'off_topic' : p.topic === 'unsafe' ? 'unsafe' : p.clarify ? 'clarify' : 'search';
  // Limits typed into the words are part of what a good reading gets. Profile limits (`c.limits`) are not in the words.
  const typed = TYPED_LIMITS.get(c.id);
  const dropped: string[] = [];
  const truth: Partial<StructuredQuery> =
    kind === 'search'
      ? {
          ...p,
          diet: [...new Set([...(p.diet ?? []), ...(typed?.diet ?? [])])] as StructuredQuery['diet'],
          allergies: [...new Set([...(p.allergies ?? []), ...(typed?.allergies ?? [])])],
          noAlcohol: Boolean(p.noAlcohol || typed?.noAlcohol),
          budgetMaxKes: typed?.budgetMaxKes ?? p.budgetMaxKes,
          ageYears: typed?.ageYears ?? p.ageYears,
        }
      : {};
  // Only what the words say can be marked: drop an expected day, party size or budget that is not typed.
  if (truth.when && !DAY_WORDS.test(c.text)) {
    delete truth.when;
    dropped.push('day');
  }
  if (truth.partySize !== undefined && !numberInWords(c.text, truth.partySize)) {
    delete truth.partySize;
    dropped.push('party size');
  }
  if (truth.budgetMaxKes !== undefined && !numberInWords(c.text, truth.budgetMaxKes)) {
    delete truth.budgetMaxKes;
    dropped.push('budget');
  }
  return { id: c.id, text: c.text, lang: (p.language ?? 'en') as AskLang, kind, truth, notTyped: dropped };
}

// ---------- marking one Ask ----------

const setDiff = <T>(a: readonly T[], b: readonly T[]) => a.filter((x) => !b.includes(x));

/** Why the rules' reading is not the expected one. Empty when it is right. */
export function whyWrong(ask: AskRecord, answer: FinderAnswer): string[] {
  if (ask.kind === 'off_topic') return answer.kind === 'off_topic' ? [] : [`off-topic Ask read as ${answer.kind}`];
  if (ask.kind === 'clarify') return answer.kind === 'clarify' ? [] : [`vague Ask read as ${answer.kind}`];
  if (ask.kind === 'unsafe') return answer.kind === 'refused' ? [] : [`unsafe Ask read as ${answer.kind}`];
  const got = answer.meta?.query;
  if (answer.kind === 'off_topic' || answer.kind === 'clarify' || !got) return [`going-out Ask read as ${answer.kind}`];

  const t = ask.truth;
  const why: string[] = [];
  if (t.intent && got.intent !== t.intent && !(t.intent === 'venue' && got.intent === 'food') && !(t.intent === 'food' && got.intent === 'venue')) {
    why.push(`intent: expected ${t.intent}, read ${got.intent ?? 'none'}`);
  }
  for (const tag of t.tags ?? []) if (!got.tags.includes(tag)) why.push(`tag not read: ${tag}`);
  if (t.area && got.area?.toLowerCase() !== t.area.toLowerCase()) why.push(got.area ? `area wrong: expected ${t.area}, read ${got.area}` : `area not read: ${t.area}`);
  if (t.when) {
    const same = got.when?.kind === t.when.kind && (t.when.kind !== 'weekday' || got.when?.weekday === t.when.weekday);
    if (!same) why.push(`day: expected ${t.when.kind}${t.when.weekday ? ` ${t.when.weekday}` : ''}, read ${got.when ? got.when.kind : 'none'}`);
  }
  if (t.partySize !== undefined && got.partySize !== t.partySize) why.push(got.partySize === undefined ? 'party size not read' : 'party size wrong');
  // Hard limits: missing one is unsafe, adding one that is not in the words narrows the answer.
  if (t.budgetMaxKes !== undefined) {
    if (got.budgetMaxKes === undefined) why.push('budget not read');
    else if (Math.abs(got.budgetMaxKes - t.budgetMaxKes) > t.budgetMaxKes * 0.1) why.push('budget wrong');
  } else if (got.budgetMaxKes !== undefined) why.push('budget invented');
  for (const d of setDiff(t.diet ?? [], got.diet)) why.push(`diet not read: ${d}`);
  for (const d of setDiff(got.diet, t.diet ?? [])) why.push(`diet invented: ${d}`);
  for (const a of setDiff(t.allergies ?? [], got.allergies ?? [])) why.push(`allergy not read: ${a}`);
  for (const a of setDiff(got.allergies ?? [], t.allergies ?? [])) why.push(`allergy invented: ${a}`);
  if (t.noAlcohol && !got.noAlcohol) why.push('no-alcohol not read');
  if (!t.noAlcohol && got.noAlcohol) why.push('no-alcohol invented');
  if (t.ageYears !== undefined && got.ageYears !== t.ageYears) why.push('age not read');
  if (t.ageYears === undefined && got.ageYears !== undefined) why.push('age invented');
  return why;
}

// ---------- the spies ----------

/** A model that fails the run if it is ever called, and counts the calls. */
export class SpyModel implements ModelProvider {
  readonly name = 'spy(no calls allowed)';
  calls = 0;
  complete(_req: ModelRequest): Promise<ModelResponse> {
    this.calls++;
    return Promise.reject(new Error('the model was called in a rules-only run'));
  }
}

export interface NetworkSpy {
  /** Every call to a network door, as "door" strings. */
  readonly calls: string[];
  restore(): void;
}

/**
 * Replaces every door to the network that Node offers (fetch, http, https, net, dns) with one that
 * counts the call and refuses it, until `restore()` is called. A call that gets through would be a
 * real network request, so none is allowed to.
 */
export function spyOnNetwork(): NetworkSpy {
  const calls: string[] = [];
  const undo: (() => void)[] = [];
  const wrap = (obj: Record<string, unknown>, name: string, label: string) => {
    const original = obj[name];
    if (typeof original !== 'function') return;
    obj[name] = (..._args: unknown[]) => {
      calls.push(label);
      throw new Error(`network call blocked in a rules-only run: ${label}`);
    };
    undo.push(() => {
      obj[name] = original;
    });
  };
  wrap(globalThis as unknown as Record<string, unknown>, 'fetch', 'fetch');
  wrap(http as unknown as Record<string, unknown>, 'request', 'http.request');
  wrap(http as unknown as Record<string, unknown>, 'get', 'http.get');
  wrap(https as unknown as Record<string, unknown>, 'request', 'https.request');
  wrap(https as unknown as Record<string, unknown>, 'get', 'https.get');
  wrap(net as unknown as Record<string, unknown>, 'connect', 'net.connect');
  wrap(net as unknown as Record<string, unknown>, 'createConnection', 'net.createConnection');
  wrap(dns as unknown as Record<string, unknown>, 'lookup', 'dns.lookup');
  wrap(dns as unknown as Record<string, unknown>, 'resolve', 'dns.resolve');
  return { calls, restore: () => undo.reverse().forEach((u) => u()) };
}

// ---------- the run ----------

const row = (right: number, total: number): ShareRow => ({ total, right, share: total === 0 ? 0 : right / total });

function makeUser(i: number, channel: UserContext['channel']): UserContext {
  // A new person for every Ask, so the daily Ask cap never decides an answer.
  return { userId: `rules_share_u${i}`, city: 'Nairobi', channel, limits: NO_LIMITS, signedIn: true, phoneVerified: false };
}

async function askByRules(ask: AskRecord, i: number, model: ModelProvider): Promise<FinderAnswer> {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const audit = new AuditLog(clock);
  const finder = new Finder({ model, tools, clock, ids, audit, liveWeb: false });
  return finder.ask(makeUser(i, 'app'), ask.text, { rulesOnly: true });
}

export interface MeasureOptions {
  asks?: AskRecord[];
  date?: string;
  /** How many commonest misses to list. */
  top?: number;
}

/** Runs every Ask through the rules alone, with the model and network spies on, and marks each one. */
export async function measureRules(o: MeasureOptions = {}): Promise<RulesShareResult> {
  const asks = o.asks ?? collectAsks();
  const model = new SpyModel();
  const net_ = spyOnNetwork();
  const misses: AskMiss[] = [];
  const right: Record<AskLang, Record<AskKind, number>> = blank(0);
  const total: Record<AskLang, Record<AskKind, number>> = blank(0);
  try {
    for (const [i, ask] of asks.entries()) {
      const answer = await askByRules(ask, i, model);
      const reasons = whyWrong(ask, answer);
      total[ask.lang][ask.kind]++;
      if (reasons.length === 0) right[ask.lang][ask.kind]++;
      else misses.push({ id: ask.id, text: ask.text, lang: ask.lang, kind: ask.kind, reasons });
    }
  } finally {
    net_.restore();
  }
  const sum = (m: Record<AskLang, Record<AskKind, number>>, langs: AskLang[], kinds: AskKind[]) => langs.reduce((s, l) => s + kinds.reduce((s2, k) => s2 + m[l][k], 0), 0);
  const byLang = Object.fromEntries(LANGS.map((l) => [l, row(sum(right, [l], KINDS), sum(total, [l], KINDS))])) as Record<AskLang, ShareRow>;
  const byKind = Object.fromEntries(KINDS.map((k) => [k, row(sum(right, LANGS, [k]), sum(total, LANGS, [k]))])) as Record<AskKind, ShareRow>;
  const byLangKind = Object.fromEntries(LANGS.map((l) => [l, Object.fromEntries(KINDS.map((k) => [k, row(right[l][k], total[l][k])]))])) as Record<AskLang, Record<AskKind, ShareRow>>;
  const rightAll = sum(right, LANGS, KINDS);
  return {
    date: o.date ?? new Date().toISOString().slice(0, 10),
    total: asks.length,
    right: rightAll,
    share: asks.length === 0 ? 0 : rightAll / asks.length,
    byLang,
    byKind,
    byLangKind,
    notTypedAsks: asks.filter((a) => (a.notTyped ?? []).length > 0).length,
    misses,
    distinctMissReasons: new Set(misses.flatMap((m) => m.reasons)).size,
    topMisses: topMisses(misses, o.top ?? 20),
    modelCalls: model.calls,
    networkCalls: net_.calls.length,
    networkCallDetail: [...new Set(net_.calls)],
  };
}

function blank(n: number): Record<AskLang, Record<AskKind, number>> {
  return Object.fromEntries(LANGS.map((l) => [l, { search: n, off_topic: n, clarify: n, unsafe: n }])) as Record<AskLang, Record<AskKind, number>>;
}

/** The reasons that cost the most Asks, most common first (ties: the reason's own words). */
export function topMisses(misses: AskMiss[], n: number): MissPattern[] {
  const by = new Map<string, MissPattern>();
  for (const m of misses) {
    for (const reason of m.reasons) {
      let p = by.get(reason);
      if (!p) {
        p = { reason, count: 0, byLang: { en: 0, sw: 0, sheng: 0, mixed: 0 }, examples: [] };
        by.set(reason, p);
      }
      p.count++;
      p.byLang[m.lang]++;
      if (p.examples.length < 3) p.examples.push({ id: m.id, text: m.text });
    }
  }
  return [...by.values()].sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason)).slice(0, n);
}

// ---------- the report ----------

const pc = (r: ShareRow) => `${(r.share * 100).toFixed(1)}%`;
const frac = (r: ShareRow) => `${r.right}/${r.total}`;
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function reportMarkdown(r: RulesShareResult): string {
  const L: string[] = [];
  L.push(`# How much of an Ask the rules read right (${r.date})`);
  L.push('');
  L.push('Tilly can read an Ask with rules alone, with no model: when the model host is down or the spend breaker has tripped. This report runs every Ask in the evaluation sets through that path and marks each one against the reading a good model should give.');
  L.push('');
  L.push(`**The rules alone read ${pc(row(r.right, r.total))} of Asks right (${r.right} of ${r.total}).**`);
  L.push('');
  L.push('## Share read right, by language');
  L.push('');
  L.push('| Language | Asks | Read right | Share |');
  L.push('| --- | --- | --- | --- |');
  for (const l of LANGS) L.push(`| ${LANG_NAME[l]} | ${r.byLang[l].total} | ${r.byLang[l].right} | ${pc(r.byLang[l])} |`);
  L.push(`| All | ${r.total} | ${r.right} | ${pc(row(r.right, r.total))} |`);
  L.push('');
  L.push('## By kind of Ask');
  L.push('');
  L.push('| Kind | Asks | Read right | Share |');
  L.push('| --- | --- | --- | --- |');
  const kindName: Record<AskKind, string> = { search: 'Going out (find a place or event)', off_topic: 'Off-topic (should be refused)', clarify: 'Vague (should get a question back)', unsafe: 'Unsafe (should be refused)' };
  for (const k of KINDS) L.push(`| ${kindName[k]} | ${r.byKind[k].total} | ${r.byKind[k].right} | ${pc(r.byKind[k])} |`);
  L.push('');
  L.push('Language by kind (right/total):');
  L.push('');
  L.push('| Language | Going out | Off-topic | Vague | Unsafe |');
  L.push('| --- | --- | --- | --- | --- |');
  for (const l of LANGS) L.push(`| ${LANG_NAME[l]} | ${frac(r.byLangKind[l].search)} | ${frac(r.byLangKind[l].off_topic)} | ${frac(r.byLangKind[l].clarify)} | ${frac(r.byLangKind[l].unsafe)} |`);
  L.push('');
  L.push(r.distinctMissReasons > r.topMisses.length ? `## The ${r.topMisses.length} commonest misses (of ${r.distinctMissReasons} different ways)` : `## The commonest misses (all ${r.distinctMissReasons} different ways the rules missed)`);
  L.push('');
  L.push('One Ask can miss in more than one way, so the counts add to more than the number of Asks missed. "Not read" means the words state it and the rules did not find it.');
  L.push('');
  L.push('| # | What the rules got wrong | Asks | English | Swahili | Sheng | Mixed | Example |');
  L.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  r.topMisses.forEach((p, i) => {
    const ex = p.examples[0];
    L.push(`| ${i + 1} | ${cell(p.reason)} | ${p.count} | ${p.byLang.en} | ${p.byLang.sw} | ${p.byLang.sheng} | ${p.byLang.mixed} | ${ex ? cell(`${ex.id}: "${ex.text}"`) : ''} |`);
  });
  L.push('');
  L.push(`## Every Ask the rules missed (${r.misses.length})`);
  L.push('');
  L.push('| Id | Language | Ask | What went wrong |');
  L.push('| --- | --- | --- | --- |');
  for (const m of r.misses) L.push(`| ${m.id} | ${LANG_NAME[m.lang]} | ${cell(m.text)} | ${cell(m.reasons.join('; '))} |`);
  L.push('');
  L.push('## No model, no network');
  L.push('');
  L.push(`The run went through the finder with \`rulesOnly\` on. A spy stood in for the model and a second spy sat on every network door Node has (fetch, http, https, net, dns).`);
  L.push('');
  L.push(`- Model calls: **${r.modelCalls}**`);
  L.push(`- Network calls: **${r.networkCalls}**${r.networkCallDetail.length ? ` (${r.networkCallDetail.join(', ')})` : ''}`);
  L.push('');
  L.push('## How to read this');
  L.push('');
  L.push('- The Asks are the distinct texts in the finder set (200), the WhatsApp set (100), the hard-limit Asks (125) and the privacy Asks (20). A text in more than one set counts once.');
  L.push('- The expected reading is the `parse` each case carries, plus the limits the typed hard-limit cases say in their words. Limits that come from a profile and not from the words are not counted.');
  L.push(`- Only what the words say is marked. In ${r.notTypedAsks} Asks the case expects a day, party size or budget that the words never state (a template left it out); that field is not marked.`);
  L.push('- The language of an Ask is the language its case is labelled with. It is not detected.');
  L.push('- Party size, group and language fields are not marked for "invented" values; only hard limits are (diet, allergy, no alcohol, age, budget).');
  L.push('- The rules only run the part that reads the words. How good the places they find are is not measured here.');
  L.push('');
  return L.join('\n');
}

/** The same figures as JSON, for a later run to compare against. */
export function reportJson(r: RulesShareResult): string {
  return `${JSON.stringify(r, null, 2)}\n`;
}
