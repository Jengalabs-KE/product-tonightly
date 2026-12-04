// Runs the cost map check (services/agents/test/cost-map.test.ts) from any package.
// Every scanned package outside @tonightly/agents has a small test that runs this file, so the
// lean command (`turbo run ... --filter='...[origin/main]'`) runs the check when only that
// package changed. Exit code 0 means the check passed.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const agents = join(root, 'services', 'agents');
const require = createRequire(join(agents, 'package.json'));
const vitestBin = join(dirname(require.resolve('vitest/package.json')), 'vitest.mjs');

// A parent vitest sets variables that confuse a nested run: leave them out.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('VITEST') && k !== 'TEST'));

const r = spawnSync(process.execPath, [vitestBin, 'run', 'test/cost-map.test.ts'], { cwd: agents, env, encoding: 'utf8' });
process.stdout.write(r.stdout ?? '');
process.stderr.write(r.stderr ?? '');
// Pass only when the run started, exited 0 and said it ran tests. A run that never started, or
// that exits 0 without running the check, must not count as a pass.
if (r.error) {
  process.stderr.write(`cost-map-check: could not start the check: ${r.error.message}\n`);
  process.exit(1);
}
const ranTests = /Tests\s+\d+ passed/.test(r.stdout ?? '');
if (r.status === 0 && !ranTests) {
  process.stderr.write('cost-map-check: the run exited 0 but did not report passed tests; treating it as a failure\n');
  process.exit(1);
}
process.exit(r.status ?? 1);
