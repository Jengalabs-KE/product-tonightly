/**
 * The free-host bake-off from the environment: what `pnpm bakeoff` runs (plan/19 row 1.13).
 *
 * TILLY_BAKEOFF_HOSTS     optional comma list of hosts to run (groq, cerebras, gemini). Default: every host with a key and a model.
 * TILLY_EVAL_SUITES       optional comma list of suites. Default finder, replies, booking, takes.
 * TILLY_EVAL_MAX_USD      optional spend cap. Default $0.50 (the free hosts cost nothing, so it is a safety net).
 * GROQ_API_KEY / TILLY_GROQ_MODEL, CEREBRAS_API_KEY / TILLY_CEREBRAS_MODEL, GEMINI_API_KEY / TILLY_GEMINI_MODEL
 * TILLY_BAKEOFF_<HOST>_RPM  optional requests-a-minute override.
 *
 * With no host able to run, it refuses (nothing is called) and says what is missing.
 */
import { join } from 'node:path';
import { ALL_SUITES, type Suite } from './harness.js';
import { buildComparison, carryOver, refusalMessage, runHosts, saveComparison, saveHostResults, comparisonMarkdown, type Comparison, type RunDeps } from './compare.js';
import { parseHostList, planHosts } from './hosts.js';

export interface RunFromEnvOptions extends RunDeps {
  /** Where reports go. Default `eval/reports`. */
  reportsDir?: string;
  /** Called with progress lines. Default: nothing. */
  log?: (line: string) => void;
}

export const DEFAULT_REPORTS_DIR = join(import.meta.dirname, '..', 'reports');

export async function runFromEnv(env: NodeJS.ProcessEnv, opts: RunFromEnvOptions = {}): Promise<{ comparison: Comparison; base: string }> {
  const plans = planHosts(env, { only: parseHostList(env.TILLY_BAKEOFF_HOSTS) });
  if (!plans.some((p) => p.action === 'run')) throw new Error(refusalMessage(plans));

  const suites = env.TILLY_EVAL_SUITES ? (env.TILLY_EVAL_SUITES.split(',').map((s) => s.trim()).filter(Boolean) as Suite[]) : opts.suites;
  for (const s of suites ?? []) if (!ALL_SUITES.includes(s)) throw new Error(`Unknown suite "${s}"`);
  if (suites?.includes('posters')) throw new Error('The poster images are not sent to the free hosts. Leave "posters" out of TILLY_EVAL_SUITES.');
  const maxUsd = env.TILLY_EVAL_MAX_USD ? Number(env.TILLY_EVAL_MAX_USD) : opts.maxUsd;
  if (maxUsd !== undefined && !(Number.isFinite(maxUsd) && maxUsd > 0)) throw new Error('TILLY_EVAL_MAX_USD must be a number above 0, for example 0.50.');

  const reportsDir = opts.reportsDir ?? DEFAULT_REPORTS_DIR;
  const log = opts.log ?? (() => undefined);
  for (const p of plans) log(p.action === 'run' ? `${p.label}: running ${p.model} at ${p.rpm} requests a minute` : `${p.label}: not run (${p.reason})`);

  const ran = await runHosts(plans, { ...opts, suites, maxUsd });
  saveHostResults(reportsDir, ran);
  const comparison = buildComparison(carryOver(reportsDir, ran, Object.fromEntries(plans.map((p) => [p.id, p.model]))));
  const base = saveComparison(reportsDir, comparison);
  log(`\n${comparisonMarkdown(comparison)}\nReport saved to ${base}.md`);
  return { comparison, base };
}
