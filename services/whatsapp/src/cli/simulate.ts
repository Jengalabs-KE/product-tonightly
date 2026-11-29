#!/usr/bin/env node
/**
 * Local simulator: plays a whole Plan on the gateway with mocked Meta, Huddle, Tilly and
 * discovery. No network, no keys.
 *
 *   npm run sim                 # full plan + fallback, readable transcript
 *   npm run sim -- --json       # machine-readable
 *   npm run sim -- --scenario fallback
 */
import { type Line, runFallback, runFullPlan, type SimResult } from '../sim/scenario.js';

const args = process.argv.slice(2);
const json = args.includes('--json');
const scenarioArg = args[args.indexOf('--scenario') + 1];
const scenario = args.includes('--scenario') ? scenarioArg : 'all';
if (!['all', 'full', 'fallback'].includes(scenario ?? '')) {
  process.stderr.write('usage: simulate [--json] [--scenario all|full|fallback]\n');
  process.exit(2);
}

const results: Array<[string, SimResult]> = [];
if (scenario === 'all' || scenario === 'full') results.push(['full', await runFullPlan()]);
if (scenario === 'all' || scenario === 'fallback') results.push(['fallback', await runFallback()]);

const failed = results.flatMap(([name, r]) => Object.entries(r.checks).filter(([, ok]) => !ok).map(([k]) => `${name}.${k}`));

if (json) {
  process.stdout.write(JSON.stringify(Object.fromEntries(results), null, 2) + '\n');
} else {
  const pad = (s: string, n: number) => (s.length >= n ? s : s + ' '.repeat(n - s.length));
  const print = (l: Line) => {
    const indent = ' '.repeat(10);
    if (l.kind === 'step') return `\n== ${l.text}\n`;
    if (l.kind === 'system') return `${pad(`[${l.at}]`, 10)}· ${l.text}`;
    const arrow = l.kind === 'in' ? `${l.who} → Tonightly` : l.kind === 'out' ? `Tonightly → ${l.who}` : `→ ${l.who}`;
    const [first, ...rest] = l.text.split('\n');
    return [`${pad(`[${l.at}]`, 10)}${arrow}: ${first}`, ...rest.map((r) => indent + r)].join('\n');
  };
  for (const [name, r] of results) {
    process.stdout.write(`\n######## Scenario: ${name} ########\n`);
    for (const l of r.lines) process.stdout.write(print(l) + '\n');
    process.stdout.write('\nChecks:\n');
    for (const [k, ok] of Object.entries(r.checks)) process.stdout.write(`  ${ok ? 'PASS' : 'FAIL'} ${k}\n`);
  }
  process.stdout.write(failed.length ? `\n${failed.length} check(s) failed: ${failed.join(', ')}\n` : '\nAll checks passed.\n');
}
process.exit(failed.length ? 1 : 0);
