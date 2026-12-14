/**
 * T48 command: `pnpm --filter @tonightly/agents eval:swahili` (runs swahili.test.ts, which prints this). Prints the failure rate of the 15
 * Swahili, Sheng and mixed asks, per language kind, beside English, on two checks:
 *  - the reading: what the rules understood, field by field, against what the ask means;
 *  - the picks: the 50-ask rubric check (the same run as `eval:tilly`).
 * No database, key or network. Rules path only: no model is called.
 */
import { runAsks } from './run.js';
import { LOCAL_ASKS, READINGS, ratesByKind, readAsk, type KindRate, type ReadingVerdict } from './swahili.js';
import type { AskVerdict } from '../picks/asks.js';

export interface SwahiliResult {
  readings: ReadingVerdict[];
  picks: AskVerdict[];
}

export async function runSwahili(): Promise<SwahiliResult> {
  const asks = await runAsks();
  return { readings: LOCAL_ASKS.map((a) => readAsk(a, READINGS[a.id])), picks: asks.verdicts };
}

/** English reading is not measured (no expected readings are written for the 35); English is compared on picks only. */
export function rates(r: SwahiliResult): { picks: KindRate[]; reading: KindRate[] } {
  return { picks: ratesByKind(r.picks), reading: ratesByKind(r.readings).filter((k) => k.kind !== 'English') };
}

export function printSwahili(r: SwahiliResult): string[] {
  const { picks, reading } = rates(r);
  const line = (k: KindRate) => `  ${k.kind.padEnd(36)} ${k.passed} of ${k.total} ok; failure rate ${k.failureRate}%`;
  return [
    'PICKS (top three against the written rubric, made-up catalogue)',
    ...picks.map(line),
    '',
    'READING (what the rules understood, field by field; English not measured)',
    ...reading.map(line),
    '',
    ...r.readings.flatMap((v) => [`${v.pass ? 'PASS' : 'FAIL'} ${v.id} [${v.lang}] ${v.text}`, ...v.fields.filter((f) => !f.ok).map((f) => `    ${f.field}: expected ${f.expected}; understood ${f.understood}`)]),
  ];
}
