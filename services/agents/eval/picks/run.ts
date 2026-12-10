/**
 * The 50-ask runner. It takes the engine as a function (the API wires the real one: apps/api
 * test/picks-eval.test.ts), runs every ask over the fixed catalogue, judges the top three against
 * the ask's rubric, and writes the totals, the Swahili/Sheng failure rate and a sheet for scoring
 * by hand.
 */
import { ADVISORIES, ASKS, judge, type Ask, type AskVerdict, type JudgedItem } from './asks.js';
import { CATALOGUE } from './catalogue.js';

export interface PickAnswer {
  picks: { id: string; name: string; reason: string }[];
  advisories: string[];
}

/** One ask in, picks out. The caller passes the catalogue and advisories to the engine. */
export type PickEngine = (ask: Ask) => PickAnswer;

export interface PickSetResult {
  verdicts: AskVerdict[];
  passed: number;
  total: number;
  /** The 15 Swahili, Sheng and mixed asks. */
  local: { passed: number; total: number; failureRate: number };
  english: { passed: number; total: number };
}

export function runPickSet(engine: PickEngine, asks: Ask[] = ASKS): PickSetResult {
  const byId = new Map<string, JudgedItem>(CATALOGUE.map((c) => [c.id, c]));
  const verdicts = asks.map((a) => {
    const answer = engine(a);
    return judge(a, answer.picks, byId, answer.advisories);
  });
  const local = verdicts.filter((v) => v.lang !== 'en');
  const en = verdicts.filter((v) => v.lang === 'en');
  const lp = local.filter((v) => v.pass).length;
  return {
    verdicts,
    passed: verdicts.filter((v) => v.pass).length,
    total: verdicts.length,
    local: { passed: lp, total: local.length, failureRate: local.length ? Math.round(((local.length - lp) / local.length) * 1000) / 1000 : 0 },
    english: { passed: en.filter((v) => v.pass).length, total: en.length },
  };
}

/** One line per ask, for the console. */
export function printLines(r: PickSetResult): string[] {
  const lines = r.verdicts.map((v) => `${v.pass ? 'PASS' : 'FAIL'} ${v.id} [${v.lang}] ${v.pass ? '' : v.why}`.trimEnd());
  lines.push(`Total: ${r.passed} of ${r.total} pass (${Math.round((r.passed / r.total) * 100)}%)`);
  lines.push(`English: ${r.english.passed} of ${r.english.total}`);
  lines.push(`Swahili, Sheng and mixed: ${r.local.passed} of ${r.local.total}; failure rate ${Math.round(r.local.failureRate * 1000) / 10}%`);
  return lines;
}

function cell(s: string): string {
  return s.replace(/\|/g, '/').replace(/\n/g, ' ');
}

/** The report for eval/reports: totals, every failure with why, and every ask's top three. */
export function reportMarkdown(r: PickSetResult, opts: { date: string; note?: string }): string {
  const askById = new Map(ASKS.map((a) => [a.id, a]));
  const out: string[] = [];
  out.push(`# 50-ask picks report, ${opts.date}`);
  out.push('');
  out.push('The one suggestion engine (packages/ranking/src/engine) answering the 50-ask set (services/agents/eval/picks) through Tilly\'s rules parse, on the made-up catalogue. **The catalogue is invented, not Nairobi\'s real data:** the score says the engine and the words work together on a fixed set, not that real Nairobi picks are this good.');
  out.push('');
  if (opts.note) out.push(opts.note, '');
  out.push('| | Passed | Of | Rate |');
  out.push('| --- | --- | --- | --- |');
  out.push(`| All asks | ${r.passed} | ${r.total} | ${Math.round((r.passed / r.total) * 100)}% |`);
  out.push(`| English | ${r.english.passed} | ${r.english.total} | ${Math.round((r.english.passed / r.english.total) * 100)}% |`);
  out.push(`| Swahili, Sheng, mixed | ${r.local.passed} | ${r.local.total} | failure rate ${Math.round(r.local.failureRate * 1000) / 10}% |`);
  out.push('');
  out.push('Pass rule: at least one pick, the first pick good, at least two of the top three good, no "never" pick in the top three, and the advisory shown where the rubric asks for it.');
  out.push('');
  const fails = r.verdicts.filter((v) => !v.pass);
  out.push(`## Failures (${fails.length})`);
  out.push('');
  if (!fails.length) out.push('None.');
  for (const v of fails) {
    const a = askById.get(v.id)!;
    out.push(`- **${v.id}** [${v.lang}] "${a.text}": ${v.why}. Rubric: ${a.rubric.says}. Got: ${v.top.map((t) => `${t.name}${t.good ? '' : ` (${t.misses.join(', ')})`}`).join('; ') || 'nothing'}.`);
  }
  out.push('');
  out.push('## Every ask');
  out.push('');
  out.push('| Ask | Lang | Words | Result | Top three (reason) |');
  out.push('| --- | --- | --- | --- | --- |');
  for (const v of r.verdicts) {
    const a = askById.get(v.id)!;
    out.push(`| ${v.id} | ${v.lang} | ${cell(a.text)} | ${v.pass ? 'pass' : 'FAIL'} | ${cell(v.top.map((t) => `${t.good ? '' : '✗ '}${t.name} (${t.reason})`).join('; ') || 'nothing')} |`);
  }
  out.push('');
  return out.join('\n');
}

/** A sheet to score by hand: one row per pick, with an empty column for good or bad. */
export function handScoreSheet(r: PickSetResult): string {
  const askById = new Map(ASKS.map((a) => [a.id, a]));
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = ['ask,lang,words,rubric,rank,pick,reason,auto,your score (good/bad),note'];
  for (const v of r.verdicts) {
    const a = askById.get(v.id)!;
    if (!v.top.length) rows.push([v.id, v.lang, q(a.text), q(a.rubric.says), '', '(nothing)', '', 'bad', '', ''].join(','));
    v.top.forEach((t, i) => rows.push([v.id, v.lang, q(a.text), q(a.rubric.says), String(i + 1), q(t.name), q(t.reason), t.good ? 'good' : 'bad', '', ''].join(',')));
  }
  return rows.join('\n') + '\n';
}

export { ADVISORIES, ASKS, CATALOGUE };
