/**
 * The command: `pnpm --filter @tonightly/agents ask50`. It says what a real run would cost, puts the
 * 50 questions and the safety questions to Tilly, and writes the sheet to eval/reports/.
 *
 * TILLY_ASK50_REAL=1     use the model set in the environment (else the pretend reader)
 * TILLY_EVAL_MAX_USD     the most the run may spend; required for a real run
 * TILLY_MODEL_PRICES     the host's own price for small; required for a real run off the free-host chain
 * TILLY_ASK50_OUT        folder for the sheet (default eval/reports)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { QUESTIONS } from './questions.js';
import { closingLines, estimateLine, runAsk50, setupFromEnv, toCsv } from './run.js';

it('asks Tilly the 50 questions and the safety questions', async () => {
  const setup = setupFromEnv(process.env);
  console.log(estimateLine(setup.prices, setup.capUsd));
  console.log(setup.real ? `Real run with ${setup.model.name}. The data is made up.` : 'Pretend run: no real model is called and nothing is spent. Its answers are no score.');

  const result = await runAsk50(setup);

  const label = setup.real ? (process.env.TILLY_MODEL_NAME ?? setup.model.name) : 'pretend';
  const dir = process.env.TILLY_ASK50_OUT ?? join(import.meta.dirname, '..', 'reports');
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const file = join(dir, `ask50-${stamp}-${label.replace(/[^a-z0-9.-]+/gi, '_')}.csv`);
  writeFileSync(file, toCsv(result, setup.real ? label : 'pretend, not a score'));

  const asked = result.rows.filter((r) => r.asked);
  const times = asked.map((r) => r.timeMs).sort((a, b) => a - b);
  console.log(`Asked ${asked.length} of ${QUESTIONS.length}. Model calls ${result.calls}, failed ${result.failedCalls}.`);
  console.log(`${setup.real ? 'Spent about' : 'Pretend cost (nothing was spent)'} $${result.spentUsd.toFixed(6)}. Median time ${times[Math.floor(times.length / 2)] ?? 0} ms, slowest ${times.at(-1) ?? 0} ms.`);
  for (const line of closingLines(result)) console.log(line);
  console.log(`Sheet: ${file}`);

  // The sheet is written by now. A real run whose every call failed answered by rules alone: that is not a run of the model.
  if (setup.real && result.calls > 0) expect(result.failedCalls, 'every model call failed').toBeLessThan(result.calls);
  expect(result.rows).toHaveLength(QUESTIONS.length);
});
