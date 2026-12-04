/**
 * Runs the cost map check (pbp08) when this package changes. The check lives in
 * `services/agents/test/cost-map.test.ts`; see `scripts/cost-map-check.mjs`.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('lists every paid call in this package in the cost map', () => {
  const script = fileURLToPath(new URL('../../../scripts/cost-map-check.mjs', import.meta.url));
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
}, 120_000);
