Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] scripts/cost-map-check.mjs:45 The main guard compares `process.argv[1]` with the script's real path. Node keeps a symlinked start path in `argv[1]` but resolves `import.meta.url` to the real file, so a start through a symlink exits 0 with no output, having checked nothing. Proof: `node <scratch>/link/repo/scripts/cost-map-check.mjs` (symlink to the repo) gives `exit=0 bytes=0`, and the same for a symlink to the file itself. The five wiring tests are not hit: they build the path from their own `import.meta.url`, which vitest gives as the real path. The notify wiring test from a symlinked working folder and with a symlinked `--root` both ran the full check (23 s, `Tests 1 passed`). So this needs a person or agent to start the script by hand through a symlinked folder (on a Mac, `/tmp` and `/var` are symlinks). Fix: move `decide()` into its own file (say `scripts/cost-map-decide.mjs`) and drop the guard, so the script always runs. Or compare real paths: `realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)`.
2. [minor] services/agents/test/cost-map-check-script.test.ts:11 Nothing tests that the script runs the check when started. The new tests cover only `decide()`, and the five wiring tests (for example `apps/api/test/cost-map.test.ts:12`) check only the exit code. If the guard ever misjudges every start path, all five wiring tests pass with nothing checked, and no test fails. Fix: one test that spawns the script and expects `Tests \d+ passed` in its output (or have the script print a closing `cost-map-check: passed` line and check for it). Finding 1's first fix also removes this risk.
3. [low] scripts/cost-map-check.mjs:24 A run killed by a signal (`status` null, no `error`) exits 1 with no message of its own, so the reader sees a bare failure. Probe: `decide({ status: null, signal: 'SIGKILL' })` gives `{"code":1}`. It fails, so this is not a false pass. Fix: add `cost-map-check: the run stopped on signal <name>`.
Tests: pass
Verdict: minors only

## Round 1 major (finding 1): fixed

The fix strips colour codes before it looks for `N passed`. Proof, all on this branch:

- New script, `FORCE_COLOR=1 timeout 900 node scripts/cost-map-check.mjs`: exit 0. The summary line, shown with `cat -v`: `^[[2m      Tests ^[[22m ^[[1m^[[32m54 passed^[[39m^[[22m^[[90m (54)^[[39m`.
- Old script (from `2d64d792`, run from a scratch copy with `services` and `node_modules` linked in), same command: exit 1 with `cost-map-check: the run exited 0 but did not report passed tests; treating it as a failure`. So the builder's untried claim holds: the old script failed, the new one passes.
- The coloured sample in the new test has the same codes, in the same order, as the real line above.

Round 1 minor 2 (no test for the pass and fail rules): fixed for `decide()`. The start path is not tested (finding 2).

## Attacks on the check script

| Run | Result |
|---|---|
| Coloured pass | exit 0 (real run and test) |
| Plain pass | exit 0 (real run and test) |
| All skipped, exit 0 | fail (test) |
| No summary line, exit 0 | fail (test) |
| Failed run, `N failed \| M passed` | fail (test; exit status 1 is passed on) |
| Same line with exit 0 (forged) | fail (probe: the number must follow `Tests` directly) |
| Could not start | fail with message (test) |
| No exit status (signal) | fail, no message (test and probe; finding 3) |
| `Tests 0 passed`, exit 0 (forged) | pass (probe). Vitest does not print this, so it is not raised. |

Can a bad run be read as a pass? Not from vitest's output. Only by not running at all: finding 1.

## Main guard attacks

| Start path | Result |
|---|---|
| `node scripts/cost-map-check.mjs` from the repo root | ran, exit 0 |
| `node ../../scripts/cost-map-check.mjs` from `services/agents` | ran, exit 0 |
| Absolute path with `..` and `.` in it, started from another folder | ran, exit 0 |
| Copy in a folder whose name has a space | ran, exit 0 |
| `node scripts/cost-map-check` (no extension) | module not found, exit 1 (loud, safe) |
| Through a symlink to the repo folder | did not run, exit 0, no output (finding 1) |
| Through a symlink to the file | did not run, exit 0, no output (finding 1) |
| notify wiring test from a symlinked working folder | ran the check, pass |
| notify wiring test with a symlinked `--root` | ran the check, pass |

## Tests run (reviewer, all wrapped in `timeout 900`)

- `pnpm install --frozen-lockfile`: all 1192 packages added, then exit 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp), as known. Tests ran without them.
- `services/agents`: `npx vitest run test/cost-map.test.ts test/cost-map-check-script.test.ts`: pass. `Test Files  2 passed (2)`, `Tests  61 passed (61)`.
- `node scripts/cost-map-check.mjs`: exit 0, `Tests  54 passed (54)`.
- `FORCE_COLOR=1 node scripts/cost-map-check.mjs`: exit 0, coloured `Tests 54 passed (54)` (see above).
- Repo root `npx vitest run test/cost-map.test.ts` (the five wiring tests plus the agents check): pass. `Test Files  6 passed (6)`, `Tests  59 passed (59)`.
- `services/agents`: `npx tsc --noEmit`: exit 0, no output.
- `services/agents`: `npx eslint test/cost-map-check-script.test.ts`: exit 0, no output.
- Database tests: not run, none apply to this diff.
- Probes: scratch copies and symlinks under the session scratch folder only; nothing in the repo was changed for them.

## Repo rules

No secrets, personal data or machine paths in the diff (the test uses sample text only). No `main` change, no workflow change. Only the two code files and the fix hand-over changed in `2d64d792..73b1bfd2`. Not re-raised: round 1 minors 3 to 13.
