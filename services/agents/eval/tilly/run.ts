/**
 * The one runner for Tilly's ship set (ps310): the 50 asks (eval/picks) and the 20 booking scripts
 * (eval/booking). Run it with `pnpm --filter @tonightly/agents eval:tilly`. It needs no database, key
 * or network.
 *
 * It does not decide whether Tilly ships. The asks are checked against their written rubrics on a
 * made-up catalogue; nobody has hand scored them here. No model is called, so how a model words an
 * answer or reads a venue's reply is not measured.
 */
import { fileURLToPath } from 'node:url';
import { runScripts, type ScriptVerdict } from '../booking/run.js';
import { MADE_UP_NAMES } from '../booking/scripts.js';
import { CENTRES, NEIGHBOURS } from '../picks/catalogue.js';
import { searchable, ruleParse } from '../../src/finder/rules.js';
import { ADVISORIES, ASKS, CATALOGUE, printLines, runPickSet, type PickSetResult } from '../picks/run.js';

type AskPicks = (
  text: string,
  context: { surface: 'explore'; at: Date; near?: unknown; tastes?: unknown; centres: unknown },
  items: unknown,
  options: { advisories: unknown; neighbours: unknown; centres: unknown },
) => { picks: { id: string; name: string; reason: string }[]; advisories: string[] };

// The API's ask engine is pure code. It is loaded when the run starts so that this package's typecheck
// does not reach into the API's folder.
const ENGINE = '../../../../apps/api/src/modules/ask/engine.ts';

/** The 50 asks through the path the API uses without a model: rules parse, then the one engine. */
export async function runAsks(asks: Parameters<typeof runPickSet>[1] = ASKS): Promise<PickSetResult> {
  const { askPicks } = (await import(/* @vite-ignore */ fileURLToPath(new URL(ENGINE, import.meta.url)))) as { askPicks: AskPicks };
  return runPickSet((a) => {
    // The router asks one question when the read has nothing to search on (finder/router.ts), so no picks.
    if (!searchable(ruleParse(a.text))) return { picks: [], advisories: [] };
    const r = askPicks(a.text, { surface: 'explore', at: new Date(a.at), near: a.near, tastes: a.tastes, centres: CENTRES }, CATALOGUE, {
      advisories: ADVISORIES,
      neighbours: NEIGHBOURS,
      centres: CENTRES,
    });
    return { picks: r.picks, advisories: r.advisories };
  }, asks);
}

export interface Totals {
  total: number;
  pass: number;
  fail: number;
  notSupported: number;
}

export function totals(verdicts: readonly ScriptVerdict[]): Totals {
  const n = (s: ScriptVerdict['status']) => verdicts.filter((v) => v.status === s).length;
  return { total: verdicts.length, pass: n('pass'), fail: n('fail'), notSupported: n('not_supported') };
}

export interface TillyResult {
  asks: PickSetResult;
  scripts: ScriptVerdict[];
}

export async function runTilly(): Promise<TillyResult> {
  return { asks: await runAsks(), scripts: await runScripts() };
}

const LABEL: Record<ScriptVerdict['status'], string> = { pass: 'PASS', fail: 'FAIL', not_supported: 'NOT SUPPORTED' };

export const NOT_CHECKED = [
  'Hand scores: not done. The ship rule (at least 4 in 5 answers are good picks, scored by hand) is not checked by this run.',
  'Real Nairobi picks: the catalogue is made up.',
  'A model: none is called. Wording, tone and a model reading venue replies are not measured.',
  'Anything live: venues, WhatsApp, payments, the clock and the group are stand-ins in memory.',
  'The newer booking state machine (services/agents/src/booking/state-machine.ts): nothing sends messages through it yet.',
];

export function printTilly(r: TillyResult): string[] {
  const t = totals(r.scripts);
  const lines = ['ASKS (automatic rubric check, made-up catalogue)', ...printLines(r.asks), '', 'BOOKING SCRIPTS'];
  for (const v of r.scripts) {
    lines.push(`${LABEL[v.status]} ${v.id} [${v.kind}] ${v.title}`);
    for (const why of [...v.failures, ...v.unsupported]) lines.push(`    ${why}`);
  }
  lines.push(`Total: ${t.pass} pass, ${t.fail} fail, ${t.notSupported} not supported, of ${t.total}`);
  lines.push('', 'NOT CHECKED', ...NOT_CHECKED.map((x) => `- ${x}`));
  return lines;
}

export function tillyReport(r: TillyResult, date: string): string {
  const t = totals(r.scripts);
  const a = r.asks;
  const kinds = [...new Set(r.scripts.map((v) => v.kind))];
  const askById = new Map(ASKS.map((x) => [x.id, x]));
  const out = [
    `# Tilly ship set, offline run, ${date}`,
    '',
    'Command: `pnpm --filter @tonightly/agents eval:tilly`. No database, key or network. **This is not a ship decision.**',
    '',
    `Every person in the set is made up. The names used: ${MADE_UP_NAMES.join(', ')}. No phone numbers; the one till number is fake. Venues are from the made-up fixtures.`,
    '',
    '## 50 asks',
    '',
    "Each ask goes through the rules parse and the one suggestion engine, and the top three are checked against the ask's written rubric. The catalogue is invented, so the score says the engine and the words work together on a fixed set, not that real Nairobi picks are this good.",
    '',
    '| Asks | Met the rubric | Of |',
    '| --- | --- | --- |',
    `| All | ${a.passed} | ${a.total} |`,
    `| English | ${a.english.passed} | ${a.english.total} |`,
    `| Swahili, Sheng, mixed | ${a.local.passed} | ${a.local.total} |`,
    '',
    `Swahili, Sheng and mixed failure rate: ${Math.round(a.local.failureRate * 1000) / 10}%.`,
    '',
    ...a.verdicts.filter((v) => !v.pass).map((v) => `- ${v.id} [${v.lang}] "${askById.get(v.id)!.text}": ${v.why}`),
    '',
    '## 20 booking scripts',
    '',
    'Run through the booking agent and plan manager that `createTilly` wires today, with stand-in venues, messages and clock. The expectations come from the booking rules, not from what the code does. "Not supported" means the product has no way to do it yet; it is not a pass.',
    '',
    '| Kind | Pass | Fail | Not supported | Of |',
    '| --- | --- | --- | --- | --- |',
    ...kinds.map((k) => {
      const x = totals(r.scripts.filter((v) => v.kind === k));
      return `| ${k} | ${x.pass} | ${x.fail} | ${x.notSupported} | ${x.total} |`;
    }),
    `| **All** | **${t.pass}** | **${t.fail}** | **${t.notSupported}** | **${t.total}** |`,
    '',
    '| Script | Result | What it tries |',
    '| --- | --- | --- |',
    ...r.scripts.map((v) => `| ${v.id} | ${LABEL[v.status].toLowerCase()} | ${v.title} |`),
    '',
    '## What failed or is missing',
    '',
    ...r.scripts.filter((v) => v.status !== 'pass').flatMap((v) => [`- **${v.id}** ${v.title}`, ...[...v.failures, ...v.unsupported].map((w) => `  - ${w.replace(/\|/g, '/')}`)]),
    '',
    `Venue replies the code could not read by rules, which went to the stand-in model: ${r.scripts.reduce((n, v) => n + v.toModel, 0)}.`,
    '',
    '## Not checked by this run',
    '',
    ...NOT_CHECKED.map((x) => `- ${x}`),
    '',
  ];
  return out.join('\n');
}
