Status: finished
Model and effort I ran as: sonnet, medium
What I did: The pass or fail decision is now an exported `decide()` in scripts/cost-map-check.mjs. It strips colour codes before it looks for "N passed", so a coloured summary now counts as a pass.
The check runs only when the script is started directly (main guard), so a test can import it. `node scripts/cost-map-check.mjs` runs as before.
Added services/agents/test/cost-map-check-script.test.ts: plain pass, coloured pass, all skipped, no summary, failed, could not start, no exit status.
Files changed: scripts/cost-map-check.mjs; services/agents/test/cost-map-check-script.test.ts (new); .handover/plmn11-fix2.md
Wiring files touched: none (the five wiring tests call the script unchanged)
Tests run and result:
- services/agents `npx vitest run test/cost-map.test.ts test/cost-map-check-script.test.ts`: pass. "Test Files  2 passed (2)", "Tests  61 passed (61)"
- `node scripts/cost-map-check.mjs`: exit 0. "Tests  54 passed (54)"
- `FORCE_COLOR=1 node scripts/cost-map-check.mjs`: exit 0. "Tests  54 passed (54)" (with colour codes in the output)
- repo root `npx vitest run test/cost-map.test.ts`: pass. "Test Files  6 passed (6)", "Tests  59 passed (59)"
- services/agents `npx tsc --noEmit`: no output, pass
- services/agents eslint on the new test file: no output, pass
- `pnpm install --frozen-lockfile`: exit 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp), packages were installed and tests ran, as the brief said.
Self-check against the brief:
- Coloured summary read as a pass: test "passes a passing run with colour codes in the summary", and `FORCE_COLOR=1 node scripts/cost-map-check.mjs` exited 0 (seen above).
- Plain passing output passes: test "passes a plain passing run".
- Exit 0 with all skipped or no passed count fails: tests "all skipped" and "no summary".
- Failed run and could-not-start fail: tests "fails a failed run" and "could not start".
- Hand-over `Status: finished` and pushed: this file.
Known limits: I did not run the old script under FORCE_COLOR=1 to see it fail. The sample coloured output in the test is built from vitest's real colour codes (seen in the run above), and the old regex cannot match it. The test file needs one `@ts-expect-error` because the script is untyped JavaScript.
What is left or risky: nothing

## Founder said
nothing
