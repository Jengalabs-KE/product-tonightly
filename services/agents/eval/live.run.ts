/**
 * The weekly live run: every suite against the real model (tools stay on fixtures, so only model
 * calls cost money), under a hard cap of $5 a run (plan/03 section 6). Writes the report to
 * eval/reports/<date>-live.md.
 *
 *   TILLY_LIVE_EVAL=1 TILLY_EVAL_MAX_USD=5 TILLY_MODEL_PROVIDER=http TILLY_MODEL_BASE_URL=... \
 *   TILLY_MODEL_API_KEY=... TILLY_MODEL_SMALL=... TILLY_MODEL_LARGE=... \
 *   pnpm --filter @tonightly/agents eval:live
 *
 * The cap is checked before every model call: the run stops just under it, and any suite cut short
 * is reported as not passed. Keep the provider-side key limit as well (the founder sets it).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { liveFromEnv } from '../src/live/config.js';
import { SpendMeter, cappedModel } from '../src/live/spend-cap.js';
import { reportMarkdown, runSuites, type SuiteResult } from './suites/run-suites.js';

const on = process.env.TILLY_LIVE_EVAL === '1';

describe.skipIf(!on)('weekly live evaluation', () => {
  it('passes every suite under the spend cap', async () => {
    const cap = Number(process.env.TILLY_EVAL_MAX_USD ?? '5');
    if (!(cap > 0) || cap > 5) throw new Error('TILLY_EVAL_MAX_USD must be above 0 and at most 5 (plan/03 section 6)');
    // Made-up replies only, to judge the host: the one place a single host may read them.
    const setup = liveFromEnv(process.env, { evaluation: true });
    if (setup.modes.model !== 'live') throw new Error('Set TILLY_MODEL_PROVIDER to a live provider for the live run');
    // The cap counts tokens times these prices: they must be the host's real ones, not our planning defaults.
    const prices = JSON.parse(process.env.TILLY_MODEL_PRICES ?? '{}') as Record<string, unknown>;
    if (!prices.small || !prices.large) throw new Error("Set TILLY_MODEL_PRICES with the host's own prices for small (tier S) and large (tier L)");
    const meter = new SpendMeter(cap);
    const only = process.env.TILLY_EVAL_ONLY?.split(',').map((s) => s.trim()).filter(Boolean);
    let results: SuiteResult[] = [];
    try {
      results = await runSuites({ live: cappedModel(setup.model, meter), only });
    } finally {
      // Always say what was spent, even if the run stopped at the cap.
      console.log(`Spent $${meter.spentUsd.toFixed(4)} of $${cap.toFixed(2)} in ${meter.calls} calls; ${meter.refused} refused at the cap.`);
    }
    const date = new Date().toISOString().slice(0, 10);
    const md = reportMarkdown(results, { mode: `live (${setup.model.name})`, date, spentUsd: meter.spentUsd, capUsd: cap });
    const out = join(dirname(fileURLToPath(import.meta.url)), 'reports', `${date}-live.md`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, md);
    console.log(md);
    expect(meter.refused).toBe(0);
    expect(results.filter((r) => !r.ok).map((r) => r.name)).toEqual([]);
    // A run of some suites only is a check, not the weekly pass.
    expect(only ?? []).toEqual([]);
  });
});
