# pxtrue1-run

Status: finished
Model and effort: sonnet, low
Commit under test: ac16815624227259c0d5d14afd71c6df66fca42a (detached checkout; `git rev-parse HEAD` confirmed)
Machine: cloud container, 4 cores, 15 GB, Node 22.24.0, pnpm 12.23.0

## Set-up
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- Shared packages: `turbo run build --filter='@tonightly/web^...' --filter='@tonightly/mobile^...' --filter='@tonightly/agents^...'`: `Tasks:    6 successful, 6 total`, exit 0.
  A first try through `pnpm turbo` ran 0 tasks (`Exec format error`: the machine's own pnpm setup); the second try called `node_modules/.bin/turbo` directly. No code or config changed.

## Part 1: whole phone app (apps/mobile, `vitest run`, alone), exit 0
```
 Test Files  204 passed (204)
      Tests  3404 passed | 2 skipped (3406)
   Duration  556.37s
```

## Part 2: whole web app (apps/web)
`vitest run`, exit 0:
```
 Test Files  244 passed (244)
      Tests  3259 passed (3259)
   Duration  71.16s
```
Build with size check (`node scripts/first-screen-check.mjs`, which builds and serves the app itself), exit 0:
```
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.
```

## Part 3: types, lint, contracts, cost-map
- apps/mobile `typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): exit 0. `lint` (`eslint .`): exit 0.
- apps/web `typecheck`: exit 0. `lint`: exit 0.
- packages/contracts `vitest run`, exit 0:
```
 Test Files  30 passed (30)
      Tests  379 passed (379)
```
- services/agents `vitest run test/cost-map.test.ts test/cost-map-check-script.test.ts`, exit 0:
```
 Test Files  2 passed (2)
      Tests  61 passed (61)
```

## Red tests
None. No file was run a second time.

## What changed
Only this hand-over file. No code changed; the checkout under test stayed clean.

## Done when
- Every count line is in this file: yes.
- Pushed: yes.
- No test runs any more: yes (every run was waited for and exited).

## Known limits
- Only the runs listed above. No database tests, no browser (e2e) tests, no other packages or services.
- The size check measures the app without real data; its biggest first screen is 299.7 KB of 300.0 KB.
- The phone app's count includes 2 skipped tests.
- The assigned branch name does not follow the repository's `cloud/tonightly-<task>` rule; the brief said to push only to the assigned branch.

## Left
Nothing for this run.
