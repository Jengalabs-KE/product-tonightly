// Runs the cost map check (services/agents/test/cost-map.test.ts) from any package.
// Every scanned package outside @tonightly/agents has a small test that runs this file, so the
// lean command (`turbo run ... --filter='...[origin/main]'`) runs the check when only that
// package changed. Exit code 0 means the check passed.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Colour codes (ESC [ ... m) sit between words when FORCE_COLOR is set; take them out before reading.
const ANSI = /\u001b\[[0-9;]*m/g;

/**
 * Decides whether a finished vitest run counts as a pass. Returns { code, message }: code 0 is a
 * pass. A run that could not start, a run that failed, and a run that exits 0 without reporting
 * passed tests (for example all skipped) are all failures.
 */
export function decide({ error, status, stdout }) {
  if (error) return { code: 1, message: `cost-map-check: could not start the check: ${error.message}` };
  const ranTests = /Tests\s+\d+ passed/.test(String(stdout ?? '').replace(ANSI, ''));
  if (status === 0 && !ranTests) {
    return { code: 1, message: 'cost-map-check: the run exited 0 but did not report passed tests; treating it as a failure' };
  }
  return { code: status ?? 1 };
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const agents = join(root, 'services', 'agents');
  const require = createRequire(join(agents, 'package.json'));
  const vitestBin = join(dirname(require.resolve('vitest/package.json')), 'vitest.mjs');

  // A parent vitest sets variables that confuse a nested run: leave them out.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('VITEST') && k !== 'TEST'));

  const r = spawnSync(process.execPath, [vitestBin, 'run', 'test/cost-map.test.ts'], { cwd: agents, env, encoding: 'utf8' });
  process.stdout.write(r.stdout ?? '');
  process.stderr.write(r.stderr ?? '');
  const d = decide(r);
  if (d.message) process.stderr.write(`${d.message}\n`);
  process.exit(d.code);
}

// Run the check only when this file is started directly, not when a test imports it.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
