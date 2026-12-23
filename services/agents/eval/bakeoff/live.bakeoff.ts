/**
 * Live bake-off: runs every suite against the provider set in the environment
 * and writes a report to eval/reports/. Run with `pnpm bakeoff` (README, "Model bake-off").
 *
 * Needs TILLY_MODEL_PROVIDER=openai-compat (or http) and the TILLY_MODEL_* settings.
 * TILLY_EVAL_MAX_USD   spend cap for this run (required; for example 0.50)
 * TILLY_EVAL_SUITES    comma list, default all (finder,replies,booking,takes; posters too when a folder is given)
 * TILLY_EVAL_POSTERS_DIR  folder of poster images with truth files (sets/posters.ts)
 * TILLY_RECORD=1       also save every answer as fixtures next to the report
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { providerFromEnv } from '../../src/model/config.js';
import { RecordingProvider } from '../../src/model/fixture-provider.js';
import { ALL_SUITES, runBakeoff, type Suite } from './harness.js';
import { toMarkdown } from './report.js';

it('live bake-off', async () => {
  const env = process.env;
  const kind = (env.TILLY_MODEL_PROVIDER ?? 'fixture').toLowerCase();
  if (kind === 'fixture') throw new Error('Set TILLY_MODEL_PROVIDER=openai-compat and the TILLY_MODEL_* variables (README, "Model bake-off").');
  const maxUsd = Number(env.TILLY_EVAL_MAX_USD);
  if (!Number.isFinite(maxUsd) || maxUsd <= 0) throw new Error('Set TILLY_EVAL_MAX_USD to the most this run may spend, for example 0.50.');
  const suites = env.TILLY_EVAL_SUITES ? (env.TILLY_EVAL_SUITES.split(',').map((s) => s.trim()) as Suite[]) : undefined;
  for (const s of suites ?? []) if (!ALL_SUITES.includes(s)) throw new Error(`Unknown suite "${s}"`);

  // Made-up replies only, to judge the host: the one place a single host may read them.
  const provider = providerFromEnv(env, { evaluation: true });
  const report = await runBakeoff(provider, { suites, maxUsd, postersDir: env.TILLY_EVAL_POSTERS_DIR });

  const dir = join(import.meta.dirname, '..', 'reports');
  mkdirSync(dir, { recursive: true });
  const stamp = report.ranAt.slice(0, 16).replace(/[:T]/g, '-');
  const base = join(dir, `${stamp}-${(env.TILLY_MODEL_NAME ?? provider.name).replace(/[^a-z0-9.-]+/gi, '_')}`);
  writeFileSync(`${base}.md`, toMarkdown(report));
  writeFileSync(`${base}.json`, `${JSON.stringify(report, null, 2)}\n`);
  if (provider instanceof RecordingProvider) writeFileSync(`${base}.recordings.json`, `${JSON.stringify(provider.recorded, null, 2)}\n`);
  console.log(`\n${toMarkdown(report)}\nReport saved to ${base}.md`);

  // The run itself succeeds when it completes; the report says pass or fail per hard rule.
  expect(report.suites.length).toBeGreaterThan(0);
});
