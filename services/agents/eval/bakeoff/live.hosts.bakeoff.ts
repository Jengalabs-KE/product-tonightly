/**
 * Free-host bake-off: runs Groq, Cerebras and Gemini one by one and writes one comparison report to
 * eval/reports/. Run with `pnpm bakeoff` from the repo root (eval/bakeoff/README.md).
 *
 * The real run needs the free keys from FA1, typed on the server only. With no key it refuses.
 */
import { expect, it } from 'vitest';
import { runFromEnv } from './hosts-run.js';

it('free-host bake-off', async () => {
  const { comparison } = await runFromEnv(process.env, { log: (line) => console.log(line) });
  // The run succeeds when it completes; the report says per host whether bookings are allowed.
  expect(comparison.hosts.length).toBe(3);
}, 8 * 60 * 60 * 1000);
